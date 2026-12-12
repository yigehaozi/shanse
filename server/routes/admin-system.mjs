import { randomUUID } from 'node:crypto';
import { createReadStream, statSync, unlinkSync } from 'node:fs';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { sanitizeAnalyticsSettings } from '../analytics.mjs';
import { STAFF_ROLES, hashPassword } from '../auth.mjs';
import { dispatchCircleNotification } from '../circles-notify.mjs';
import { normalizeThreadTypesConfig } from '../circle-widgets.mjs';
import { createConsistentBackupFile } from '../db.mjs';
import { isValidIpOrCidr } from '../geo.mjs';
import {
  ApiError,
  POST_STATUSES,
  PURE_DIGITS_RE,
  SUPPORTED_POST_LANGS,
  USERNAME_RE,
  email,
  escapeLike,
  fields,
  invalid,
  isoDateOptional,
  normalizeSlug,
  pageParams,
  readJsonBody,
  readRawBody,
  safeUrl,
  text,
  writeAuditLog,
} from '../http-utils.mjs';
import {
  computeReadingMetrics,
  deriveExcerpt,
  parseFrontmatterMarkdown,
  serializeFrontmatterPost,
} from '../markdown.mjs';
import { parseMultipart } from '../media.mjs';
import { POW_SCOPES, VALID_POW_DIFFICULTIES, normalizePowCaptchaSettings } from '../pow.mjs';
import {
  isValidOAuthProvider,
  normalizeOAuthSettings,
  resolveOAuthCallbackUrl,
  testOAuthProviderConnectivity,
} from '../oauth.mjs';
import { getTagsForPosts } from '../queries.mjs';
import {
  REGISTRATION_CHANNELS,
  deriveLegacyRegistrationMode,
  getAdminSiteSettings,
  getSiteSettings,
  hasSecretSetting,
  normalizeRegistrationModes,
  setRawSetting,
  setSecretSetting,
} from '../settings.mjs';
import { allocateNextUid, invalidateUidCache, parsePositiveUid } from '../uid.mjs';
import { formatUser } from './admin-auth.mjs';

const BASE = '/api/admin';
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export async function handleAdminSystemRoutes(ctx) {
  const { req, res, url, path, method, db, config, send, auth, notify, analytics, ip } = ctx;
  if (!path.startsWith(`${BASE}/`)) return false;

  // ── 1. Users & RBAC Management (admin only) ───────────────────────────────
  if (path === `${BASE}/users` || /^\/api\/admin\/users\/[^/]+$/.test(path)) {
    const admin = auth.requirePermission(req, 'users:manage');
    const userMatch = /^\/api\/admin\/users\/([^/]+)$/.exec(path);

    if (method === 'GET' && !userMatch) {
      const rows = db
        .prepare(
          `SELECT * FROM users
           WHERE role IN ('admin', 'editor', 'moderator')
           ORDER BY COALESCE(uid, 999999999999) ASC, created_at ASC`,
        )
        .all();
      send(200, { users: rows.map((r) => formatUser(r, db)) });
      return true;
    }

    if (method === 'POST' && !userMatch) {
      const input = await readJsonBody(req, 16384);
      fields(
        input,
        ['username', 'displayName', 'email', 'bio', 'role', 'password', 'uid'],
        ['username', 'displayName', 'role', 'password'],
      );
      const username = String(input.username || '').trim().toLowerCase();
      if (PURE_DIGITS_RE.test(username)) invalid('username_numeric_not_allowed');
      if (!USERNAME_RE.test(username)) invalid('invalid_username');
      if (db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(username)) {
        throw new ApiError(409, 'username_exists');
      }
      if (!STAFF_ROLES.includes(input.role)) invalid();
      const addr = email(input.email ?? '');
      if (addr && db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(addr)) {
        throw new ApiError(409, 'email_taken');
      }
      if (typeof input.password !== 'string' || input.password.length < 8 || input.password.length > 256) {
        invalid('weak_password');
      }
      let explicitUid = null;
      if (input.uid !== undefined && input.uid !== null && String(input.uid).trim() !== '') {
        explicitUid = parsePositiveUid(input.uid);
        if (!explicitUid) invalid('invalid_uid');
      }

      const id = randomUUID();
      const now = new Date().toISOString();
      const passwordHash = await hashPassword(input.password);
      let assignedUid = explicitUid;

      db.exec('BEGIN IMMEDIATE');
      try {
        if (assignedUid !== null) {
          const taken = db.prepare('SELECT id, username FROM users WHERE uid = ? LIMIT 1').get(assignedUid);
          if (taken) throw new ApiError(409, 'uid_taken', { heldBy: taken.username });
        } else {
          assignedUid = allocateNextUid(db);
        }
        db.prepare(
          `INSERT INTO users (id, uid, username, display_name, email, avatar_url, bio, password_hash, role, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, 'active', ?, ?)`,
        ).run(
          id,
          assignedUid,
          username,
          text(input.displayName, 48),
          addr,
          text(input.bio ?? '', 400, { allowEmpty: true }),
          passwordHash,
          input.role,
          now,
          now,
        );
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      invalidateUidCache(db);
      writeAuditLog(db, {
        user: admin,
        action: 'user.create',
        targetType: 'user',
        targetId: id,
        detail: { uid: assignedUid, username, role: input.role },
        ip,
      });
      send(201, { user: formatUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id), db) });
      return true;
    }

    if (userMatch) {
      const id = decodeURIComponent(userMatch[1]);
      const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!target) throw new ApiError(404, 'not_found');
      if (target.is_ai) throw new ApiError(403, 'system_ai_protected');

      if (method === 'PATCH') {
        if (!STAFF_ROLES.includes(target.role)) {
          throw new ApiError(400, 'use_members_endpoint');
        }
        const input = await readJsonBody(req, 16384);
        fields(
          input,
          ['displayName', 'email', 'avatarUrl', 'bio', 'role', 'status', 'password', 'circleQuota', 'uid'],
          [],
        );
        const nextRole = 'role' in input ? input.role : target.role;
        const nextStatus = 'status' in input ? input.status : target.status;
        const ALLOWED_STATUSES = ['active', 'disabled', 'pending_verification', 'pending_approval', 'suspended'];
        if (!STAFF_ROLES.includes(nextRole) || !ALLOWED_STATUSES.includes(nextStatus)) invalid();

        // Prevent disabling or suspending oneself
        if (target.id === admin.id && nextStatus !== 'active') {
          throw new ApiError(409, 'cannot_disable_self');
        }

        // Prevent removing or disabling the last active admin
        if (target.role === 'admin' && (nextRole !== 'admin' || nextStatus !== 'active')) {
          const otherAdmins = db
            .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND status = 'active' AND id != ?")
            .get(id).c;
          if (otherAdmins === 0) throw new ApiError(409, 'last_admin_protected');
        }

        const displayName = 'displayName' in input ? text(input.displayName, 48) : target.display_name;
        const addr = 'email' in input ? email(input.email ?? '') : target.email;
        if (addr && db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?').get(addr, id)) {
          throw new ApiError(409, 'email_taken');
        }
        const avatar =
          'avatarUrl' in input ? safeUrl(input.avatarUrl, { allowRelative: true, max: 512 }) : target.avatar_url;
        const bio = 'bio' in input ? text(input.bio ?? '', 400, { allowEmpty: true }) : target.bio;
        const circleQuota =
          'circleQuota' in input ? Number(input.circleQuota) : Number(target.circle_quota ?? 1);
        if (!Number.isInteger(circleQuota) || circleQuota < 0 || circleQuota > 999) invalid();
        let nextUid = target.uid != null ? Number(target.uid) : null;
        const uidChanged = 'uid' in input && input.uid !== undefined && input.uid !== null && String(input.uid).trim() !== '';
        if (uidChanged) {
          const parsedUid = parsePositiveUid(input.uid);
          if (!parsedUid) invalid('invalid_uid');
          nextUid = parsedUid;
        }
        const now = new Date().toISOString();

        let passwordHash = target.password_hash;
        let bumpVersion = false;
        if ('password' in input && input.password) {
          if (typeof input.password !== 'string' || input.password.length < 8 || input.password.length > 256) {
            invalid('weak_password');
          }
          passwordHash = await hashPassword(input.password);
          bumpVersion = true;
        }
        if (nextStatus !== 'active' && target.status === 'active') {
          bumpVersion = true;
        }
        if (nextRole !== target.role) {
          bumpVersion = true;
        }
        const nextVersion = bumpVersion ? Number(target.token_version || 1) + 1 : Number(target.token_version || 1);

        db.exec('BEGIN IMMEDIATE');
        try {
          if (uidChanged && nextUid !== target.uid) {
            const conflict = db.prepare('SELECT id, username FROM users WHERE uid = ? AND id != ? LIMIT 1').get(nextUid, id);
            if (conflict) throw new ApiError(409, 'uid_taken', { heldBy: conflict.username });
          }
          db.prepare(
            `UPDATE users
             SET uid = ?, display_name = ?, email = ?, avatar_url = ?, bio = ?, role = ?, status = ?,
                 password_hash = ?, circle_quota = ?, token_version = ?, updated_at = ?
             WHERE id = ?`,
          ).run(nextUid, displayName, addr, avatar, bio, nextRole, nextStatus, passwordHash, circleQuota, nextVersion, now, id);
          if (bumpVersion) {
            db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
          }
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
        if (uidChanged) invalidateUidCache(db);
        writeAuditLog(db, {
          user: admin,
          action: 'user.update',
          targetType: 'user',
          targetId: id,
          detail: {
            role: nextRole,
            status: nextStatus,
            circleQuota,
            passwordReset: Boolean(input.password),
            ...(uidChanged ? { prevUid: target.uid, nextUid } : {}),
          },
          ip,
        });
        const ROLE_LABELS_ZH = { admin: '站长', editor: '编辑', moderator: '总版主', member: '社区成员' };
        if (nextStatus === 'active') {
          if (target.status !== 'active') {
            dispatchCircleNotification(db, notify, {
              recipientId: id,
              actorId: admin.id,
              type: 'account_notice',
              title: '你的账号已恢复正常使用',
              excerpt: '管理员已重新启用你的站内账号权限。',
              linkUrl: '/me',
            });
          }
          if (nextRole !== target.role) {
            dispatchCircleNotification(db, notify, {
              recipientId: id,
              actorId: admin.id,
              type: 'account_notice',
              title: `你的站内身份已变更为「${ROLE_LABELS_ZH[nextRole] || nextRole}」`,
              excerpt: `管理员已将你的账号身份从「${ROLE_LABELS_ZH[target.role] || target.role}」调整为「${ROLE_LABELS_ZH[nextRole] || nextRole}」。`,
              linkUrl: '/me',
            });
          }
          if (uidChanged && nextUid !== target.uid) {
            dispatchCircleNotification(db, notify, {
              recipientId: id,
              actorId: admin.id,
              type: 'account_notice',
              title: `你的专属数字 ID 已变更为 UID #${nextUid}`,
              excerpt: target.uid != null ? `管理员已将你的数字 ID 由 #${target.uid} 调整为 #${nextUid}。` : `管理员已为你指派数字 ID #${nextUid}。`,
              linkUrl: '/me',
            });
          }
        }
        send(200, { user: formatUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id), db) });
        return true;
      }

      if (method === 'DELETE') {
        const input = await readJsonBody(req, 4096);
        fields(input, []);
        if (target.id === admin.id) throw new ApiError(409, 'cannot_delete_self');
        if (target.role === 'admin') {
          const otherAdmins = db
            .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND status = 'active' AND id != ?")
            .get(id).c;
          if (otherAdmins === 0) throw new ApiError(409, 'last_admin_protected');
        }
        // Protect community integrity: refuse hard delete if user owns an active circle or authored threads/replies
        const ownedCircle = db
          .prepare(
            `SELECT 1 FROM circle_members cm
             JOIN circles c ON c.id = cm.circle_id
             WHERE cm.user_id = ? AND cm.role = 'owner' AND c.status = 'active' LIMIT 1`,
          )
          .get(id);
        const hasThreads = db.prepare('SELECT 1 FROM circle_threads WHERE author_id = ? LIMIT 1').get(id);
        const hasReplies = db.prepare('SELECT 1 FROM circle_replies WHERE author_id = ? LIMIT 1').get(id);
        if (ownedCircle || hasThreads || hasReplies) {
          throw new ApiError(409, 'user_has_community_content');
        }

        const affectedCircles = db
          .prepare('SELECT DISTINCT circle_id FROM circle_members WHERE user_id = ?')
          .all(id)
          .map((r) => r.circle_id);

        // Reassign authored posts to current admin before deleting user
        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare('UPDATE posts SET author_id = ? WHERE author_id = ?').run(admin.id, id);
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
          db.prepare('DELETE FROM users WHERE id = ?').run(id);
          for (const cid of affectedCircles) {
            const cnt = db
              .prepare("SELECT COUNT(*) AS c FROM circle_members WHERE circle_id = ? AND status IN ('active', 'muted')")
              .get(cid).c;
            db.prepare('UPDATE circles SET member_count = ? WHERE id = ?').run(cnt, cid);
          }
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
        writeAuditLog(db, {
          user: admin,
          action: 'user.delete',
          targetType: 'user',
          targetId: id,
          detail: { username: target.username },
          ip,
        });
        send(200, { deleted: true });
        return true;
      }
    }
  }

  // ── 2. Site Settings, Analytics, SMTP & Webhook Configuration + Test ──────
  if (method === 'GET' && path === `${BASE}/settings`) {
    auth.requirePermission(req, 'settings:manage');
    send(200, { settings: getAdminSiteSettings(db, analytics) });
    return true;
  }

  if (method === 'PATCH' && path === `${BASE}/settings`) {
    const admin = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 65536);
    fields(
      input,
      [
        'siteTitle',
        'siteSubtitle',
        'siteDescription',
        'announcement',
        'defaultAuthorName',
        'defaultAuthorBio',
        'contactEmail',
        'contactWechat',
        'commentModeration',
        'guestbookModeration',
        'postsPerPage',
        'newsletterEnabled',
        'defaultThemeSkin',
        'navModules',
        'navItems',
        'friendLinks',
        'analytics',
        'circles',
        'geoAccess',
        'powCaptcha',
        'smtp',
        'webhook',
        'oauth',
      ],
      [],
    );

    const current = getSiteSettings(db);
    if ('siteTitle' in input) setRawSetting(db, 'siteTitle', text(input.siteTitle, 80));
    if ('siteSubtitle' in input) setRawSetting(db, 'siteSubtitle', text(input.siteSubtitle, 240, { allowEmpty: true }));
    if ('siteDescription' in input) {
      setRawSetting(db, 'siteDescription', text(input.siteDescription, 400, { allowEmpty: true }));
    }
    if ('announcement' in input) setRawSetting(db, 'announcement', text(input.announcement, 400, { allowEmpty: true }));
    if ('defaultAuthorName' in input) setRawSetting(db, 'defaultAuthorName', text(input.defaultAuthorName, 64));
    if ('defaultAuthorBio' in input) {
      setRawSetting(db, 'defaultAuthorBio', text(input.defaultAuthorBio, 400, { allowEmpty: true }));
    }
    if ('contactEmail' in input) {
      setRawSetting(db, 'contactEmail', text(input.contactEmail, 160, { allowEmpty: true }));
    }
    if ('contactWechat' in input) {
      setRawSetting(db, 'contactWechat', text(input.contactWechat, 80, { allowEmpty: true }));
    }
    if ('commentModeration' in input) {
      if (!['pre_moderated', 'auto_publish'].includes(input.commentModeration)) invalid();
      setRawSetting(db, 'commentModeration', input.commentModeration);
    }
    if ('guestbookModeration' in input) {
      if (!['pre_moderated', 'auto_publish'].includes(input.guestbookModeration)) invalid();
      setRawSetting(db, 'guestbookModeration', input.guestbookModeration);
    }
    if ('defaultThemeSkin' in input) {
      if (!['swiss', 'minimal', 'paper'].includes(input.defaultThemeSkin)) invalid();
      setRawSetting(db, 'defaultThemeSkin', input.defaultThemeSkin);
    }
    if ('postsPerPage' in input) {
      const n = Number(input.postsPerPage);
      if (!Number.isInteger(n) || n < 3 || n > 50) invalid();
      setRawSetting(db, 'postsPerPage', n);
    }
    if ('newsletterEnabled' in input) {
      setRawSetting(db, 'newsletterEnabled', Boolean(input.newsletterEnabled));
    }
    if ('navModules' in input && input.navModules && typeof input.navModules === 'object') {
      const nextMods = {
        circles: Boolean(input.navModules.circles ?? current.navModules.circles ?? true),
        shanshi: Boolean(input.navModules.shanshi ?? current.navModules.shanshi ?? true),
        arcade: Boolean(input.navModules.arcade ?? current.navModules.arcade ?? true),
        notes: Boolean(input.navModules.notes ?? current.navModules.notes ?? true),
        archive: Boolean(input.navModules.archive ?? current.navModules.archive),
        guestbook: Boolean(input.navModules.guestbook ?? current.navModules.guestbook),
        domains: Boolean(input.navModules.domains ?? current.navModules.domains),
        observatory: Boolean(input.navModules.observatory ?? current.navModules.observatory),
      };
      setRawSetting(db, 'navModules', nextMods);
      // Keep existing navItems synced if navItems wasn't explicitly included in the same payload
      if (!('navItems' in input) && Array.isArray(current.navItems)) {
        const synced = current.navItems.map((item) =>
          item.kind === 'builtin' && item.key in nextMods ? { ...item, enabled: nextMods[item.key] } : item,
        );
        setRawSetting(db, 'navItems', synced);
      }
    }
    if ('navItems' in input && Array.isArray(input.navItems)) {
      if (input.navItems.length > 24) invalid();
      const BUILTIN_PATHS = {
        blog: '/',
        circles: '/forum',
        shanshi: '/shanshi',
        arcade: '/arcade',
        notes: '/notes',
        archive: '/archive',
        links: '/links',
        guestbook: '/guestbook',
        domains: '/domains',
        observatory: '/observatory',
      };
      const seenIds = new Set();
      const sanitized = [];
      for (const raw of input.navItems) {
        if (!raw || typeof raw !== 'object') invalid();
        const kind = ['builtin', 'page', 'custom'].includes(raw.kind) ? raw.kind : 'custom';
        const key = String(raw.key || '').trim().slice(0, 64);
        const id = String(raw.id || `${kind}-${key || randomUUID().slice(0, 8)}`).trim().slice(0, 64);
        if (!id || seenIds.has(id)) continue;
        seenIds.add(id);
        let to = '';
        let external = Boolean(raw.external);
        if (kind === 'builtin') {
          if (!(key in BUILTIN_PATHS)) continue;
          to = BUILTIN_PATHS[key];
          external = false;
        } else if (kind === 'page') {
          const slug = normalizeSlug(key || String(raw.to || '').replace(/^\/+/, ''), 'page');
          to = `/${slug}`;
          external = false;
        } else {
          to = safeUrl(String(raw.to || ''), { allowRelative: true, max: 300 });
          if (!to) invalid('invalid_url');
          if (/^https?:\/\//i.test(to)) external = true;
        }
        const label = text(raw.label ?? '', 40, { allowEmpty: true });
        sanitized.push({
          id,
          kind,
          key: kind === 'page' ? to.slice(1) : key,
          to,
          label,
          enabled: Boolean(raw.enabled),
          external,
        });
      }
      setRawSetting(db, 'navItems', sanitized);
      const nextMods = { ...current.navModules };
      for (const item of sanitized) {
        if (item.kind === 'builtin' && item.key in nextMods) {
          nextMods[item.key] = item.enabled;
        }
      }
      setRawSetting(db, 'navModules', nextMods);
    }
    if ('friendLinks' in input && input.friendLinks && typeof input.friendLinks === 'object') {
      const fl = input.friendLinks;
      const curFl = current.friendLinks || {};
      const curSite = curFl.mySiteInfo || {};
      const rawSite = fl.mySiteInfo && typeof fl.mySiteInfo === 'object' ? fl.mySiteInfo : {};
      const rawCats = Array.isArray(fl.categories)
        ? fl.categories
            .map((c) => String(c || '').trim().slice(0, 32))
            .filter(Boolean)
            .slice(0, 12)
        : curFl.categories || [];
      setRawSetting(db, 'friendLinks', {
        enabled: Boolean(fl.enabled ?? curFl.enabled ?? true),
        allowApplications: Boolean(fl.allowApplications ?? curFl.allowApplications ?? true),
        pageTitle:
          fl.pageTitle !== undefined ? text(fl.pageTitle, 80, { allowEmpty: false }) : curFl.pageTitle || '友情链接',
        pageSubtitle:
          fl.pageSubtitle !== undefined
            ? text(fl.pageSubtitle, 240, { allowEmpty: true })
            : curFl.pageSubtitle || '',
        guidelinesMd:
          fl.guidelinesMd !== undefined
            ? String(fl.guidelinesMd ?? '').replace(/\r\n?/g, '\n').slice(0, 12000)
            : curFl.guidelinesMd || '',
        mySiteInfo: {
          name:
            rawSite.name !== undefined ? text(rawSite.name, 80, { allowEmpty: true }) : curSite.name || '山色',
          url:
            rawSite.url !== undefined
              ? rawSite.url
                ? safeUrl(rawSite.url, { allowRelative: false, max: 300 })
                : ''
              : curSite.url || '',
          logoUrl:
            rawSite.logoUrl !== undefined
              ? rawSite.logoUrl
                ? safeUrl(rawSite.logoUrl, { allowRelative: true, max: 400 })
                : ''
              : curSite.logoUrl || '',
          description:
            rawSite.description !== undefined
              ? text(rawSite.description, 240, { allowEmpty: true })
              : curSite.description || '',
          rssUrl:
            rawSite.rssUrl !== undefined
              ? rawSite.rssUrl
                ? safeUrl(rawSite.rssUrl, { allowRelative: true, max: 300 })
                : ''
              : curSite.rssUrl || '',
        },
        categories: rawCats.length ? rawCats : ['工程与架构', '设计与视觉', '独立创作者'],
      });
    }
    if ('analytics' in input && input.analytics && typeof input.analytics === 'object') {
      const a = input.analytics;
      const sanitized = sanitizeAnalyticsSettings(a, current.analytics);
      setRawSetting(db, 'analytics', sanitized);
      if (typeof a.apiToken === 'string' && a.apiToken.trim().length > 0) {
        if (/[\r\n]/.test(a.apiToken)) invalid('invalid_api_token');
        setSecretSetting(db, 'umamiApiToken', a.apiToken.trim(), config.encryptionSecret);
      } else if (a.clearApiToken === true) {
        setSecretSetting(db, 'umamiApiToken', '', config.encryptionSecret);
      }
    }
    if ('circles' in input && input.circles && typeof input.circles === 'object') {
      const c = input.circles;
      const cur = current.circles || {};
      let registrationModes;
      if ('registrationModes' in c) {
        if (!Array.isArray(c.registrationModes)) invalid('invalid_registration_modes');
        for (const ch of c.registrationModes) {
          if (!REGISTRATION_CHANNELS.includes(ch)) invalid('invalid_registration_modes');
        }
        registrationModes = normalizeRegistrationModes(c.registrationModes);
      } else if (c.registrationMode !== undefined) {
        if (!['open', 'invite_only', 'member_invite', 'approval', 'closed'].includes(c.registrationMode)) {
          invalid('invalid_registration_mode');
        }
        registrationModes = normalizeRegistrationModes(null, c.registrationMode, false);
      } else {
        registrationModes = normalizeRegistrationModes(
          Array.isArray(cur.registrationModes) ? cur.registrationModes : null,
          cur.registrationMode || 'open',
          !Array.isArray(cur.registrationModes),
        );
      }
      const registrationMode = deriveLegacyRegistrationMode(registrationModes);
      const creationPolicy = c.creationPolicy ?? cur.creationPolicy ?? 'staff_only';
      const wordFilterAction = c.wordFilterAction ?? cur.wordFilterAction ?? 'block';
      if (!['staff_only', 'verified_quota', 'approval'].includes(creationPolicy)) invalid();
      if (!['block', 'review'].includes(wordFilterAction)) invalid();
      const defaultCircleQuota =
        c.defaultCircleQuota !== undefined ? Number(c.defaultCircleQuota) : Number(cur.defaultCircleQuota ?? 1);
      const defaultMemberInviteQuota =
        c.defaultMemberInviteQuota !== undefined
          ? Number(c.defaultMemberInviteQuota)
          : Number(cur.defaultMemberInviteQuota ?? 5);
      const memberInviteExpireDays =
        c.memberInviteExpireDays !== undefined
          ? Number(c.memberInviteExpireDays)
          : Number(cur.memberInviteExpireDays ?? 7);
      const memberInviteMaxUsesPerLink =
        c.memberInviteMaxUsesPerLink !== undefined
          ? Number(c.memberInviteMaxUsesPerLink)
          : Number(cur.memberInviteMaxUsesPerLink ?? 10);
      const memberInviteMaxActiveLinks =
        c.memberInviteMaxActiveLinks !== undefined
          ? Number(c.memberInviteMaxActiveLinks)
          : Number(cur.memberInviteMaxActiveLinks ?? 20);
      const maxUploadBytes =
        c.maxUploadBytes !== undefined ? Number(c.maxUploadBytes) : Number(cur.maxUploadBytes ?? 3 * 1024 * 1024);
      const dailyUploadQuotaCount =
        c.dailyUploadQuotaCount !== undefined
          ? Number(c.dailyUploadQuotaCount)
          : Number(cur.dailyUploadQuotaCount ?? 20);
      const dailyUploadQuotaBytes =
        c.dailyUploadQuotaBytes !== undefined
          ? Number(c.dailyUploadQuotaBytes)
          : Number(cur.dailyUploadQuotaBytes ?? 30 * 1024 * 1024);
      if (
        !Number.isInteger(defaultCircleQuota) ||
        defaultCircleQuota < 0 ||
        defaultCircleQuota > 50 ||
        !Number.isInteger(defaultMemberInviteQuota) ||
        defaultMemberInviteQuota < 0 ||
        defaultMemberInviteQuota > 500 ||
        !Number.isInteger(memberInviteExpireDays) ||
        memberInviteExpireDays < 0 ||
        memberInviteExpireDays > 365 ||
        !Number.isInteger(memberInviteMaxUsesPerLink) ||
        memberInviteMaxUsesPerLink < 1 ||
        memberInviteMaxUsesPerLink > 100 ||
        !Number.isInteger(memberInviteMaxActiveLinks) ||
        memberInviteMaxActiveLinks < 1 ||
        memberInviteMaxActiveLinks > 100 ||
        !Number.isInteger(maxUploadBytes) ||
        maxUploadBytes < 256 * 1024 ||
        maxUploadBytes > 10 * 1024 * 1024 ||
        !Number.isInteger(dailyUploadQuotaCount) ||
        dailyUploadQuotaCount < 0 ||
        dailyUploadQuotaCount > 200 ||
        !Number.isInteger(dailyUploadQuotaBytes) ||
        dailyUploadQuotaBytes < 1024 * 1024 ||
        dailyUploadQuotaBytes > 500 * 1024 * 1024
      ) {
        invalid();
      }
      const threadTypes =
        'threadTypes' in c
          ? normalizeThreadTypesConfig(c.threadTypes, { strict: true })
          : normalizeThreadTypesConfig(cur.threadTypes);
      setRawSetting(db, 'circles', {
        enabled: Boolean(c.enabled ?? cur.enabled ?? true),
        registrationMode,
        registrationModes,
        requireEmailVerification: Boolean(c.requireEmailVerification ?? cur.requireEmailVerification ?? false),
        creationPolicy,
        defaultCircleQuota,
        defaultMemberInviteQuota,
        memberInviteExpireDays,
        memberInviteMaxUsesPerLink,
        memberInviteMaxActiveLinks,
        wordFilterAction,
        maxUploadBytes,
        dailyUploadQuotaCount,
        dailyUploadQuotaBytes,
        threadTypes,
      });
    }
    if ('geoAccess' in input && input.geoAccess && typeof input.geoAccess === 'object') {
      const g = input.geoAccess;
      const cur = current.geoAccess || {};
      const mode = g.mode !== undefined ? String(g.mode) : cur.mode || 'block';
      if (!['block', 'shadow', 'off'].includes(mode)) invalid('invalid_geo_mode');
      const normalizeCountryList = (rawVal, fallback) => {
        if (rawVal === undefined) return Array.isArray(fallback) ? [...fallback] : [];
        const list = Array.isArray(rawVal)
          ? rawVal
          : typeof rawVal === 'string'
            ? rawVal.split(/[\s,;，；]+/)
            : null;
        if (!list) invalid('invalid_country_codes');
        const cleaned = [];
        for (const item of list) {
          const cc = String(item || '').trim().toUpperCase();
          if (!cc) continue;
          if (!/^[A-Z0-9]{2}$/.test(cc)) throw new ApiError(400, 'invalid_country_code', { code: cc });
          if (!cleaned.includes(cc)) cleaned.push(cc);
        }
        return cleaned.slice(0, 64);
      };
      const blockedCountries = normalizeCountryList(g.blockedCountries, cur.blockedCountries || ['CN']);
      const exemptCountries = normalizeCountryList(g.exemptCountries, cur.exemptCountries || ['HK', 'MO', 'TW']);

      let allowlistIps = Array.isArray(cur.allowlistIps) ? [...cur.allowlistIps] : [];
      if (g.allowlistIps !== undefined) {
        const rawList = Array.isArray(g.allowlistIps)
          ? g.allowlistIps
          : typeof g.allowlistIps === 'string'
            ? g.allowlistIps.split(/[\r\n,;]+/)
            : null;
        if (!rawList) invalid('invalid_ip_or_cidr');
        const validated = [];
        for (const rawEntry of rawList) {
          const entry = String(rawEntry || '').trim();
          if (!entry || entry.startsWith('#')) continue;
          if (!isValidIpOrCidr(entry)) {
            throw new ApiError(400, 'invalid_ip_or_cidr', { entry });
          }
          if (!validated.includes(entry)) validated.push(entry);
        }
        allowlistIps = validated.slice(0, 500);
      }

      const customNoticeZh =
        g.customNoticeZh !== undefined
          ? text(g.customNoticeZh, 600, { allowEmpty: true })
          : cur.customNoticeZh || '';
      const customNoticeEn =
        g.customNoticeEn !== undefined
          ? text(g.customNoticeEn, 600, { allowEmpty: true })
          : cur.customNoticeEn || '';
      const contactEmail =
        g.contactEmail !== undefined
          ? email(g.contactEmail)
          : cur.contactEmail || '';
      const offlineSyncIntervalDays =
        g.offlineSyncIntervalDays !== undefined
          ? Number(g.offlineSyncIntervalDays)
          : Number(cur.offlineSyncIntervalDays ?? 7);
      if (
        !Number.isInteger(offlineSyncIntervalDays) ||
        offlineSyncIntervalDays < 1 ||
        offlineSyncIntervalDays > 30
      ) {
        invalid('invalid_sync_interval');
      }

      setRawSetting(db, 'geoAccess', {
        enabled: mode !== 'off' && Boolean(g.enabled ?? cur.enabled ?? true),
        mode,
        blockedCountries,
        exemptCountries,
        exemptAdminRoutes: Boolean(g.exemptAdminRoutes ?? cur.exemptAdminRoutes ?? true),
        bypassStaff: Boolean(g.bypassStaff ?? cur.bypassStaff ?? true),
        fallbackLookupEnabled: Boolean(g.fallbackLookupEnabled ?? cur.fallbackLookupEnabled ?? true),
        offlineAutoSync: Boolean(g.offlineAutoSync ?? cur.offlineAutoSync ?? true),
        offlineSyncIntervalDays,
        allowlistIps,
        customNoticeZh,
        customNoticeEn,
        contactEmail,
      });
    }
    if ('smtp' in input && input.smtp && typeof input.smtp === 'object') {
      const s = input.smtp;
      const port = s.port !== undefined ? Number(s.port) : current.smtp.port;
      if (!Number.isInteger(port) || port < 1 || port > 65535) invalid();
      const merged = {
        enabled: Boolean(s.enabled ?? current.smtp.enabled),
        host: s.host !== undefined ? text(s.host, 255, { allowEmpty: true }) : current.smtp.host,
        port,
        secure: Boolean(s.secure ?? current.smtp.secure),
        user: s.user !== undefined ? text(s.user, 255, { allowEmpty: true }) : current.smtp.user,
        fromName: s.fromName !== undefined ? text(s.fromName, 80, { allowEmpty: true }) : current.smtp.fromName,
        fromEmail: s.fromEmail !== undefined ? email(s.fromEmail) : current.smtp.fromEmail,
        notifyAdminEmail:
          s.notifyAdminEmail !== undefined ? email(s.notifyAdminEmail) : current.smtp.notifyAdminEmail,
        notifyOnComment: Boolean(s.notifyOnComment ?? current.smtp.notifyOnComment),
        notifyOnGuestbook: Boolean(s.notifyOnGuestbook ?? current.smtp.notifyOnGuestbook),
        notifyVisitorReply: Boolean(s.notifyVisitorReply ?? current.smtp.notifyVisitorReply),
      };
      setRawSetting(db, 'smtp', merged);
      if (typeof s.password === 'string' && s.password.length > 0) {
        setSecretSetting(db, 'smtpPassword', s.password, config.encryptionSecret);
      } else if (s.clearPassword === true) {
        setSecretSetting(db, 'smtpPassword', '', config.encryptionSecret);
      }
    }
    if ('powCaptcha' in input && input.powCaptcha && typeof input.powCaptcha === 'object') {
      const p = input.powCaptcha;
      const cur = normalizePowCaptchaSettings(current.powCaptcha);
      if ('difficulty' in p && !VALID_POW_DIFFICULTIES.includes(p.difficulty)) {
        invalid('invalid_pow_difficulty');
      }
      const nextScopes = { ...cur.scopes };
      if (p.scopes && typeof p.scopes === 'object') {
        for (const [k, v] of Object.entries(p.scopes)) {
          if (!POW_SCOPES.includes(k)) invalid('invalid_pow_scope');
          nextScopes[k] = Boolean(v);
        }
      }
      setRawSetting(db, 'powCaptcha', {
        enabled: p.enabled !== undefined ? Boolean(p.enabled) : cur.enabled,
        difficulty: p.difficulty ?? cur.difficulty,
        scopes: nextScopes,
        bypassSignedIn: p.bypassSignedIn !== undefined ? Boolean(p.bypassSignedIn) : cur.bypassSignedIn,
      });
    }
    if ('webhook' in input && input.webhook && typeof input.webhook === 'object') {
      const w = input.webhook;
      const preset = w.preset ?? current.webhook.preset;
      if (!['generic', 'telegram', 'feishu', 'wecom'].includes(preset)) invalid();
      setRawSetting(db, 'webhook', {
        enabled: Boolean(w.enabled ?? current.webhook.enabled),
        preset,
        telegramChatId:
          w.telegramChatId !== undefined
            ? text(w.telegramChatId, 128, { allowEmpty: true })
            : current.webhook.telegramChatId,
        notifyOnComment: Boolean(w.notifyOnComment ?? current.webhook.notifyOnComment),
        notifyOnGuestbook: Boolean(w.notifyOnGuestbook ?? current.webhook.notifyOnGuestbook),
      });
      if (typeof w.url === 'string' && w.url.trim()) {
        setSecretSetting(db, 'webhookUrl', safeUrl(w.url, { allowRelative: false, max: 1024 }), config.encryptionSecret);
      } else if (w.clearUrl === true) {
        setSecretSetting(db, 'webhookUrl', '', config.encryptionSecret);
      }
      if (typeof w.secret === 'string' && w.secret.length > 0) {
        setSecretSetting(db, 'webhookSecret', w.secret, config.encryptionSecret);
      } else if (w.clearSecret === true) {
        setSecretSetting(db, 'webhookSecret', '', config.encryptionSecret);
      }
    }
    if ('oauth' in input && input.oauth && typeof input.oauth === 'object') {
      const o = input.oauth;
      const cur = normalizeOAuthSettings(current.oauth);
      const parseProvider = (key) => {
        const rawP = o[key] && typeof o[key] === 'object' ? o[key] : {};
        const curP = cur[key];
        const nextOverrideRaw =
          rawP.callbackUrlOverride !== undefined
            ? String(rawP.callbackUrlOverride || '').trim()
            : curP.callbackUrlOverride;
        const nextOverride = nextOverrideRaw
          ? safeUrl(nextOverrideRaw, { allowRelative: false, max: 512 })
          : '';
        const nextClientId =
          rawP.clientId !== undefined
            ? text(rawP.clientId, 256, { allowEmpty: true })
            : curP.clientId;
        if (/[\r\n]/.test(nextClientId)) invalid('invalid_oauth_client_id');
        return {
          enabled: rawP.enabled !== undefined ? Boolean(rawP.enabled) : curP.enabled,
          clientId: nextClientId,
          callbackUrlOverride: nextOverride,
        };
      };
      const mergedOAuth = {
        allowAutoRegister:
          o.allowAutoRegister !== undefined ? Boolean(o.allowAutoRegister) : cur.allowAutoRegister,
        autoLinkByVerifiedEmail:
          o.autoLinkByVerifiedEmail !== undefined
            ? Boolean(o.autoLinkByVerifiedEmail)
            : cur.autoLinkByVerifiedEmail,
        syncAvatarOnRegister:
          o.syncAvatarOnRegister !== undefined
            ? Boolean(o.syncAvatarOnRegister)
            : cur.syncAvatarOnRegister,
        github: parseProvider('github'),
        google: parseProvider('google'),
      };
      setRawSetting(db, 'oauth', mergedOAuth);

      const updateSecret = (rawP, secretKey) => {
        if (!rawP || typeof rawP !== 'object') return;
        if (typeof rawP.clientSecret === 'string' && rawP.clientSecret.trim().length > 0) {
          if (/[\r\n]/.test(rawP.clientSecret)) invalid('invalid_oauth_client_secret');
          setSecretSetting(db, secretKey, rawP.clientSecret.trim(), config.encryptionSecret);
        } else if (rawP.clearClientSecret === true) {
          setSecretSetting(db, secretKey, '', config.encryptionSecret);
        }
      };
      updateSecret(o.github, 'oauthGithubClientSecret');
      updateSecret(o.google, 'oauthGoogleClientSecret');
    }

    writeAuditLog(db, {
      user: admin,
      action: 'settings.update',
      targetType: 'settings',
      detail: { keys: Object.keys(input) },
      ip,
    });
    send(200, { settings: getAdminSiteSettings(db, analytics) });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/settings/test-oauth`) {
    const admin = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 8192);
    fields(input, ['provider', 'clientId', 'clientSecret', 'callbackUrlOverride'], ['provider']);
    const provider = String(input.provider || '').trim().toLowerCase();
    if (!isValidOAuthProvider(provider)) invalid('invalid_oauth_provider');

    const current = getSiteSettings(db);
    const curOAuth = normalizeOAuthSettings(current.oauth);
    const secretKey = provider === 'github' ? 'oauthGithubClientSecret' : 'oauthGoogleClientSecret';
    const effectiveClientId =
      typeof input.clientId === 'string' && input.clientId.trim()
        ? input.clientId.trim()
        : curOAuth[provider].clientId;
    const hasSecret =
      (typeof input.clientSecret === 'string' && input.clientSecret.trim().length > 0) ||
      hasSecretSetting(db, secretKey);
    const overrideUrl =
      typeof input.callbackUrlOverride === 'string' && input.callbackUrlOverride.trim()
        ? safeUrl(input.callbackUrlOverride.trim(), { allowRelative: false, max: 512 })
        : curOAuth[provider].callbackUrlOverride;
    const callbackUrl = resolveOAuthCallbackUrl({
      provider,
      req,
      config,
      oauthCfg: { [provider]: { callbackUrlOverride: overrideUrl } },
    });

    const result = await testOAuthProviderConnectivity({
      provider,
      clientId: effectiveClientId,
      hasClientSecret: hasSecret,
      callbackUrl,
      fetchImpl: config.fetchImpl ?? null,
    });
    writeAuditLog(db, {
      user: admin,
      action: 'settings.test_oauth',
      targetType: 'settings',
      detail: {
        provider,
        ok: result.ok,
        clientIdOk: result.clientIdOk,
        hasClientSecret: result.hasClientSecret,
        upstreamReachable: result.upstreamReachable,
        latencyMs: result.latencyMs,
      },
      ip,
    });
    send(200, result);
    return true;
  }

  if (method === 'POST' && path === `${BASE}/settings/test-analytics`) {
    const admin = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 8192);
    fields(input, ['umamiApiBase', 'umamiApiWebsiteId', 'websiteId', 'apiToken'], []);
    const override = Object.keys(input).length ? input : null;
    try {
      const result = await analytics.syncNow(override);
      writeAuditLog(db, {
        user: admin,
        action: 'settings.test_analytics',
        targetType: 'settings',
        detail: {
          visitors: result.stats.visitors,
          pageviews: result.stats.pageviews,
          countries: result.stats.countries,
          latencyMs: result.latencyMs,
        },
        ip,
      });
      send(200, {
        ok: true,
        latencyMs: result.latencyMs,
        stats: result.stats,
        status: analytics.getStatus(),
      });
    } catch (error) {
      throw new ApiError(502, 'analytics_failed', { detail: String(error?.message || error) });
    }
    return true;
  }

  if (method === 'POST' && path === `${BASE}/settings/test-email`) {
    const admin = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, ['to']);
    const to = email(input.to);
    if (!to) invalid();
    try {
      await notify.sendTestEmail(to);
    } catch (error) {
      throw new ApiError(502, 'smtp_failed', { detail: String(error?.message || error) });
    }
    writeAuditLog(db, { user: admin, action: 'settings.test_email', targetType: 'settings', detail: { to }, ip });
    send(200, { sent: true });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/settings/test-webhook`) {
    const admin = auth.requirePermission(req, 'settings:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    try {
      await notify.sendTestWebhook();
    } catch (error) {
      throw new ApiError(502, 'webhook_failed', { detail: String(error?.message || error) });
    }
    writeAuditLog(db, { user: admin, action: 'settings.test_webhook', targetType: 'settings', ip });
    send(200, { sent: true });
    return true;
  }

  // ── 3. Notification Delivery Logs & Manual Retry ──────────────────────────
  if (method === 'GET' && path === `${BASE}/notifications`) {
    auth.requirePermission(req, 'notifications:manage');
    const { offset, limit } = pageParams(url, 30);
    const status = url.searchParams.get('status') ?? 'all';
    if (!['all', 'queued', 'sending', 'sent', 'failed'].includes(status)) invalid();
    const rows = db
      .prepare(
        `SELECT id, channel, event_type, recipient, subject, status, attempts, max_attempts, last_error, created_at, sent_at
         FROM notification_jobs
         WHERE (? = 'all' OR status = ?)
         ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(status, status, limit + 1, offset);
    send(200, {
      jobs: rows.slice(0, limit).map((r) => ({
        id: r.id,
        channel: r.channel,
        eventType: r.event_type,
        recipient: r.recipient,
        subject: r.subject,
        status: r.status,
        attempts: r.attempts,
        maxAttempts: r.max_attempts,
        lastError: r.last_error,
        createdAt: r.created_at,
        sentAt: r.sent_at,
      })),
      hasMore: rows.length > limit,
    });
    return true;
  }

  const retryJobMatch = /^\/api\/admin\/notifications\/([^/]+)\/retry$/.exec(path);
  if (method === 'POST' && retryJobMatch) {
    const admin = auth.requirePermission(req, 'notifications:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const id = decodeURIComponent(retryJobMatch[1]);
    const existing = db.prepare('SELECT id FROM notification_jobs WHERE id = ?').get(id);
    if (!existing) throw new ApiError(404, 'not_found');
    db.prepare(
      "UPDATE notification_jobs SET status = 'queued', attempts = 0, last_error = '', next_retry_at = ? WHERE id = ?",
    ).run(Date.now(), id);
    void notify.processDueJobs();
    writeAuditLog(db, { user: admin, action: 'notification.retry', targetType: 'notification', targetId: id, ip });
    send(200, { queued: true });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/notifications/clear-failed`) {
    const admin = auth.requirePermission(req, 'notifications:manage');
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const res = db.prepare("DELETE FROM notification_jobs WHERE status = 'failed'").run();
    const deleted = Number(res.changes || 0);
    if (deleted > 0) {
      writeAuditLog(db, {
        user: admin,
        action: 'notification.clear_failed',
        targetType: 'notification',
        targetId: 'failed',
        detail: { deleted },
        ip,
      });
    }
    send(200, { ok: true, deleted });
    return true;
  }

  const deleteJobMatch = /^\/api\/admin\/notifications\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && deleteJobMatch) {
    const admin = auth.requirePermission(req, 'notifications:manage');
    const id = decodeURIComponent(deleteJobMatch[1]);
    const existing = db.prepare('SELECT id, status FROM notification_jobs WHERE id = ?').get(id);
    if (!existing) throw new ApiError(404, 'not_found');
    if (existing.status === 'sending') throw new ApiError(409, 'job_in_progress');
    db.prepare('DELETE FROM notification_jobs WHERE id = ?').run(id);
    writeAuditLog(db, {
      user: admin,
      action: 'notification.delete',
      targetType: 'notification',
      targetId: id,
      detail: { previousStatus: existing.status },
      ip,
    });
    send(200, { ok: true, deleted: 1 });
    return true;
  }

  // ── 4. Markdown Frontmatter Bulk Export (.zip) & Import ───────────────────
  if (method === 'GET' && path === `${BASE}/export/markdown`) {
    const admin = auth.requirePermission(req, 'data:ops');
    const posts = db
      .prepare(
        `SELECT p.*, c.slug AS category_slug FROM posts p
         LEFT JOIN categories c ON c.id = p.category_id
         ORDER BY p.created_at ASC`,
      )
      .all();
    const tagMap = getTagsForPosts(
      db,
      posts.map((p) => p.id),
    );
    const pages = db.prepare('SELECT * FROM pages ORDER BY nav_order ASC').all();

    const files = {};
    for (const p of posts) {
      const md = serializeFrontmatterPost({
        title: p.title,
        slug: p.slug,
        status: p.status,
        lang: p.lang,
        categorySlug: p.category_slug || '',
        tags: (tagMap.get(p.id) || []).map((t) => t.name),
        excerpt: p.excerpt,
        coverUrl: p.cover_url,
        pinned: Boolean(p.pinned),
        allowComments: Boolean(p.allow_comments),
        publishedAt: p.published_at,
        scheduledAt: p.scheduled_at,
        seoTitle: p.seo_title,
        seoDescription: p.seo_description,
        contentMd: p.content_md,
      });
      files[`posts/${p.slug}.md`] = strToU8(md);
    }
    for (const pg of pages) {
      const md = serializeFrontmatterPost({
        title: pg.title,
        slug: pg.slug,
        status: pg.status,
        lang: 'zh',
        allowComments: Boolean(pg.allow_comments),
        publishedAt: pg.published_at,
        seoDescription: pg.seo_description,
        contentMd: pg.content_md,
      });
      files[`pages/${pg.slug}.md`] = strToU8(md);
    }

    const archiveBytes = Buffer.from(zipSync(files, { level: 6 }));
    writeAuditLog(db, {
      user: admin,
      action: 'data.export_markdown',
      targetType: 'export',
      detail: { posts: posts.length, pages: pages.length },
      ip,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="wwwss-markdown-${stamp}.zip"`,
      'Content-Length': String(archiveBytes.length),
      'Cache-Control': 'no-store',
    });
    res.end(archiveBytes);
    return true;
  }

  if (method === 'POST' && path === `${BASE}/import/markdown`) {
    const admin = auth.requirePermission(req, 'data:ops');
    const contentType = req.headers['content-type'] || '';
    const dryRun = url.searchParams.get('dryRun') === '1';
    const overwrite = url.searchParams.get('overwrite') === '1';

    let entries = []; // Array<{ filename: string, content: string }>
    if (/^multipart\/form-data/i.test(contentType)) {
      const raw = await readRawBody(req, MAX_IMPORT_BYTES);
      const { files } = parseMultipart(raw, contentType);
      for (const file of files) {
        if (file.filename.toLowerCase().endsWith('.zip')) {
          let unzipped;
          try {
            unzipped = unzipSync(new Uint8Array(file.buffer));
          } catch {
            throw new ApiError(400, 'invalid_zip');
          }
          for (const [entryPath, bytes] of Object.entries(unzipped)) {
            if (!entryPath.toLowerCase().endsWith('.md') || entryPath.includes('__MACOSX')) continue;
            if (bytes.length > 512 * 1024) continue;
            entries.push({ filename: entryPath, content: strFromU8(bytes) });
          }
        } else if (file.filename.toLowerCase().endsWith('.md')) {
          entries.push({ filename: file.filename, content: file.buffer.toString('utf8') });
        }
      }
    } else if (/^application\/json/i.test(contentType)) {
      const input = await readJsonBody(req, 2 * 1024 * 1024);
      fields(input, ['files', 'dryRun', 'overwrite'], ['files']);
      if (!Array.isArray(input.files)) invalid();
      entries = input.files
        .slice(0, 200)
        .filter((f) => f && typeof f.filename === 'string' && typeof f.content === 'string');
    } else {
      throw new ApiError(415, 'invalid_input');
    }

    if (!entries.length) throw new ApiError(400, 'no_markdown_files');

    const results = [];
    const now = new Date().toISOString();

    for (const entry of entries.slice(0, 200)) {
      const { meta, content } = parseFrontmatterMarkdown(entry.content);
      const fallbackTitle = entry.filename.split('/').pop().replace(/\.md$/i, '');
      const title = String(meta.title || fallbackTitle || 'Untitled').trim().slice(0, 200);
      const slug = normalizeSlug(String(meta.slug || fallbackTitle || title), 'import');
      const status = POST_STATUSES.includes(meta.status) ? meta.status : 'draft';
      const lang = SUPPORTED_POST_LANGS.includes(meta.lang) ? meta.lang : 'zh';
      const existing = db.prepare('SELECT id FROM posts WHERE slug = ?').get(slug);

      if (dryRun) {
        results.push({
          filename: entry.filename,
          slug,
          title,
          status,
          action: existing ? (overwrite ? 'update' : 'skip') : 'create',
        });
        continue;
      }

      if (existing && !overwrite) {
        results.push({ filename: entry.filename, slug, title, action: 'skipped' });
        continue;
      }

      let categoryId = null;
      if (meta.category) {
        const catSlug = normalizeSlug(String(meta.category), 'cat');
        let cat = db.prepare('SELECT id FROM categories WHERE slug = ?').get(catSlug);
        if (!cat) {
          const cid = randomUUID();
          db.prepare(
            'INSERT INTO categories (id, slug, name, description, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
          ).run(cid, catSlug, String(meta.category).trim().slice(0, 64), '', now, now);
          cat = { id: cid };
        }
        categoryId = cat.id;
      }

      const contentMd = content || `# ${title}`;
      const excerpt = meta.excerpt ? String(meta.excerpt).slice(0, 600) : deriveExcerpt(contentMd);
      const { wordCount, readingMinutes } = computeReadingMetrics(contentMd);
      const publishedAt =
        status === 'published' ? isoDateOptional(meta.publishedAt) || now : null;
      const scheduledAt = status === 'scheduled' ? isoDateOptional(meta.scheduledAt) : null;
      const coverUrl = meta.cover ? safeUrl(String(meta.cover), { allowRelative: true, max: 512 }) : '';

      let postId = existing?.id;
      db.exec('BEGIN IMMEDIATE');
      try {
        if (existing) {
          db.prepare(
            `UPDATE posts SET title = ?, excerpt = ?, content_md = ?, cover_url = ?, lang = ?,
             status = ?, pinned = ?, allow_comments = ?, category_id = ?, word_count = ?,
             reading_minutes = ?, seo_title = ?, seo_description = ?, published_at = COALESCE(?, published_at),
             scheduled_at = ?, updated_at = ? WHERE id = ?`,
          ).run(
            title,
            excerpt,
            contentMd,
            coverUrl,
            lang,
            status,
            meta.pinned ? 1 : 0,
            meta.allowComments === false ? 0 : 1,
            categoryId,
            wordCount,
            readingMinutes,
            String(meta.seoTitle || '').slice(0, 200),
            String(meta.seoDescription || '').slice(0, 400),
            publishedAt,
            scheduledAt,
            now,
            existing.id,
          );
        } else {
          postId = randomUUID();
          db.prepare(
            `INSERT INTO posts (
              id, slug, title, excerpt, content_md, cover_url, lang, status, pinned, allow_comments,
              author_id, category_id, word_count, reading_minutes, seo_title, seo_description,
              published_at, scheduled_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            postId,
            slug,
            title,
            excerpt,
            contentMd,
            coverUrl,
            lang,
            status,
            meta.pinned ? 1 : 0,
            meta.allowComments === false ? 0 : 1,
            admin.id,
            categoryId,
            wordCount,
            readingMinutes,
            String(meta.seoTitle || '').slice(0, 200),
            String(meta.seoDescription || '').slice(0, 400),
            publishedAt,
            scheduledAt,
            now,
            now,
          );
        }
        if (Array.isArray(meta.tags)) {
          db.prepare('DELETE FROM post_tags WHERE post_id = ?').run(postId);
          for (const rawTag of meta.tags.slice(0, 20)) {
            const tName = String(rawTag || '').trim().slice(0, 40);
            if (!tName) continue;
            const tSlug = normalizeSlug(tName, 'tag');
            let tag = db.prepare('SELECT id FROM tags WHERE slug = ?').get(tSlug);
            if (!tag) {
              const tid = randomUUID();
              db.prepare('INSERT INTO tags (id, slug, name, created_at) VALUES (?, ?, ?, ?)').run(
                tid,
                tSlug,
                tName,
                now,
              );
              tag = { id: tid };
            }
            db.prepare('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)').run(postId, tag.id);
          }
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      results.push({ filename: entry.filename, slug, title, action: existing ? 'updated' : 'created' });
    }

    if (!dryRun) {
      writeAuditLog(db, {
        user: admin,
        action: 'data.import_markdown',
        targetType: 'import',
        detail: { count: results.length },
        ip,
      });
    }
    send(200, { dryRun, results });
    return true;
  }

  // ── 5. SQLite Consistent Hot Backup (VACUUM INTO) ─────────────────────────
  if (method === 'GET' && path === `${BASE}/backup/sqlite`) {
    const admin = auth.requirePermission(req, 'data:ops');
    const backupFile = createConsistentBackupFile(db);
    writeAuditLog(db, { user: admin, action: 'data.backup_sqlite', targetType: 'backup', ip });
    const size = statSync(backupFile).size;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    res.writeHead(200, {
      'Content-Type': 'application/vnd.sqlite3',
      'Content-Disposition': `attachment; filename="wwwss-backup-${stamp}.sqlite"`,
      'Content-Length': String(size),
      'Cache-Control': 'no-store',
    });
    const stream = createReadStream(backupFile);
    const cleanup = () => {
      try {
        unlinkSync(backupFile);
      } catch {
        /* ignore */
      }
    };
    stream.on('close', cleanup);
    stream.on('error', cleanup);
    stream.pipe(res);
    return true;
  }

  // ── 6. Audit Logs Viewer (admin only) ─────────────────────────────────────
  if (method === 'GET' && path === `${BASE}/audit-logs`) {
    auth.requirePermission(req, 'audit:read');
    const { offset, limit } = pageParams(url, 40);
    const q = url.searchParams.get('q')?.trim() ?? '';
    const action = url.searchParams.get('action')?.trim() ?? '';
    const where = ['1 = 1'];
    const params = [];
    if (action) {
      where.push('action = ?');
      params.push(action);
    }
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(username LIKE ? ESCAPE '\\' OR action LIKE ? ESCAPE '\\' OR target_type LIKE ? ESCAPE '\\' OR detail_json LIKE ? ESCAPE '\\')");
      params.push(like, like, like, like);
    }
    const rows = db
      .prepare(`SELECT * FROM audit_logs WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, limit + 1, offset);
    send(200, {
      logs: rows.slice(0, limit).map((r) => ({
        id: r.id,
        userId: r.user_id,
        username: r.username,
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        detail: safeJsonParse(r.detail_json),
        ip: r.ip,
        createdAt: r.created_at,
      })),
      hasMore: rows.length > limit,
    });
    return true;
  }

  return false;
}

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}
