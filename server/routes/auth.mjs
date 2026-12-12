import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  STAFF_ROLES,
  checkAuthLockout,
  clearAuthLockout,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashPassword,
  hashRecoveryCode,
  recordAuthFailure,
  sha256Hex,
  totpOtpAuthUrl,
  validPasswordHash,
  verifyPassword,
  verifyTotpToken,
} from '../auth.mjs';
import {
  ApiError,
  POSITIVE_UID_RE,
  PURE_DIGITS_RE,
  USERNAME_RE,
  email,
  fields,
  gravatarAvatarUrl,
  invalid,
  readJsonBody,
  readRawBody,
  safeUrl,
  text,
  writeAuditLog,
} from '../http-utils.mjs';
import { MAX_UPLOAD_BYTES, parseMultipart, saveUploadedImage } from '../media.mjs';
import {
  getRegistrationPolicyFlags,
  getSecretSetting,
  getSiteSettings,
  hasSecretSetting,
} from '../settings.mjs';
import {
  OAUTH_COOKIE_TTL_SEC,
  OAUTH_PENDING_COOKIE_NAME,
  OAUTH_TX_COOKIE_NAME,
  buildAuthorizeUrl,
  buildOAuthCookieHeader,
  buildPkcePair,
  exchangeOAuthProfile,
  getPublicOAuthSettings,
  isValidOAuthProvider,
  normalizeOAuthSettings,
  openOAuthCookie,
  parseNamedCookie,
  resolveOAuthCallbackUrl,
  sanitizeReturnTo,
  sealOAuthCookie,
  suggestOAuthUsername,
} from '../oauth.mjs';
import { getPublicAiSettings } from '../ai-config.mjs';
import { dispatchCircleNotification, formatNotificationPrefs } from '../circles-notify.mjs';
import { normalizePowCaptchaSettings, requirePowIfEnabled } from '../pow.mjs';
import { allocateNextUid, classifyUidVanity } from '../uid.mjs';
import { awardActivationBonuses, getEconomySettings, getUserInventoryMap } from '../economy.mjs';
import { checkAndGrantAchievementMedals, getEquippedMedalsMap } from '../economy-market.mjs';
import { getBizDate, resolveUserLevelState } from '../economy-config.mjs';
import { LEGAL_POLICY_VERSION } from '../legal.mjs';
import {
  assertValidWebAuthnRpId,
  generateChallenge,
  resolveAllowedWebAuthnOrigins,
  resolveRpIdFromRequest,
  verifyPasskeyAuthentication,
  verifyPasskeyRegistration,
} from '../webauthn.mjs';

const BASE = '/api/auth';

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'ai',
  'root',
  'system',
  'staff',
  'mod',
  'moderator',
  'owner',
  'www',
  'wwwss',
  'support',
  'security',
  'api',
  'assets',
  'uploads',
  'circles',
  'c',
  'shanshi',
  'market',
  'arcade',
  'games',
  'play',
  'notes',
  'archive',
  'links',
  'series',
  'guestbook',
  'domains',
  'observatory',
  'authors',
  'u',
  'i',
  'login',
  'register',
  'me',
  'settings',
  'notifications',
  'verify-email',
  'reset-password',
  'oauth',
  'unsubscribe',
  'terms',
  'privacy',
  'rules',
  'legal',
  'pages',
  'null',
  'undefined',
]);

export function formatMemberUser(row, db = null) {
  if (!row) return null;
  let unreadNotifications = 0;
  let ownedCirclesCount = 0;
  if (db) {
    unreadNotifications = db
      .prepare('SELECT COUNT(*) AS c FROM user_notifications WHERE recipient_id = ? AND is_read = 0')
      .get(row.id).c;
    ownedCirclesCount = db
      .prepare(
        `SELECT COUNT(*) AS c FROM circle_members cm
         JOIN circles c ON c.id = cm.circle_id
         WHERE cm.user_id = ? AND cm.role = 'owner' AND c.status != 'archived'`,
      )
      .get(row.id).c;
  }
  const uidMeta = classifyUidVanity(db, row.uid);
  let coinLevelInfo = null;
  let checkedInToday = false;
  let equippedMedals = [];
  let ownedMedalsCount = 0;
  let inventory = {};
  let inventoryCount = 0;
  let oauthProviders = [];
  if (db) {
    const ecoCfg = getEconomySettings(db);
    const lvState = resolveUserLevelState(
      {
        coinLevel: row.coin_level ?? 1,
        coinEarnedTotal: row.coin_earned_total ?? 0,
        coinBalance: row.coin_balance ?? 0,
      },
      ecoCfg,
    );
    coinLevelInfo = {
      level: lvState.level,
      nameZh: lvState.current.nameZh,
      nameEn: lvState.current.nameEn,
      badgeTone: lvState.current.badgeTone,
      canUpgradeNow: lvState.canUpgradeNow,
    };
    const todayBiz = getBizDate(new Date(), ecoCfg.timezone);
    checkedInToday = Boolean(
      db.prepare('SELECT 1 FROM coin_checkins WHERE user_id = ? AND checkin_date = ?').get(row.id, todayBiz),
    );
    equippedMedals = getEquippedMedalsMap(db, [row.id]).get(row.id) || [];
    ownedMedalsCount = Number(
      db.prepare('SELECT COUNT(*) AS c FROM user_medals WHERE user_id = ?').get(row.id)?.c || 0,
    );
    inventory = getUserInventoryMap(db, row.id);
    inventoryCount = Object.values(inventory).reduce((acc, n) => acc + Number(n || 0), 0);
    oauthProviders = db
      .prepare(
        `SELECT provider, provider_username, provider_email, created_at, last_used_at
         FROM user_oauth_accounts
         WHERE user_id = ?
         ORDER BY created_at ASC`,
      )
      .all(row.id)
      .map((oa) => ({
        provider: oa.provider,
        providerUsername: oa.provider_username || '',
        providerEmail: oa.provider_email || '',
        createdAt: oa.created_at,
        lastUsedAt: oa.last_used_at || null,
      }));
  }
  return {
    id: row.id,
    uid: uidMeta.uid,
    isVanityUid: uidMeta.isVanityUid,
    uidLabel: uidMeta.uidLabel,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    avatarUrl: row.avatar_url || gravatarAvatarUrl(row.email) || '',
    customAvatarUrl: row.avatar_url || '',
    avatarFrame: row.avatar_frame || '',
    nameStyle: row.name_style || '',
    cardTheme: row.card_theme || '',
    sealStyle: row.seal_style || '',
    floorStyle: row.floor_style || '',
    medalSlots: Math.max(3, Math.min(5, Number(row.medal_slots ?? 3))),
    bio: row.bio || '',
    role: row.role,
    status: row.status,
    hasPassword: validPasswordHash(row.password_hash),
    oauthProviders,
    emailVerified: Boolean(row.email_verified_at),
    emailVerifiedAt: row.email_verified_at || null,
    totpEnabled: Boolean(row.totp_enabled),
    circleQuota: Number(row.circle_quota ?? 1),
    ownedCirclesCount,
    unreadNotifications,
    coinBalance: Number(row.coin_balance ?? 0),
    coinEarnedTotal: Number(row.coin_earned_total ?? 0),
    coinSpentTotal: Number(row.coin_spent_total ?? 0),
    coinLevel: Number(row.coin_level ?? 1),
    coinLevelInfo,
    checkinStreak: Number(row.checkin_streak ?? 0),
    checkedInToday,
    checkinBoostRemaining: Number(row.checkin_boost_remaining ?? 0),
    checkinCritCharges: Number(row.checkin_crit_charges ?? 0),
    streakFreezeCharges: Number(row.streak_freeze_charges ?? 0),
    customSeal: row.custom_seal || '',
    customSealEnabled: row.custom_seal_enabled !== undefined ? Boolean(row.custom_seal_enabled) : true,
    equippedMedals,
    ownedMedalsCount,
    inventory,
    inventoryCount,
    legalAcceptedVersion: row.legal_accepted_version || null,
    legalAcceptedAt: row.legal_accepted_at || null,
    currentLegalVersion: LEGAL_POLICY_VERSION,
    needsLegalReaccept: (row.legal_accepted_version || null) !== LEGAL_POLICY_VERSION,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

function getOrCreateNotificationPrefs(db, userId) {
  let row = db.prepare('SELECT * FROM user_notification_prefs WHERE user_id = ?').get(userId);
  if (!row) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT OR IGNORE INTO user_notification_prefs
       (user_id, inapp_replies, inapp_mentions, inapp_governance, inapp_economy,
        email_replies, email_mentions, email_governance, email_economy_events, email_economy_digest, disabled_types_json, updated_at)
       VALUES (?, 1, 1, 1, 1, 1, 0, 1, 1, 0, '[]', ?)`,
    ).run(userId, now);
    row = db.prepare('SELECT * FROM user_notification_prefs WHERE user_id = ?').get(userId);
  }
  return formatNotificationPrefs(row);
}

function createEmailToken(db, { userId, purpose, targetEmail = '', ttlMs }) {
  const rawToken = randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  // Invalidate older unused tokens for same user + purpose
  db.prepare(
    'UPDATE auth_email_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL',
  ).run(nowIso, userId, purpose);
  db.prepare(
    `INSERT INTO auth_email_tokens (id, user_id, purpose, target_email, token_hash, expires_at, used_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
  ).run(randomUUID(), userId, purpose, targetEmail, tokenHash, now + ttlMs, nowIso);
  return rawToken;
}

export function evaluateRegInvite(db, rawCode, circleCfg = {}) {
  const flags = getRegistrationPolicyFlags(circleCfg);
  const regMode = flags.legacyMode;
  const regModes = flags.modes;
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (flags.isClosed) {
    return { valid: false, status: 'registration_closed', registrationMode: regMode, registrationModes: regModes };
  }
  if (!code || code.length > 64) {
    return { valid: false, status: 'not_found', registrationMode: regMode, registrationModes: regModes };
  }
  const row = db
    .prepare(
      `SELECT i.*,
              u.id AS creator_id, u.uid AS creator_uid, u.username AS creator_username,
              u.display_name AS creator_display_name, u.email AS creator_email,
              u.avatar_url AS creator_avatar_url, u.avatar_frame AS creator_avatar_frame,
              u.role AS creator_role, u.status AS creator_status
       FROM auth_reg_invites i
       LEFT JOIN users u ON u.id = i.created_by
       WHERE i.code_hash = ?
       LIMIT 1`,
    )
    .get(sha256Hex(code));
  if (!row) {
    return { valid: false, status: 'not_found', registrationMode: regMode, registrationModes: regModes };
  }
  const nowIso = new Date().toISOString();
  if (row.revoked_at) {
    return { valid: false, status: 'revoked', registrationMode: regMode, registrationModes: regModes };
  }
  if (row.expires_at && row.expires_at <= nowIso) {
    return { valid: false, status: 'expired', registrationMode: regMode, registrationModes: regModes };
  }
  if (Number(row.uses_count || 0) >= Number(row.max_uses || 1)) {
    return { valid: false, status: 'exhausted', registrationMode: regMode, registrationModes: regModes };
  }
  const issuerScope = row.issuer_scope === 'member' ? 'member' : 'admin';
  if (issuerScope === 'member') {
    if (!flags.allowsMemberInvite) {
      return {
        valid: false,
        status: flags.allowsAdminInvite ? 'invite_admin_only' : 'member_invites_disabled',
        registrationMode: regMode,
        registrationModes: regModes,
      };
    }
    if (!row.creator_id || row.creator_status !== 'active') {
      return { valid: false, status: 'inviter_unavailable', registrationMode: regMode, registrationModes: regModes };
    }
  } else if (!flags.allowsAnyInvite) {
    return { valid: false, status: 'member_invites_disabled', registrationMode: regMode, registrationModes: regModes };
  }
  let inviter = null;
  if (row.creator_id) {
    const uidMeta = classifyUidVanity(db, row.creator_uid);
    inviter = {
      id: row.creator_id,
      uid: uidMeta.uid,
      isVanityUid: uidMeta.isVanityUid,
      uidLabel: uidMeta.uidLabel,
      username: row.creator_username,
      displayName: row.creator_display_name || row.creator_username,
      avatarUrl: row.creator_avatar_url || gravatarAvatarUrl(row.creator_email) || '',
      avatarFrame: row.creator_avatar_frame || '',
      role: row.creator_role,
    };
  }
  const maxUses = Number(row.max_uses || 1);
  const usesCount = Number(row.uses_count || 0);
  return {
    valid: true,
    status: 'valid',
    inviteRow: row,
    issuerScope,
    maxUses,
    usesCount,
    remainingUses: Math.max(0, maxUses - usesCount),
    expiresAt: row.expires_at || null,
    note: row.note || '',
    registrationMode: regMode,
    registrationModes: regModes,
    inviter,
  };
}

function computeMemberInviteSummary(db, user, circleCfg = {}, smtpEnabled = false) {
  const flags = getRegistrationPolicyFlags(circleCfg);
  const regMode = flags.legacyMode;
  const regModes = flags.modes;
  const isAdmin = user.role === 'admin';
  const defaultQuota = Number.isInteger(circleCfg?.defaultMemberInviteQuota)
    ? circleCfg.defaultMemberInviteQuota
    : 5;
  const siteDefaultExpireDays = Number.isInteger(circleCfg?.memberInviteExpireDays)
    ? circleCfg.memberInviteExpireDays
    : 7;
  const customExpireDays = user.invite_expire_days != null ? Number(user.invite_expire_days) : null;
  const defaultExpireDays = customExpireDays != null ? customExpireDays : siteDefaultExpireDays;
  const siteMaxUsesPerLink = Number.isInteger(circleCfg?.memberInviteMaxUsesPerLink)
    ? circleCfg.memberInviteMaxUsesPerLink
    : 10;
  const maxUsesPerLink = isAdmin ? 100 : siteMaxUsesPerLink;
  const maxActiveLinks = Number.isInteger(circleCfg?.memberInviteMaxActiveLinks)
    ? circleCfg.memberInviteMaxActiveLinks
    : 20;
  const totalQuota = isAdmin ? null : user.invite_quota != null ? Number(user.invite_quota) : defaultQuota;
  const nowIso = new Date().toISOString();

  const scopeFilter = isAdmin ? '' : " AND issuer_scope = 'member'";
  const agg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) THEN max_uses ELSE uses_count END), 0) AS committed,
         COALESCE(SUM(uses_count), 0) AS used_slots,
         COALESCE(SUM(CASE WHEN revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) AND uses_count < max_uses THEN 1 ELSE 0 END), 0) AS active_links
       FROM auth_reg_invites
       WHERE created_by = ?${scopeFilter}`,
    )
    .get(nowIso, nowIso, user.id);

  const committedSlots = Number(agg?.committed || 0);
  const usedSlots = Number(agg?.used_slots || 0);
  const activeLinks = Number(agg?.active_links || 0);
  const invitedCount = Number(
    db.prepare('SELECT COUNT(*) AS c FROM users WHERE invited_by = ?').get(user.id)?.c || 0,
  );
  const remainingQuota = isAdmin ? null : Math.max(0, totalQuota - committedSlots);
  const modeAllowsCreate = !flags.isClosed && (isAdmin ? flags.allowsAnyInvite : flags.allowsMemberInvite);
  const needsEmailVerify = !isAdmin && Boolean(circleCfg?.requireEmailVerification && smtpEnabled && !user.email_verified_at);
  const canCreate =
    user.status === 'active' &&
    modeAllowsCreate &&
    !needsEmailVerify &&
    (isAdmin || remainingQuota > 0);

  return {
    registrationMode: regMode,
    registrationModes: regModes,
    isUnlimited: isAdmin,
    totalQuota,
    defaultQuota,
    defaultExpireDays,
    siteDefaultExpireDays,
    customExpireDays,
    maxUsesPerLink,
    committedSlots,
    usedSlots,
    invitedCount,
    activeLinks,
    maxActiveLinks,
    remainingQuota,
    modeAllowsCreate,
    needsEmailVerify,
    canCreate,
  };
}

export async function handleAuthRoutes(ctx) {
  const { req, res, url, path, method, db, config, send, rateLimit, auth, notify, ip } = ctx;
  if (!path.startsWith(`${BASE}/`)) return false;

  const settings = getSiteSettings(db);
  const circleCfg = settings.circles || {};
  const smtpEnabled = Boolean(settings.smtp?.enabled);

  // 1. GET /api/auth/session
  if (method === 'GET' && path === `${BASE}/session`) {
    const user = auth.currentUser(req, 'member');
    const regFlags = getRegistrationPolicyFlags(circleCfg);
    const inviteSummary = user ? computeMemberInviteSummary(db, user, circleCfg, smtpEnabled) : null;
    send(200, {
      authenticated: Boolean(user),
      circlesEnabled: circleCfg.enabled !== false,
      registrationMode: regFlags.legacyMode,
      registrationModes: regFlags.modes,
      requireEmailVerification: Boolean(circleCfg.requireEmailVerification),
      creationPolicy: circleCfg.creationPolicy || 'staff_only',
      canCreateMemberInvites: Boolean(inviteSummary?.canCreate),
      smtpEnabled,
      powCaptcha: normalizePowCaptchaSettings(settings.powCaptcha),
      ai: getPublicAiSettings(settings.ai, hasSecretSetting(db, 'aiApiKey')),
      oauth: getPublicOAuthSettings(
        settings.oauth,
        hasSecretSetting(db, 'oauthGithubClientSecret'),
        hasSecretSetting(db, 'oauthGoogleClientSecret'),
      ),
      user: formatMemberUser(user, db),
    });
    return true;
  }

  // 1b. GET /api/auth/invite-preview?code=... (public invite validation & inviter card preview)
  if (method === 'GET' && path === `${BASE}/invite-preview`) {
    rateLimit(req, 'profile');
    const code = String(url?.searchParams?.get('code') || '').trim();
    const evaluated = evaluateRegInvite(db, code, circleCfg);
    if (!evaluated.valid) {
      send(200, {
        valid: false,
        status: evaluated.status,
        registrationMode: evaluated.registrationMode,
        registrationModes: evaluated.registrationModes,
      });
      return true;
    }
    send(200, {
      valid: true,
      status: 'valid',
      code,
      issuerScope: evaluated.issuerScope,
      maxUses: evaluated.maxUses,
      usesCount: evaluated.usesCount,
      remainingUses: evaluated.remainingUses,
      expiresAt: evaluated.expiresAt,
      registrationMode: evaluated.registrationMode,
      registrationModes: evaluated.registrationModes,
      inviter: evaluated.inviter,
    });
    return true;
  }

  // 2. POST /api/auth/register
  if (method === 'POST' && path === `${BASE}/register`) {
    if (circleCfg.enabled === false) throw new ApiError(403, 'circles_disabled');
    const regFlags = getRegistrationPolicyFlags(circleCfg);
    if (regFlags.isClosed) throw new ApiError(403, 'registration_closed');

    const input = await readJsonBody(req, 16384);
    fields(
      input,
      ['username', 'displayName', 'email', 'password', 'inviteCode', 'acceptLegal', 'legalVersion', 'powToken', 'hp', 'elapsedMs'],
      ['username', 'email', 'password'],
    );

    // Honeypot trap for bots: pretend accepted without persisting
    if (typeof input.hp === 'string' && input.hp.trim() !== '') {
      send(202, { pending: 'verification' });
      return true;
    }

    if (input.acceptLegal !== true) {
      throw new ApiError(400, 'legal_consent_required');
    }

    rateLimit(req, 'register');

    requirePowIfEnabled(db, {
      settings,
      secret: config.encryptionSecret,
      scope: 'register',
      token: input.powToken,
    });

    const username = String(input.username || '').trim().toLowerCase();
    if (RESERVED_USERNAMES.has(username)) {
      invalid('username_reserved');
    }
    if (PURE_DIGITS_RE.test(username)) {
      invalid('username_numeric_not_allowed');
    }
    if (!USERNAME_RE.test(username)) {
      invalid('invalid_username');
    }
    const addr = email(input.email);
    if (!addr) invalid('invalid_email');
    if (typeof input.password !== 'string' || input.password.length < 8 || input.password.length > 256) {
      invalid('weak_password');
    }
    const displayName =
      typeof input.displayName === 'string' && input.displayName.trim()
        ? text(input.displayName, 48)
        : username;

    if (db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(username)) {
      throw new ApiError(409, 'username_taken');
    }
    if (db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(addr)) {
      throw new ApiError(409, 'email_taken');
    }

    let inviteRow = null;
    const rawInviteCode = typeof input.inviteCode === 'string' ? input.inviteCode.trim() : '';
    if (regFlags.requiresInvite && !rawInviteCode) {
      throw new ApiError(400, 'invite_required');
    }
    if (rawInviteCode) {
      const checkedInvite = evaluateRegInvite(db, rawInviteCode, circleCfg);
      if (!checkedInvite.valid) {
        if (checkedInvite.status === 'invite_admin_only') {
          throw new ApiError(403, 'invite_admin_only');
        }
        if (checkedInvite.status === 'inviter_unavailable') {
          throw new ApiError(403, 'inviter_unavailable');
        }
        if (checkedInvite.status === 'member_invites_disabled') {
          throw new ApiError(403, 'member_invites_disabled');
        }
        throw new ApiError(403, 'invalid_invite');
      }
      inviteRow = checkedInvite.inviteRow;
    }

    const needVerify = Boolean(circleCfg.requireEmailVerification && smtpEnabled);
    let initialStatus = 'active';
    if (inviteRow) {
      // Valid invite code / member invite link bypasses manual approval in hybrid modes
      initialStatus = needVerify ? 'pending_verification' : 'active';
    } else if (regFlags.allowsApproval) {
      initialStatus = 'pending_approval';
    } else if (needVerify) {
      initialStatus = 'pending_verification';
    }

    const id = randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(input.password);
    const defaultQuota = Number.isInteger(circleCfg.defaultCircleQuota) ? circleCfg.defaultCircleQuota : 1;

    let allocatedUid = null;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (inviteRow) {
        if (inviteRow.issuer_scope === 'member') {
          const inviterCheck = db.prepare('SELECT status FROM users WHERE id = ?').get(inviteRow.created_by);
          if (!inviterCheck || inviterCheck.status !== 'active') {
            throw new ApiError(403, 'inviter_unavailable');
          }
        }
        const updated = db
          .prepare(
            `UPDATE auth_reg_invites
             SET uses_count = uses_count + 1
             WHERE id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) AND uses_count < max_uses`,
          )
          .run(inviteRow.id, now);
        if (!updated.changes) throw new ApiError(403, 'invalid_invite');
      }
      allocatedUid = allocateNextUid(db);
      db.prepare(
        `INSERT INTO users (
          id, uid, username, display_name, email, avatar_url, bio, password_hash,
          role, status, totp_secret_enc, totp_enabled, recovery_codes_json,
          email_verified_at, circle_quota, invite_quota, invited_by, invite_id,
          legal_accepted_version, legal_accepted_at, legal_accepted_ip,
          token_version, created_at, updated_at, last_login_at
        ) VALUES (?, ?, ?, ?, ?, '', '', ?, 'member', ?, '', 0, '[]', NULL, ?, NULL, ?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
      ).run(
        id,
        allocatedUid,
        username,
        displayName,
        addr,
        passwordHash,
        initialStatus,
        defaultQuota,
        inviteRow?.created_by || null,
        inviteRow?.id || null,
        LEGAL_POLICY_VERSION,
        now,
        ip || '',
        now,
        now,
      );

      db.prepare(
        `INSERT OR IGNORE INTO user_notification_prefs
         (user_id, inapp_replies, inapp_mentions, inapp_governance, email_replies, email_mentions, email_governance, updated_at)
         VALUES (?, 1, 1, 1, 1, 0, 1, ?)`,
      ).run(id, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    writeAuditLog(db, {
      user: created,
      action: 'member.register',
      targetType: 'user',
      targetId: id,
      detail: {
        uid: allocatedUid,
        username,
        status: initialStatus,
        inviteId: inviteRow?.id || null,
        legalVersion: LEGAL_POLICY_VERSION,
        elapsedMs: typeof input.elapsedMs === 'number' ? Math.round(input.elapsedMs) : null,
      },
      ip,
    });

    if (initialStatus === 'pending_approval') {
      send(202, { pending: 'approval', authenticated: false, uid: allocatedUid });
      return true;
    }

    if (initialStatus === 'pending_verification') {
      const rawVerifyToken = createEmailToken(db, {
        userId: id,
        purpose: 'verify_email',
        targetEmail: addr,
        ttlMs: 24 * 60 * 60 * 1000,
      });
      notify.sendAuthEmail?.({ to: addr, purpose: 'verify_email', username, token: rawVerifyToken });
      send(202, { pending: 'verification', authenticated: false, uid: allocatedUid });
      return true;
    }

    // Active immediately (open/invite_only without SMTP verification requirement)
    awardActivationBonuses(db, notify, created);
    checkAndGrantAchievementMedals(db, notify, created.id, { silent: true });
    if (created.invited_by) {
      checkAndGrantAchievementMedals(db, notify, created.invited_by);
      dispatchCircleNotification(db, notify, {
        recipientId: created.invited_by,
        actorId: created.id,
        type: 'invite_redeemed',
        title: `你邀请的 ${created.display_name || created.username} 已成功加入社区`,
        excerpt: `受邀好友 @${created.username}（UID #${created.uid ?? '—'}）已使用你的邀请码完成注册。`,
        linkUrl: `/u/${encodeURIComponent(created.username)}`,
      });
    }
    const rawSession = randomBytes(32).toString('hex');
    auth.createSession(req, res, created, rawSession, 'member');
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, id);
    send(201, {
      authenticated: true,
      user: formatMemberUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id), db),
    });
    return true;
  }

  // 3. POST /api/auth/login
  if (method === 'POST' && path === `${BASE}/login`) {
    rateLimit(req, 'login');
    const input = await readJsonBody(req, 16384);
    fields(input, ['identifier', 'password', 'totpCode'], ['identifier', 'password']);
    const identifier = String(input.identifier || '').trim().toLowerCase();
    if (!identifier || identifier.length > 254 || typeof input.password !== 'string' || input.password.length > 1024) {
      invalid();
    }

    const lockKeys = [`member:ip:${ip}`, `member:ident:${identifier}`];
    const lock = checkAuthLockout(db, lockKeys);
    if (lock.locked) {
      throw new ApiError(423, 'account_locked', { retryAfterSec: Math.ceil(lock.retryAfterMs / 1000) });
    }

    const cleanUidIdent = identifier.startsWith('#') ? identifier.slice(1) : identifier;
    const user = POSITIVE_UID_RE.test(cleanUidIdent)
      ? db.prepare('SELECT * FROM users WHERE uid = ? LIMIT 1').get(Number(cleanUidIdent)) ||
        db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1').get(identifier)
      : db
          .prepare("SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR (email != '' AND LOWER(email) = LOWER(?)) LIMIT 1")
          .get(identifier, identifier);

    if (!user || user.is_ai || !(await verifyPassword(input.password, user.password_hash))) {
      recordAuthFailure(db, lockKeys);
      throw new ApiError(401, 'invalid_credentials');
    }

    // Only disclose account status AFTER password matches (anti-enumeration)
    if (user.status === 'pending_verification') {
      throw new ApiError(403, 'email_not_verified', { canResend: smtpEnabled });
    }
    if (user.status === 'pending_approval') {
      throw new ApiError(403, 'account_pending_approval');
    }
    if (user.status !== 'active') {
      throw new ApiError(403, 'account_disabled');
    }

    if (user.totp_enabled) {
      const code = typeof input.totpCode === 'string' ? input.totpCode.trim() : '';
      if (!code) {
        send(200, { authenticated: false, totpRequired: true });
        return true;
      }
      const secret = decryptSecret(user.totp_secret_enc, config.encryptionSecret);
      let ok = Boolean(secret && verifyTotpToken(secret, code));
      if (!ok) {
        const storedHashes = JSON.parse(user.recovery_codes_json || '[]');
        const hashed = hashRecoveryCode(code);
        const idx = storedHashes.indexOf(hashed);
        if (idx !== -1) {
          ok = true;
          storedHashes.splice(idx, 1);
          db.prepare('UPDATE users SET recovery_codes_json = ? WHERE id = ?').run(
            JSON.stringify(storedHashes),
            user.id,
          );
          writeAuditLog(db, {
            user,
            action: 'member.recovery_code_used',
            targetType: 'user',
            targetId: user.id,
            detail: { remaining: storedHashes.length },
            ip,
          });
        }
      }
      if (!ok) {
        recordAuthFailure(db, lockKeys);
        throw new ApiError(401, 'invalid_totp');
      }
    }

    clearAuthLockout(db, lockKeys);
    const rawToken = randomBytes(32).toString('hex');
    auth.createSession(req, res, user, rawToken, 'member');
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), user.id);
    writeAuditLog(db, { user, action: 'member.login', targetType: 'user', targetId: user.id, ip });
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    send(200, { authenticated: true, user: formatMemberUser(fresh, db) });
    return true;
  }

  // 4. POST /api/auth/logout
  if (method === 'POST' && path === `${BASE}/logout`) {
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const user = auth.currentUser(req, 'member');
    auth.destroyCurrentSession(req, res, 'member');
    if (user) writeAuditLog(db, { user, action: 'member.logout', targetType: 'user', targetId: user.id, ip });
    send(200, { ok: true, authenticated: false });
    return true;
  }

  // 5. POST /api/auth/verify-email (strict status guard: never reactivate disabled/suspended/pending_approval)
  if (method === 'POST' && path === `${BASE}/verify-email`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 4096);
    fields(input, ['token'], ['token']);
    const rawToken = String(input.token || '').trim();
    if (!rawToken || rawToken.length > 256) invalid('invalid_token');

    const tokenRow = db
      .prepare("SELECT * FROM auth_email_tokens WHERE token_hash = ? AND purpose = 'verify_email'")
      .get(sha256Hex(rawToken));
    if (!tokenRow || tokenRow.used_at || tokenRow.expires_at <= Date.now()) {
      throw new ApiError(400, 'invalid_or_expired_token');
    }

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(tokenRow.user_id);
    if (!target || !['pending_verification', 'active'].includes(target.status)) {
      throw new ApiError(403, 'account_not_verifiable');
    }

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE auth_email_tokens SET used_at = ? WHERE id = ?').run(now, tokenRow.id);
      db.prepare(
        `UPDATE users
         SET status = CASE WHEN status = 'pending_verification' THEN 'active' ELSE status END,
             email_verified_at = COALESCE(email_verified_at, ?),
             updated_at = ?
         WHERE id = ? AND status IN ('pending_verification', 'active')`,
      ).run(now, now, target.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const updatedTarget = db.prepare('SELECT * FROM users WHERE id = ?').get(target.id);
    if (updatedTarget?.status === 'active') {
      awardActivationBonuses(db, notify, updatedTarget);
      checkAndGrantAchievementMedals(db, notify, updatedTarget.id, { silent: true });
      if (updatedTarget.invited_by) {
        checkAndGrantAchievementMedals(db, notify, updatedTarget.invited_by);
        if (target.status === 'pending_verification') {
          dispatchCircleNotification(db, notify, {
            recipientId: updatedTarget.invited_by,
            actorId: updatedTarget.id,
            type: 'invite_redeemed',
            title: `你邀请的 ${updatedTarget.display_name || updatedTarget.username} 已完成验证并加入社区`,
            excerpt: `受邀好友 @${updatedTarget.username}（UID #${updatedTarget.uid ?? '—'}）已完成邮箱验证并激活账号。`,
            linkUrl: `/u/${encodeURIComponent(updatedTarget.username)}`,
          });
        }
      }
    }

    send(200, { ok: true, verified: true });
    return true;
  }

  // 6. POST /api/auth/resend-verification (public unauthenticated, anti-enumeration, 60s account cooldown)
  if (method === 'POST' && path === `${BASE}/resend-verification`) {
    rateLimit(req, 'submit');
    if (!smtpEnabled) throw new ApiError(400, 'smtp_disabled');
    const input = await readJsonBody(req, 4096);
    fields(input, ['email'], ['email']);
    const addr = email(input.email);
    if (!addr) invalid('invalid_email');

    const target = db
      .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?) AND status = 'pending_verification'")
      .get(addr);
    if (target) {
      const recent = db
        .prepare(
          "SELECT created_at FROM auth_email_tokens WHERE user_id = ? AND purpose = 'verify_email' ORDER BY created_at DESC LIMIT 1",
        )
        .get(target.id);
      const lastMs = recent ? Date.parse(recent.created_at) : 0;
      if (!lastMs || Date.now() - lastMs >= 60_000) {
        const rawVerifyToken = createEmailToken(db, {
          userId: target.id,
          purpose: 'verify_email',
          targetEmail: addr,
          ttlMs: 24 * 60 * 60 * 1000,
        });
        notify.sendAuthEmail?.({ to: addr, purpose: 'verify_email', username: target.username, token: rawVerifyToken });
      }
    }
    send(200, { ok: true });
    return true;
  }

  // 7. POST /api/auth/forgot-password (public, anti-enumeration)
  if (method === 'POST' && path === `${BASE}/forgot-password`) {
    rateLimit(req, 'submit');
    const input = await readJsonBody(req, 4096);
    fields(input, ['email', 'powToken'], ['email']);
    const addr = email(input.email);
    if (!addr) invalid('invalid_email');

    requirePowIfEnabled(db, {
      settings,
      secret: config.encryptionSecret,
      scope: 'forgot_password',
      token: input.powToken,
    });

    if (smtpEnabled) {
      const target = db
        .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?) AND status = 'active'")
        .get(addr);
      if (target) {
        const rawResetToken = createEmailToken(db, {
          userId: target.id,
          purpose: 'reset_password',
          targetEmail: addr,
          ttlMs: 60 * 60 * 1000,
        });
        notify.sendAuthEmail?.({ to: addr, purpose: 'reset_password', username: target.username, token: rawResetToken });
      }
    }
    send(200, { ok: true });
    return true;
  }

  // 8. POST /api/auth/reset-password
  if (method === 'POST' && path === `${BASE}/reset-password`) {
    rateLimit(req, 'login');
    const input = await readJsonBody(req, 4096);
    fields(input, ['token', 'newPassword'], ['token', 'newPassword']);
    const rawToken = String(input.token || '').trim();
    if (!rawToken || rawToken.length > 256) invalid('invalid_token');
    if (typeof input.newPassword !== 'string' || input.newPassword.length < 8 || input.newPassword.length > 256) {
      invalid('weak_password');
    }

    const tokenRow = db
      .prepare("SELECT * FROM auth_email_tokens WHERE token_hash = ? AND purpose = 'reset_password'")
      .get(sha256Hex(rawToken));
    if (!tokenRow || tokenRow.used_at || tokenRow.expires_at <= Date.now()) {
      throw new ApiError(400, 'invalid_or_expired_token');
    }

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(tokenRow.user_id);
    if (!target || target.status !== 'active') throw new ApiError(403, 'account_disabled');

    const nextHash = await hashPassword(input.newPassword);
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE auth_email_tokens SET used_at = ? WHERE id = ?').run(now, tokenRow.id);
      db.prepare(
        'UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?',
      ).run(nextHash, now, target.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    writeAuditLog(db, { user: target, action: 'member.password_reset', targetType: 'user', targetId: target.id, ip });
    dispatchCircleNotification(db, notify, {
      recipientId: target.id,
      actorId: target.id,
      type: 'security_alert',
      title: '你的账号密码已通过邮件重置',
      excerpt: '所有旧登录会话已自动下线。如非本人操作，请立即重新修改密码并检查安全设置。',
      linkUrl: '/me?tab=security',
      allowSelf: true,
      skipEmail: true,
    });
    send(200, { ok: true });
    return true;
  }

  // 9. POST /api/auth/confirm-email-change (public with token)
  if (method === 'POST' && path === `${BASE}/confirm-email-change`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 4096);
    fields(input, ['token'], ['token']);
    const rawToken = String(input.token || '').trim();
    if (!rawToken || rawToken.length > 256) invalid('invalid_token');

    const tokenRow = db
      .prepare("SELECT * FROM auth_email_tokens WHERE token_hash = ? AND purpose = 'change_email'")
      .get(sha256Hex(rawToken));
    if (!tokenRow || tokenRow.used_at || tokenRow.expires_at <= Date.now() || !tokenRow.target_email) {
      throw new ApiError(400, 'invalid_or_expired_token');
    }

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(tokenRow.user_id);
    if (!target || target.status !== 'active') throw new ApiError(403, 'account_not_verifiable');

    const clash = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')
      .get(tokenRow.target_email, target.id);
    if (clash) throw new ApiError(409, 'email_taken');

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE auth_email_tokens SET used_at = ? WHERE id = ?').run(now, tokenRow.id);
      db.prepare(
        "UPDATE users SET email = ?, email_verified_at = ?, updated_at = ? WHERE id = ? AND status = 'active'",
      ).run(tokenRow.target_email, now, now, target.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    dispatchCircleNotification(db, notify, {
      recipientId: target.id,
      actorId: target.id,
      type: 'security_alert',
      title: '你的绑定邮箱已成功变更',
      excerpt: `账号安全邮箱已更新为 ${tokenRow.target_email}。如非本人操作，请尽快检查账号安全。`,
      linkUrl: '/me?tab=security',
      allowSelf: true,
      skipEmail: true,
    });
    send(200, { ok: true, email: tokenRow.target_email });
    return true;
  }

  // ── Authenticated member endpoints below ──────────────────────────────────
  // ── 9b. Public Passkeys / WebAuthn Login (POST /api/auth/passkeys/login/options & /verify) ──
  if (method === 'POST' && path === `${BASE}/passkeys/login/options`) {
    rateLimit(req, 'login');
    const input = await readJsonBody(req, 4096).catch(() => ({}));
    const identifier = typeof input?.identifier === 'string' ? input.identifier.trim() : '';
    const rpId = assertValidWebAuthnRpId(resolveRpIdFromRequest(req, config.siteUrl));
    const challenge = generateChallenge();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

    db.prepare('DELETE FROM auth_webauthn_challenges WHERE expires_at <= ?').run(now.toISOString());
    db.prepare(
      `INSERT INTO auth_webauthn_challenges (id, challenge, kind, user_id, rp_id, expires_at, created_at)
       VALUES (?, ?, 'login', NULL, ?, ?, ?)`,
    ).run(randomUUID(), challenge, rpId, expiresAt, now.toISOString());

    let allowCredentials = [];
    if (identifier) {
      let targetUser = null;
      if (POSITIVE_UID_RE.test(identifier)) {
        targetUser = db.prepare("SELECT id FROM users WHERE uid = ? AND status = 'active'").get(Number(identifier));
      } else {
        targetUser = db
          .prepare("SELECT id FROM users WHERE (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)) AND status = 'active'")
          .get(identifier, identifier);
      }
      if (targetUser) {
        const rows = db
          .prepare('SELECT credential_id, transports_json FROM user_passkeys WHERE user_id = ?')
          .all(targetUser.id);
        allowCredentials = rows.map((r) => {
          let transports = [];
          try {
            const parsed = JSON.parse(r.transports_json || '[]');
            if (Array.isArray(parsed)) transports = parsed;
          } catch {
            /* ignore */
          }
          return { id: r.credential_id, type: 'public-key', transports };
        });
      }
    }

    send(200, {
      options: {
        challenge,
        rpId,
        timeout: 60000,
        userVerification: 'preferred',
        allowCredentials,
      },
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/passkeys/login/verify`) {
    rateLimit(req, 'login');
    const input = await readJsonBody(req, 32768);
    fields(
      input,
      ['credentialId', 'clientDataJSON', 'authenticatorData', 'signature'],
      ['credentialId', 'clientDataJSON', 'authenticatorData', 'signature'],
    );
    const credId = String(input.credentialId || '').trim();
    if (!credId || credId.length > 512) invalid('invalid_credential_id');

    let clientChallenge = '';
    try {
      const parsed = JSON.parse(Buffer.from(String(input.clientDataJSON || ''), 'base64url').toString('utf8'));
      clientChallenge = String(parsed?.challenge || '');
    } catch {
      throw new ApiError(400, 'passkey_invalid_client_data');
    }

    const nowIso = new Date().toISOString();
    const chRow = db
      .prepare("SELECT * FROM auth_webauthn_challenges WHERE challenge = ? AND kind = 'login' AND expires_at > ?")
      .get(clientChallenge, nowIso);
    if (!chRow) throw new ApiError(400, 'passkey_challenge_expired');
    // Atomic single-use challenge burn
    const burned = db.prepare('DELETE FROM auth_webauthn_challenges WHERE id = ?').run(chRow.id);
    if (Number(burned.changes || 0) !== 1) throw new ApiError(400, 'passkey_challenge_expired');

    const pkRow = db.prepare('SELECT * FROM user_passkeys WHERE credential_id = ?').get(credId);
    if (!pkRow) throw new ApiError(401, 'passkey_not_found');

    const member = db.prepare('SELECT * FROM users WHERE id = ?').get(pkRow.user_id);
    if (!member || member.status !== 'active') {
      throw new ApiError(403, 'account_disabled');
    }

    const verified = verifyPasskeyAuthentication({
      clientDataJSON: input.clientDataJSON,
      authenticatorData: input.authenticatorData,
      signature: input.signature,
      publicKeySpki: pkRow.public_key_spki,
      storedCounter: Number(pkRow.counter || 0),
      expectedChallenge: chRow.challenge,
      expectedRpId: chRow.rp_id,
      expectedOrigins: resolveAllowedWebAuthnOrigins(req, config.siteUrl),
    });

    db.prepare('UPDATE user_passkeys SET counter = ?, last_used_at = ? WHERE id = ?').run(
      verified.counter,
      nowIso,
      pkRow.id,
    );
    const rawToken = randomBytes(32).toString('hex');
    auth.createSession(req, res, member, rawToken, 'member');
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso, member.id);
    writeAuditLog(db, {
      user: member,
      action: 'member.passkey_login',
      targetType: 'passkey',
      targetId: pkRow.id,
      ip,
    });
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(member.id);
    send(200, { authenticated: true, user: formatMemberUser(fresh, db) });
    return true;
  }

  // ── 9c. OAuth 2.0 + PKCE (GitHub / Google) Public Flow ─────────────────────
  const appendResCookie = (cookieStr) => {
    const existing = res.getHeader('Set-Cookie');
    if (!existing) res.setHeader('Set-Cookie', cookieStr);
    else if (Array.isArray(existing)) res.setHeader('Set-Cookie', [...existing, cookieStr]);
    else res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  };

  const redirectTo = (targetPath, extraParams = {}) => {
    const u = new URL(targetPath, 'http://local.invalid');
    for (const [k, v] of Object.entries(extraParams)) {
      if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
    }
    res.writeHead(302, {
      Location: `${u.pathname}${u.search}${u.hash}`,
      'Cache-Control': 'no-store',
    });
    res.end();
  };

  const oauthStartMatch = /^\/api\/auth\/oauth\/(github|google)\/start$/.exec(path);
  if (oauthStartMatch && method === 'GET') {
    rateLimit(req, 'login');
    const provider = oauthStartMatch[1];
    const intent = url.searchParams.get('intent') === 'bind' ? 'bind' : 'login';
    const inviteCode = String(url.searchParams.get('inviteCode') || '').trim().slice(0, 64);
    const returnTo = sanitizeReturnTo(
      url.searchParams.get('returnTo'),
      intent === 'bind' ? '/me?tab=security' : '/',
    );
    const errorBase = intent === 'bind' ? '/me?tab=security' : '/login';

    const oauthCfg = normalizeOAuthSettings(settings.oauth);
    const secretKey = provider === 'github' ? 'oauthGithubClientSecret' : 'oauthGoogleClientSecret';
    const clientId = oauthCfg[provider].clientId;
    const clientSecret = getSecretSetting(db, secretKey, config.encryptionSecret);
    if (!oauthCfg[provider].enabled || !clientId || !clientSecret) {
      redirectTo(errorBase, { oauthError: 'oauth_not_configured' });
      return true;
    }

    let bindUserId = '';
    let bindTokenHash = '';
    if (intent === 'bind') {
      const bindMember = auth.currentUser(req, 'member');
      const tokenHash = auth.currentTokenHash(req, 'member');
      if (!bindMember || !tokenHash) {
        redirectTo('/login', { oauthError: 'unauthorized' });
        return true;
      }
      bindUserId = bindMember.id;
      bindTokenHash = tokenHash;
    }

    const state = randomBytes(24).toString('base64url');
    const { codeVerifier, codeChallenge } = buildPkcePair();
    const redirectUri = resolveOAuthCallbackUrl({ provider, req, config, oauthCfg });
    const sealedTx = sealOAuthCookie(
      {
        provider,
        state,
        codeVerifier,
        redirectUri,
        intent,
        bindUserId,
        bindTokenHash,
        inviteCode,
        returnTo,
      },
      config.encryptionSecret,
    );
    appendResCookie(
      buildOAuthCookieHeader(OAUTH_TX_COOKIE_NAME, sealedTx, OAUTH_COOKIE_TTL_SEC, Boolean(config.production)),
    );
    const authorizeUrl = buildAuthorizeUrl({
      provider,
      clientId,
      redirectUri,
      state,
      codeChallenge,
    });
    res.writeHead(302, {
      Location: authorizeUrl,
      'Cache-Control': 'no-store',
    });
    res.end();
    return true;
  }

  const oauthCallbackMatch = /^\/api\/auth\/oauth\/(github|google)\/callback$/.exec(path);
  if (oauthCallbackMatch && method === 'GET') {
    rateLimit(req, 'login');
    const provider = oauthCallbackMatch[1];
    // Always burn one-time transaction cookie immediately
    appendResCookie(
      buildOAuthCookieHeader(OAUTH_TX_COOKIE_NAME, '', 0, Boolean(config.production)),
    );

    const rawTx = parseNamedCookie(req, OAUTH_TX_COOKIE_NAME);
    const tx = openOAuthCookie(rawTx, config.encryptionSecret);
    const isBind = tx?.intent === 'bind';
    const failRedirect = (errCode) => {
      redirectTo(isBind ? '/me?tab=security' : '/login', { oauthError: errCode });
      return true;
    };

    if (url.searchParams.get('error')) {
      return failRedirect('oauth_denied');
    }

    const code = String(url.searchParams.get('code') || '').trim();
    const incomingState = String(url.searchParams.get('state') || '').trim();
    if (!tx || tx.provider !== provider || !code || !incomingState || typeof tx.state !== 'string') {
      return failRedirect('oauth_state_invalid');
    }
    const stA = Buffer.from(incomingState, 'utf8');
    const stB = Buffer.from(tx.state, 'utf8');
    if (stA.length !== stB.length || !timingSafeEqual(stA, stB)) {
      return failRedirect('oauth_state_invalid');
    }

    const oauthCfg = normalizeOAuthSettings(settings.oauth);
    const secretKey = provider === 'github' ? 'oauthGithubClientSecret' : 'oauthGoogleClientSecret';
    const clientId = oauthCfg[provider].clientId;
    const clientSecret = getSecretSetting(db, secretKey, config.encryptionSecret);
    if (!oauthCfg[provider].enabled || !clientId || !clientSecret) {
      return failRedirect('oauth_not_configured');
    }

    let profile;
    try {
      profile = await exchangeOAuthProfile({
        provider,
        code,
        codeVerifier: tx.codeVerifier,
        redirectUri: tx.redirectUri,
        clientId,
        clientSecret,
        fetchImpl: config.fetchImpl ?? null,
      });
    } catch (err) {
      return failRedirect(err instanceof ApiError ? err.code : 'oauth_exchange_failed');
    }

    const nowIso = new Date().toISOString();

    // Path A: Bind to currently authenticated member session
    if (isBind) {
      if (!tx.bindUserId || !tx.bindTokenHash) return failRedirect('unauthorized');
      const sessRow = db
        .prepare(
          `SELECT u.* FROM sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = ? AND s.user_id = ? AND s.scope = 'member' AND s.expires_at > ?`,
        )
        .get(tx.bindTokenHash, tx.bindUserId, Date.now());
      if (
        !sessRow ||
        sessRow.status !== 'active' ||
        Number(sessRow.token_version ?? 1) !==
          Number(
            db.prepare('SELECT token_version FROM sessions WHERE token_hash = ?').get(tx.bindTokenHash)
              ?.token_version ?? 1,
          )
      ) {
        return failRedirect('unauthorized');
      }

      const conflict = db
        .prepare('SELECT user_id FROM user_oauth_accounts WHERE provider = ? AND provider_user_id = ?')
        .get(provider, profile.providerUserId);
      if (conflict && conflict.user_id !== sessRow.id) {
        return failRedirect('oauth_already_linked');
      }

      db.prepare(
        `INSERT INTO user_oauth_accounts (
          id, user_id, provider, provider_user_id, provider_username, provider_email,
          provider_avatar_url, created_at, updated_at, last_used_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, provider) DO UPDATE SET
          provider_user_id = excluded.provider_user_id,
          provider_username = excluded.provider_username,
          provider_email = excluded.provider_email,
          provider_avatar_url = excluded.provider_avatar_url,
          updated_at = excluded.updated_at,
          last_used_at = excluded.last_used_at`,
      ).run(
        randomUUID(),
        sessRow.id,
        provider,
        profile.providerUserId,
        profile.providerUsername,
        profile.email,
        profile.avatarUrl,
        nowIso,
        nowIso,
        nowIso,
      );

      writeAuditLog(db, {
        user: sessRow,
        action: 'member.oauth_bind',
        targetType: 'oauth',
        targetId: provider,
        detail: { provider, providerUsername: profile.providerUsername },
        ip,
      });
      dispatchCircleNotification(db, notify, {
        recipientId: sessRow.id,
        actorId: sessRow.id,
        type: 'security_alert',
        title: `已绑定 ${provider === 'github' ? 'GitHub' : 'Google'} 登录账号`,
        excerpt: profile.providerUsername
          ? `已关联第三方账号 ${profile.providerUsername}，下次可直接一键登录。`
          : '已关联第三方登录方式，下次可直接一键登录。',
        linkUrl: '/me?tab=security',
        allowSelf: true,
        skipEmail: true,
      });

      redirectTo('/me?tab=security', { oauthBound: provider });
      return true;
    }

    // Path B: Existing linked OAuth identity
    const linked = db
      .prepare(
        `SELECT oa.id AS oa_id, u.*
         FROM user_oauth_accounts oa
         JOIN users u ON u.id = oa.user_id
         WHERE oa.provider = ? AND oa.provider_user_id = ?`,
      )
      .get(provider, profile.providerUserId);
    if (linked) {
      if (linked.status === 'pending_approval') return failRedirect('account_pending_approval');
      if (linked.status === 'pending_verification') return failRedirect('account_pending_verification');
      if (linked.status !== 'active') return failRedirect('account_disabled');

      db.prepare(
        `UPDATE user_oauth_accounts
         SET provider_username = ?, provider_email = ?, provider_avatar_url = ?, updated_at = ?, last_used_at = ?
         WHERE id = ?`,
      ).run(profile.providerUsername, profile.email, profile.avatarUrl, nowIso, nowIso, linked.oa_id);
      db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso, linked.id);

      const rawToken = randomBytes(32).toString('hex');
      auth.createSession(req, res, linked, rawToken, 'member');
      writeAuditLog(db, {
        user: linked,
        action: 'member.oauth_login',
        targetType: 'oauth',
        targetId: provider,
        detail: { provider, providerUsername: profile.providerUsername },
        ip,
      });
      redirectTo(sanitizeReturnTo(tx.returnTo, '/'), { oauthLogin: provider });
      return true;
    }

    // Path C: Existing account with matching email (takeover-safe bilateral verification + staff guard)
    if (profile.email) {
      const existingByEmail = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
        .get(profile.email);
      if (existingByEmail) {
        const canAutoLink =
          oauthCfg.autoLinkByVerifiedEmail &&
          profile.emailVerified &&
          existingByEmail.status === 'active' &&
          Boolean(existingByEmail.email_verified_at) &&
          !STAFF_ROLES.includes(existingByEmail.role);
        if (!canAutoLink) {
          return failRedirect('email_exists_bind_first');
        }
        db.prepare(
          `INSERT INTO user_oauth_accounts (
            id, user_id, provider, provider_user_id, provider_username, provider_email,
            provider_avatar_url, created_at, updated_at, last_used_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, provider) DO UPDATE SET
            provider_user_id = excluded.provider_user_id,
            provider_username = excluded.provider_username,
            provider_email = excluded.provider_email,
            provider_avatar_url = excluded.provider_avatar_url,
            updated_at = excluded.updated_at,
            last_used_at = excluded.last_used_at`,
        ).run(
          randomUUID(),
          existingByEmail.id,
          provider,
          profile.providerUserId,
          profile.providerUsername,
          profile.email,
          profile.avatarUrl,
          nowIso,
          nowIso,
          nowIso,
        );
        db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso, existingByEmail.id);
        const rawToken = randomBytes(32).toString('hex');
        auth.createSession(req, res, existingByEmail, rawToken, 'member');
        writeAuditLog(db, {
          user: existingByEmail,
          action: 'member.oauth_autolink',
          targetType: 'oauth',
          targetId: provider,
          detail: { provider, providerUsername: profile.providerUsername },
          ip,
        });
        dispatchCircleNotification(db, notify, {
          recipientId: existingByEmail.id,
          actorId: existingByEmail.id,
          type: 'security_alert',
          title: `已自动关联 ${provider === 'github' ? 'GitHub' : 'Google'} 登录`,
          excerpt: '已通过双边已验证邮箱安全关联第三方账号，如非本人操作请立即前往账号安全页解绑。',
          linkUrl: '/me?tab=security',
          allowSelf: true,
          skipEmail: true,
        });
        redirectTo(sanitizeReturnTo(tx.returnTo, '/'), { oauthLogin: provider });
        return true;
      }
    }

    // Path D: Brand-new user -> 1-step registration completion (/oauth/complete)
    if (circleCfg.enabled === false) return failRedirect('circles_disabled');
    if (!oauthCfg.allowAutoRegister) return failRedirect('oauth_register_disabled');
    const regFlags = getRegistrationPolicyFlags(circleCfg);
    if (regFlags.isClosed) return failRedirect('registration_closed');
    if (!profile.email || !profile.emailVerified) {
      return failRedirect('oauth_email_unverified');
    }

    const suggestedUsername = suggestOAuthUsername(
      db,
      profile.providerUsername,
      profile.email,
      RESERVED_USERNAMES,
    );
    const sealedPending = sealOAuthCookie(
      {
        provider,
        providerUserId: profile.providerUserId,
        providerUsername: profile.providerUsername,
        displayName: profile.displayName,
        email: profile.email,
        emailVerified: true,
        avatarUrl: profile.avatarUrl,
        suggestedUsername,
        inviteCode: tx.inviteCode || '',
        returnTo: sanitizeReturnTo(tx.returnTo, '/'),
      },
      config.encryptionSecret,
    );
    appendResCookie(
      buildOAuthCookieHeader(
        OAUTH_PENDING_COOKIE_NAME,
        sealedPending,
        OAUTH_COOKIE_TTL_SEC,
        Boolean(config.production),
      ),
    );
    redirectTo('/oauth/complete');
    return true;
  }

  if (method === 'GET' && path === `${BASE}/oauth/pending`) {
    rateLimit(req, 'profile');
    const rawPending = parseNamedCookie(req, OAUTH_PENDING_COOKIE_NAME);
    const pending = openOAuthCookie(rawPending, config.encryptionSecret);
    if (!pending || !isValidOAuthProvider(pending.provider) || !pending.providerUserId) {
      throw new ApiError(404, 'oauth_pending_expired');
    }
    const regFlags = getRegistrationPolicyFlags(circleCfg);
    const invitePreview = pending.inviteCode ? evaluateRegInvite(db, pending.inviteCode, circleCfg) : null;
    send(200, {
      pending: {
        provider: pending.provider,
        providerUsername: pending.providerUsername || '',
        displayName: pending.displayName || '',
        email: pending.email || '',
        avatarUrl: pending.avatarUrl || '',
        suggestedUsername: pending.suggestedUsername || '',
        inviteCode: pending.inviteCode || '',
        returnTo: sanitizeReturnTo(pending.returnTo, '/'),
      },
      registrationMode: regFlags.legacyMode,
      registrationModes: regFlags.modes,
      requiresInvite: regFlags.requiresInvite,
      allowsApproval: regFlags.allowsApproval,
      allowsAnyInvite: regFlags.allowsAnyInvite,
      syncAvatarDefault: normalizeOAuthSettings(settings.oauth).syncAvatarOnRegister,
      invitePreview: invitePreview?.valid
        ? {
            valid: true,
            code: pending.inviteCode,
            issuerScope: invitePreview.issuerScope,
            inviter: invitePreview.inviter,
          }
        : null,
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/oauth/complete`) {
    if (circleCfg.enabled === false) throw new ApiError(403, 'circles_disabled');
    const oauthCfg = normalizeOAuthSettings(settings.oauth);
    if (!oauthCfg.allowAutoRegister) throw new ApiError(403, 'oauth_register_disabled');
    const regFlags = getRegistrationPolicyFlags(circleCfg);
    if (regFlags.isClosed) throw new ApiError(403, 'registration_closed');

    rateLimit(req, 'register');
    const rawPending = parseNamedCookie(req, OAUTH_PENDING_COOKIE_NAME);
    const pending = openOAuthCookie(rawPending, config.encryptionSecret);
    if (!pending || !isValidOAuthProvider(pending.provider) || !pending.providerUserId || !pending.email) {
      throw new ApiError(400, 'oauth_pending_expired');
    }

    const input = await readJsonBody(req, 8192);
    fields(
      input,
      ['username', 'displayName', 'inviteCode', 'acceptLegal', 'legalVersion', 'useProviderAvatar'],
      ['username'],
    );
    if (input.acceptLegal !== true) {
      throw new ApiError(400, 'legal_consent_required');
    }

    const username = String(input.username || '').trim().toLowerCase();
    if (RESERVED_USERNAMES.has(username)) invalid('username_reserved');
    if (PURE_DIGITS_RE.test(username)) invalid('username_numeric_not_allowed');
    if (!USERNAME_RE.test(username)) invalid('invalid_username');
    const displayName =
      typeof input.displayName === 'string' && input.displayName.trim()
        ? text(input.displayName, 48)
        : pending.displayName || username;
    const addr = email(pending.email);
    if (!addr) invalid('oauth_email_unverified');

    if (db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(username)) {
      throw new ApiError(409, 'username_taken');
    }
    if (db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(addr)) {
      throw new ApiError(409, 'email_taken');
    }
    if (
      db
        .prepare('SELECT id FROM user_oauth_accounts WHERE provider = ? AND provider_user_id = ?')
        .get(pending.provider, pending.providerUserId)
    ) {
      throw new ApiError(409, 'oauth_already_linked');
    }

    let inviteRow = null;
    const rawInviteCode =
      typeof input.inviteCode === 'string' ? input.inviteCode.trim() : String(pending.inviteCode || '').trim();
    if (regFlags.requiresInvite && !rawInviteCode) {
      throw new ApiError(400, 'invite_required');
    }
    if (rawInviteCode) {
      const checkedInvite = evaluateRegInvite(db, rawInviteCode, circleCfg);
      if (!checkedInvite.valid) {
        if (checkedInvite.status === 'invite_admin_only') throw new ApiError(403, 'invite_admin_only');
        if (checkedInvite.status === 'inviter_unavailable') throw new ApiError(403, 'inviter_unavailable');
        if (checkedInvite.status === 'member_invites_disabled') {
          throw new ApiError(403, 'member_invites_disabled');
        }
        throw new ApiError(403, 'invalid_invite');
      }
      inviteRow = checkedInvite.inviteRow;
    }

    let initialStatus = 'active';
    if (!inviteRow && regFlags.allowsApproval) {
      initialStatus = 'pending_approval';
    }

    const useAvatar =
      input.useProviderAvatar !== undefined
        ? Boolean(input.useProviderAvatar)
        : Boolean(oauthCfg.syncAvatarOnRegister);
    const chosenAvatar = useAvatar && pending.avatarUrl ? String(pending.avatarUrl).slice(0, 500) : '';
    const id = randomUUID();
    const now = new Date().toISOString();
    const defaultQuota = Number.isInteger(circleCfg.defaultCircleQuota) ? circleCfg.defaultCircleQuota : 1;

    let allocatedUid = null;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (inviteRow) {
        if (inviteRow.issuer_scope === 'member') {
          const inviterCheck = db.prepare('SELECT status FROM users WHERE id = ?').get(inviteRow.created_by);
          if (!inviterCheck || inviterCheck.status !== 'active') {
            throw new ApiError(403, 'inviter_unavailable');
          }
        }
        const updated = db
          .prepare(
            `UPDATE auth_reg_invites
             SET uses_count = uses_count + 1
             WHERE id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) AND uses_count < max_uses`,
          )
          .run(inviteRow.id, now);
        if (!updated.changes) throw new ApiError(403, 'invalid_invite');
      }
      allocatedUid = allocateNextUid(db);
      db.prepare(
        `INSERT INTO users (
          id, uid, username, display_name, email, avatar_url, bio, password_hash,
          role, status, totp_secret_enc, totp_enabled, recovery_codes_json,
          email_verified_at, circle_quota, invite_quota, invited_by, invite_id,
          legal_accepted_version, legal_accepted_at, legal_accepted_ip,
          token_version, created_at, updated_at, last_login_at
        ) VALUES (?, ?, ?, ?, ?, ?, '', '', 'member', ?, '', 0, '[]', ?, ?, NULL, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      ).run(
        id,
        allocatedUid,
        username,
        displayName,
        addr,
        chosenAvatar,
        initialStatus,
        now,
        defaultQuota,
        inviteRow?.created_by || null,
        inviteRow?.id || null,
        LEGAL_POLICY_VERSION,
        now,
        ip || '',
        now,
        now,
        initialStatus === 'active' ? now : null,
      );

      db.prepare(
        `INSERT INTO user_oauth_accounts (
          id, user_id, provider, provider_user_id, provider_username, provider_email,
          provider_avatar_url, created_at, updated_at, last_used_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        randomUUID(),
        id,
        pending.provider,
        pending.providerUserId,
        pending.providerUsername || '',
        addr,
        pending.avatarUrl || '',
        now,
        now,
        now,
      );

      db.prepare(
        `INSERT OR IGNORE INTO user_notification_prefs
         (user_id, inapp_replies, inapp_mentions, inapp_governance, email_replies, email_mentions, email_governance, updated_at)
         VALUES (?, 1, 1, 1, 1, 0, 1, ?)`,
      ).run(id, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    appendResCookie(
      buildOAuthCookieHeader(OAUTH_PENDING_COOKIE_NAME, '', 0, Boolean(config.production)),
    );

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    writeAuditLog(db, {
      user: created,
      action: 'member.oauth_register',
      targetType: 'user',
      targetId: id,
      detail: {
        uid: allocatedUid,
        username,
        provider: pending.provider,
        status: initialStatus,
        inviteId: inviteRow?.id || null,
        legalVersion: LEGAL_POLICY_VERSION,
      },
      ip,
    });

    if (initialStatus === 'pending_approval') {
      send(202, { pending: 'approval', authenticated: false, uid: allocatedUid });
      return true;
    }

    awardActivationBonuses(db, notify, created);
    checkAndGrantAchievementMedals(db, notify, created.id, { silent: true });
    if (created.invited_by) {
      checkAndGrantAchievementMedals(db, notify, created.invited_by);
      dispatchCircleNotification(db, notify, {
        recipientId: created.invited_by,
        actorId: created.id,
        type: 'invite_redeemed',
        title: `你邀请的 ${created.display_name || created.username} 已成功加入社区`,
        excerpt: `受邀好友 @${created.username}（UID #${created.uid ?? '—'}）已使用你的邀请码完成注册。`,
        linkUrl: `/u/${encodeURIComponent(created.username)}`,
      });
    }
    const rawSession = randomBytes(32).toString('hex');
    auth.createSession(req, res, created, rawSession, 'member');
    send(201, {
      authenticated: true,
      uid: allocatedUid,
      returnTo: sanitizeReturnTo(pending.returnTo, '/'),
      user: formatMemberUser(created, db),
    });
    return true;
  }

  const user = auth.requireMember(req);

  // 10. GET /api/auth/profile
  if (method === 'GET' && path === `${BASE}/profile`) {
    const joinedCircles = db
      .prepare(
        `SELECT c.id, c.slug, c.name, c.tagline, c.avatar_url, c.visibility, c.member_count, c.thread_count,
                cm.role, cm.status, cm.joined_at
         FROM circle_members cm
         JOIN circles c ON c.id = cm.circle_id
         WHERE cm.user_id = ? AND cm.status IN ('active', 'muted') AND c.status = 'active'
         ORDER BY cm.joined_at DESC`,
      )
      .all(user.id)
      .map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        tagline: r.tagline,
        avatarUrl: r.avatar_url || '',
        visibility: r.visibility,
        memberCount: r.member_count,
        threadCount: r.thread_count,
        role: r.role,
        status: r.status,
        joinedAt: r.joined_at,
      }));
    send(200, {
      user: formatMemberUser(user, db),
      prefs: getOrCreateNotificationPrefs(db, user.id),
      joinedCircles,
    });
    return true;
  }

  // 11. PATCH /api/auth/profile
  if (method === 'PATCH' && path === `${BASE}/profile`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 16384);
    fields(input, ['displayName', 'bio', 'avatarUrl'], []);
    const displayName = 'displayName' in input ? text(input.displayName, 48) : user.display_name;
    const bio = 'bio' in input ? text(input.bio ?? '', 400, { allowEmpty: true }) : user.bio;
    const avatarUrl =
      'avatarUrl' in input ? safeUrl(input.avatarUrl ?? '', { allowRelative: true, max: 512 }) : user.avatar_url;
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET display_name = ?, bio = ?, avatar_url = ?, updated_at = ? WHERE id = ?').run(
      displayName,
      bio,
      avatarUrl,
      now,
      user.id,
    );
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    send(200, { user: formatMemberUser(fresh, db) });
    return true;
  }

  // 12. POST /api/auth/change-email
  if (method === 'POST' && path === `${BASE}/change-email`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 4096);
    fields(input, ['newEmail', 'currentPassword'], ['newEmail', 'currentPassword']);
    const nextEmail = email(input.newEmail);
    if (!nextEmail) invalid('invalid_email');
    if (!(await verifyPassword(String(input.currentPassword || ''), user.password_hash))) {
      throw new ApiError(401, 'invalid_password');
    }
    if (db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?').get(nextEmail, user.id)) {
      throw new ApiError(409, 'email_taken');
    }
    if (!smtpEnabled) {
      const now = new Date().toISOString();
      db.prepare('UPDATE users SET email = ?, email_verified_at = NULL, updated_at = ? WHERE id = ?').run(
        nextEmail,
        now,
        user.id,
      );
      send(200, { ok: true, updated: true, pendingVerification: false });
      return true;
    }
    const rawChangeToken = createEmailToken(db, {
      userId: user.id,
      purpose: 'change_email',
      targetEmail: nextEmail,
      ttlMs: 24 * 60 * 60 * 1000,
    });
    notify.sendAuthEmail?.({ to: nextEmail, purpose: 'change_email', username: user.username, token: rawChangeToken });
    send(200, { ok: true, pendingVerification: true });
    return true;
  }

  // 13. POST /api/auth/profile/avatar
  if (method === 'POST' && path === `${BASE}/profile/avatar`) {
    rateLimit(req, 'upload');
    const contentType = req.headers['content-type'] || '';
    if (!/^multipart\/form-data/i.test(contentType)) throw new ApiError(415, 'invalid_input');
    const maxBytes = Math.min(MAX_UPLOAD_BYTES, Number(circleCfg.maxUploadBytes) || 3 * 1024 * 1024);
    const raw = await readRawBody(req, maxBytes + 65536);
    const { files } = parseMultipart(raw, contentType);
    const file = files[0];
    if (!file || file.buffer.length > maxBytes) throw new ApiError(400, 'invalid_file');
    const saved = saveUploadedImage({
      uploadsDir: config.uploadsDir,
      buffer: file.buffer,
      originalFilename: file.filename || `${user.username}-avatar`,
      alt: `${user.display_name || user.username} avatar`,
      uploaderId: user.id,
      db,
    });
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?').run(saved.url, now, user.id);
    send(201, { url: saved.url, mediaId: saved.id, user: formatMemberUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id), db) });
    return true;
  }

  // 14. POST /api/auth/profile/password (supports first-time password setup for OAuth-created accounts)
  if (method === 'POST' && path === `${BASE}/profile/password`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 4096);
    const alreadyHasPassword = validPasswordHash(user.password_hash);
    fields(
      input,
      ['currentPassword', 'newPassword', 'revokeOthers'],
      alreadyHasPassword ? ['currentPassword', 'newPassword'] : ['newPassword'],
    );
    if (
      typeof input.newPassword !== 'string' ||
      input.newPassword.length < 8 ||
      input.newPassword.length > 256 ||
      (alreadyHasPassword && typeof input.currentPassword !== 'string')
    ) {
      invalid('weak_password');
    }
    if (alreadyHasPassword && !(await verifyPassword(input.currentPassword, user.password_hash))) {
      throw new ApiError(401, 'invalid_password');
    }
    const nextHash = await hashPassword(input.newPassword);
    const revokeOthers = input.revokeOthers !== false;
    const nextVersion = revokeOthers ? Number(user.token_version || 1) + 1 : Number(user.token_version || 1);
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET password_hash = ?, token_version = ?, updated_at = ? WHERE id = ?').run(
      nextHash,
      nextVersion,
      now,
      user.id,
    );
    if (revokeOthers) {
      const currentHash = auth.currentTokenHash(req, 'member');
      if (currentHash) {
        db.prepare('UPDATE sessions SET token_version = ? WHERE token_hash = ?').run(nextVersion, currentHash);
      }
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(user.id, currentHash || '');
    }
    writeAuditLog(db, {
      user,
      action: alreadyHasPassword ? 'member.password_changed' : 'member.password_set',
      targetType: 'user',
      targetId: user.id,
      ip,
    });
    dispatchCircleNotification(db, notify, {
      recipientId: user.id,
      actorId: user.id,
      type: 'security_alert',
      title: '你的账号登录密码已修改',
      excerpt: revokeOthers ? '已同步下线其他设备的登录会话。如非本人操作，请立即重置密码。' : '账号密码已更新。如非本人操作，请立即重置密码并下线其他设备。',
      linkUrl: '/me?tab=security',
      allowSelf: true,
      skipEmail: true,
    });
    send(200, { ok: true });
    return true;
  }

  // 15. Member 2FA setup / enable / disable
  if (method === 'POST' && path === `${BASE}/profile/2fa/setup`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const secret = generateTotpSecret();
    const enc = encryptSecret(secret, config.encryptionSecret);
    db.prepare('UPDATE users SET totp_secret_enc = ?, updated_at = ? WHERE id = ?').run(
      enc,
      new Date().toISOString(),
      user.id,
    );
    send(200, {
      secret,
      otpauthUrl: totpOtpAuthUrl({ secret, username: user.username, issuer: '山色 (Shanse)' }),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/profile/2fa/enable`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 4096);
    fields(input, ['code']);
    const secret = decryptSecret(user.totp_secret_enc, config.encryptionSecret);
    if (!secret) throw new ApiError(400, 'totp_not_initialized');
    if (!verifyTotpToken(secret, input.code)) throw new ApiError(400, 'invalid_totp');
    const recoveryCodes = generateRecoveryCodes(8);
    const hashes = recoveryCodes.map(hashRecoveryCode);
    db.prepare('UPDATE users SET totp_enabled = 1, recovery_codes_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(hashes),
      new Date().toISOString(),
      user.id,
    );
    dispatchCircleNotification(db, notify, {
      recipientId: user.id,
      actorId: user.id,
      type: 'security_alert',
      title: '已开启两步验证（2FA）',
      excerpt: '你的账号已启用动态口令两步验证，请妥善保存 8 组一次性恢复码。',
      linkUrl: '/me?tab=security',
      allowSelf: true,
      skipEmail: true,
    });
    send(200, { enabled: true, recoveryCodes });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/profile/2fa/disable`) {
    rateLimit(req, 'profile');
    const input = await readJsonBody(req, 4096);
    fields(input, ['password']);
    if (!(await verifyPassword(String(input.password || ''), user.password_hash))) {
      throw new ApiError(401, 'invalid_password');
    }
    db.prepare(
      "UPDATE users SET totp_enabled = 0, totp_secret_enc = '', recovery_codes_json = '[]', updated_at = ? WHERE id = ?",
    ).run(new Date().toISOString(), user.id);
    dispatchCircleNotification(db, notify, {
      recipientId: user.id,
      actorId: user.id,
      type: 'security_alert',
      title: '两步验证（2FA）已关闭',
      excerpt: '你的账号已关闭动态口令两步验证。如非本人操作，请立即修改密码并重新开启保护。',
      linkUrl: '/me?tab=security',
      allowSelf: true,
      skipEmail: true,
    });
    send(200, { enabled: false });
    return true;
  }

  // 16. Member Sessions (strictly scope = 'member')
  if (method === 'GET' && path === `${BASE}/profile/sessions`) {
    const currentHash = auth.currentTokenHash(req, 'member');
    const rows = db
      .prepare(
        `SELECT id, token_hash, ip, user_agent, created_at, last_seen_at, expires_at
         FROM sessions WHERE user_id = ? AND scope = 'member' AND expires_at > ?
         ORDER BY CASE WHEN token_hash = ? THEN 0 ELSE 1 END, last_seen_at DESC, created_at DESC`,
      )
      .all(user.id, Date.now(), currentHash || '');
    send(200, {
      sessions: rows.map((r) => ({
        id: r.id || r.token_hash.slice(0, 12),
        current: r.token_hash === currentHash,
        ip: r.ip,
        userAgent: r.user_agent,
        createdAt: r.created_at,
        lastSeenAt: r.last_seen_at,
        expiresAt: new Date(r.expires_at).toISOString(),
      })),
    });
    return true;
  }

  const sessMatch = /^\/api\/auth\/profile\/sessions\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && sessMatch) {
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const targetId = decodeURIComponent(sessMatch[1]);
    if (targetId === 'others') {
      const currentHash = auth.currentTokenHash(req, 'member');
      db.prepare("DELETE FROM sessions WHERE user_id = ? AND scope = 'member' AND token_hash != ?").run(
        user.id,
        currentHash || '',
      );
    } else {
      db.prepare(
        "DELETE FROM sessions WHERE user_id = ? AND scope = 'member' AND (id = ? OR substr(token_hash, 1, 12) = ?)",
      ).run(user.id, targetId, targetId);
    }
    send(200, { revoked: true });
    return true;
  }

  // 17. Member Self-Service Registration Invites (/api/auth/invites)
  if (method === 'GET' && path === `${BASE}/invites`) {
    const summary = computeMemberInviteSummary(db, user, circleCfg, smtpEnabled);
    const nowIso = new Date().toISOString();
    const listScopeFilter = user.role === 'admin' ? '' : " AND issuer_scope = 'member'";
    const rows = db
      .prepare(
        `SELECT *
         FROM auth_reg_invites
         WHERE created_by = ?${listScopeFilter}
         ORDER BY created_at DESC
         LIMIT 100`,
      )
      .all(user.id);

    const invites = rows.map((r) => {
      let code = '';
      if (r.code_enc) {
        try {
          code = decryptSecret(r.code_enc, config.encryptionSecret) || '';
        } catch {
          code = '';
        }
      }
      const isRevoked = Boolean(r.revoked_at);
      const isExpired = Boolean(!isRevoked && r.expires_at && r.expires_at <= nowIso);
      const isExhausted = Boolean(!isRevoked && !isExpired && Number(r.uses_count || 0) >= Number(r.max_uses || 1));
      const status = isRevoked ? 'revoked' : isExpired ? 'expired' : isExhausted ? 'exhausted' : 'active';
      return {
        id: r.id,
        code,
        codePrefix: r.code_prefix,
        invitePath: code ? `/i/${encodeURIComponent(code)}` : '',
        maxUses: Number(r.max_uses || 1),
        usesCount: Number(r.uses_count || 0),
        expiresAt: r.expires_at || null,
        revokedAt: r.revoked_at || null,
        status,
        note: r.note || '',
        createdAt: r.created_at,
      };
    });

    const inviteesRaw = db
      .prepare(
        `SELECT id, uid, username, display_name, email, avatar_url, avatar_frame, role, status, created_at
         FROM users
         WHERE invited_by = ?
         ORDER BY created_at DESC
         LIMIT 100`,
      )
      .all(user.id);

    const invitees = inviteesRaw.map((u) => {
      const uidMeta = classifyUidVanity(db, u.uid);
      return {
        id: u.id,
        uid: uidMeta.uid,
        isVanityUid: uidMeta.isVanityUid,
        uidLabel: uidMeta.uidLabel,
        username: u.username,
        displayName: u.display_name || u.username,
        avatarUrl: u.avatar_url || gravatarAvatarUrl(u.email) || '',
        avatarFrame: u.avatar_frame || '',
        role: u.role,
        status: u.status,
        createdAt: u.created_at,
      };
    });

    send(200, { summary, invites, invitees });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/invites`) {
    rateLimit(req, 'profile');
    if (circleCfg.enabled === false) throw new ApiError(403, 'circles_disabled');
    if (user.status !== 'active') throw new ApiError(403, 'account_disabled');

    const body = (req.headers['content-type'] || '').includes('application/json')
      ? await readJsonBody(req, 4096)
      : {};
    fields(body, ['maxUses', 'expireDays', 'note'], []);

    const maxUses = body.maxUses === undefined ? 1 : Number(body.maxUses);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100) invalid('invalid_max_uses');

    const siteDefaultExpireDays = Number.isInteger(circleCfg?.memberInviteExpireDays)
      ? circleCfg.memberInviteExpireDays
      : 7;
    const userExpireCap =
      user.invite_expire_days != null ? Number(user.invite_expire_days) : siteDefaultExpireDays;
    const expireDays = body.expireDays === undefined ? userExpireCap : Number(body.expireDays);
    if (!Number.isInteger(expireDays) || expireDays < 0 || expireDays > 365) invalid('invalid_expire_days');
    // Non-admin members cannot exceed their effective expiry cap (custom per-user override or site default) when bounded (> 0)
    const effectiveExpireDays =
      user.role !== 'admin' && userExpireCap > 0
        ? expireDays === 0
          ? userExpireCap
          : Math.min(expireDays, userExpireCap)
        : expireDays;

    const note = body.note !== undefined ? text(body.note, 120, { allowEmpty: true }) : '';
    const rawCode = `INV-${randomBytes(9).toString('base64url')}`;
    const codeEnc = encryptSecret(rawCode, config.encryptionSecret);
    const id = randomUUID();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt =
      effectiveExpireDays > 0 ? new Date(nowMs + effectiveExpireDays * 24 * 60 * 60 * 1000).toISOString() : null;

    db.exec('BEGIN IMMEDIATE');
    try {
      const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      if (!freshUser || freshUser.status !== 'active') throw new ApiError(403, 'account_disabled');
      const summary = computeMemberInviteSummary(db, freshUser, circleCfg, smtpEnabled);
      if (!summary.modeAllowsCreate) throw new ApiError(403, 'member_invites_disabled');
      if (summary.needsEmailVerify) throw new ApiError(403, 'email_not_verified');
      if (!summary.isUnlimited && maxUses > summary.maxUsesPerLink) {
        throw new ApiError(400, 'invite_max_uses_per_link_exceeded', { maxUsesPerLink: summary.maxUsesPerLink });
      }
      if (!summary.isUnlimited && summary.activeLinks >= summary.maxActiveLinks) {
        throw new ApiError(403, 'invite_active_limit');
      }
      if (!summary.isUnlimited && maxUses > summary.remainingQuota) {
        throw new ApiError(403, 'invite_quota_exceeded', { remainingQuota: summary.remainingQuota });
      }
      const issuerScope = freshUser.role === 'admin' ? 'admin' : 'member';
      db.prepare(
        `INSERT INTO auth_reg_invites (
          id, code_hash, code_prefix, code_enc, created_by, issuer_scope,
          max_uses, uses_count, expires_at, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      ).run(id, sha256Hex(rawCode), rawCode.slice(0, 10), codeEnc, user.id, issuerScope, maxUses, expiresAt, note, nowIso);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    writeAuditLog(db, {
      user,
      action: 'member_invite.create',
      targetType: 'auth_reg_invite',
      targetId: id,
      detail: { maxUses, expiresAt, note },
      ip,
    });

    const nextSummary = computeMemberInviteSummary(
      db,
      db.prepare('SELECT * FROM users WHERE id = ?').get(user.id),
      circleCfg,
      smtpEnabled,
    );
    send(201, {
      invite: {
        id,
        code: rawCode,
        codePrefix: rawCode.slice(0, 10),
        invitePath: `/i/${encodeURIComponent(rawCode)}`,
        maxUses,
        usesCount: 0,
        expiresAt,
        revokedAt: null,
        status: 'active',
        note,
        createdAt: nowIso,
      },
      summary: nextSummary,
    });
    return true;
  }

  const memberInviteDel = /^\/api\/auth\/invites\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && memberInviteDel) {
    if ((req.headers['content-type'] || '').includes('application/json')) {
      const input = await readJsonBody(req, 4096);
      fields(input, []);
    }
    const invId = decodeURIComponent(memberInviteDel[1]);
    const nowIso = new Date().toISOString();
    const delScopeFilter = user.role === 'admin' ? '' : " AND issuer_scope = 'member'";
    const resDel = db
      .prepare(
        `UPDATE auth_reg_invites SET revoked_at = ? WHERE id = ? AND created_by = ?${delScopeFilter} AND revoked_at IS NULL`,
      )
      .run(nowIso, invId, user.id);
    if (!resDel.changes) throw new ApiError(404, 'invite_not_found');

    writeAuditLog(db, {
      user,
      action: 'member_invite.revoke',
      targetType: 'auth_reg_invite',
      targetId: invId,
      detail: {},
      ip,
    });
    const nextSummary = computeMemberInviteSummary(
      db,
      db.prepare('SELECT * FROM users WHERE id = ?').get(user.id),
      circleCfg,
      smtpEnabled,
    );
    send(200, { ok: true, summary: nextSummary });
    return true;
  }

  // POST /api/auth/legal/accept — Record member acknowledgement of the latest legal policy version
  if (method === 'POST' && path === `${BASE}/legal/accept`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['acceptLegal', 'legalVersion'], ['acceptLegal']);
    if (input.acceptLegal !== true) {
      throw new ApiError(400, 'legal_consent_required');
    }
    const nowIso = new Date().toISOString();
    db.prepare(
      'UPDATE users SET legal_accepted_version = ?, legal_accepted_at = ?, legal_accepted_ip = ?, updated_at = ? WHERE id = ?',
    ).run(LEGAL_POLICY_VERSION, nowIso, ip || '', nowIso, user.id);

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    writeAuditLog(db, {
      user: updatedUser,
      action: 'member.legal_accept',
      targetType: 'user',
      targetId: user.id,
      detail: {
        legalVersion: LEGAL_POLICY_VERSION,
        previousVersion: user.legal_accepted_version || null,
      },
      ip,
    });
    send(200, {
      ok: true,
      legalVersion: LEGAL_POLICY_VERSION,
      legalAcceptedAt: nowIso,
      user: formatMemberUser(updatedUser, db),
    });
    return true;
  }

  // ── Authenticated Passkeys Management (/api/auth/passkeys) ──
  if (method === 'GET' && path === `${BASE}/passkeys`) {
    const rows = db
      .prepare(
        `SELECT id, credential_id, algorithm, transports_json, label, created_at, last_used_at
         FROM user_passkeys
         WHERE user_id = ?
         ORDER BY created_at DESC`,
      )
      .all(user.id);
    send(200, {
      passkeys: rows.map((r) => ({
        id: r.id,
        credentialIdPreview: String(r.credential_id || '').slice(0, 14),
        algorithm: Number(r.algorithm || -7),
        label: r.label || 'Passkey',
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at || null,
      })),
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/passkeys/register/options`) {
    const existingCount = Number(
      db.prepare('SELECT COUNT(*) AS c FROM user_passkeys WHERE user_id = ?').get(user.id)?.c || 0,
    );
    if (existingCount >= 10) throw new ApiError(400, 'passkey_limit_reached');

    const input = await readJsonBody(req, 4096).catch(() => ({}));
    const rawAttachment = typeof input?.authenticatorAttachment === 'string' ? input.authenticatorAttachment.trim() : '';
    const authenticatorAttachment =
      rawAttachment === 'platform' || rawAttachment === 'cross-platform' ? rawAttachment : null;

    const rpId = assertValidWebAuthnRpId(resolveRpIdFromRequest(req, config.siteUrl));
    const challenge = generateChallenge();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();
    const settings = getSiteSettings(db);

    db.prepare('DELETE FROM auth_webauthn_challenges WHERE expires_at <= ?').run(now.toISOString());
    db.prepare(
      `INSERT INTO auth_webauthn_challenges (id, challenge, kind, user_id, rp_id, expires_at, created_at)
       VALUES (?, ?, 'register', ?, ?, ?, ?)`,
    ).run(randomUUID(), challenge, user.id, rpId, expiresAt, now.toISOString());

    const existingCreds = db
      .prepare('SELECT credential_id FROM user_passkeys WHERE user_id = ?')
      .all(user.id)
      .map((r) => ({ id: r.credential_id, type: 'public-key' }));

    send(200, {
      options: {
        challenge,
        rp: { name: settings.siteTitle || '山色 · Shanse', id: rpId },
        user: {
          id: Buffer.from(user.id, 'utf8').toString('base64url'),
          name: user.username,
          displayName: user.display_name || user.username,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -8 },
          { type: 'public-key', alg: -257 },
        ],
        timeout: 60000,
        attestation: 'none',
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
          ...(authenticatorAttachment ? { authenticatorAttachment } : {}),
        },
        excludeCredentials: existingCreds,
      },
    });
    return true;
  }

  if (method === 'POST' && path === `${BASE}/passkeys/register/verify`) {
    const input = await readJsonBody(req, 32768);
    fields(
      input,
      ['clientDataJSON', 'attestationObject', 'transports', 'label', 'detectedLabel'],
      ['clientDataJSON', 'attestationObject'],
    );
    let clientChallenge = '';
    try {
      const parsed = JSON.parse(Buffer.from(String(input.clientDataJSON || ''), 'base64url').toString('utf8'));
      clientChallenge = String(parsed?.challenge || '');
    } catch {
      throw new ApiError(400, 'passkey_invalid_client_data');
    }

    const nowIso = new Date().toISOString();
    const chRow = db
      .prepare(
        "SELECT * FROM auth_webauthn_challenges WHERE challenge = ? AND kind = 'register' AND user_id = ? AND expires_at > ?",
      )
      .get(clientChallenge, user.id, nowIso);
    if (!chRow) throw new ApiError(400, 'passkey_challenge_expired');
    const burned = db.prepare('DELETE FROM auth_webauthn_challenges WHERE id = ?').run(chRow.id);
    if (Number(burned.changes || 0) !== 1) throw new ApiError(400, 'passkey_challenge_expired');

    const verified = verifyPasskeyRegistration({
      clientDataJSON: input.clientDataJSON,
      attestationObject: input.attestationObject,
      expectedChallenge: chRow.challenge,
      expectedRpId: chRow.rp_id,
      expectedOrigins: resolveAllowedWebAuthnOrigins(req, config.siteUrl),
    });

    const dup = db
      .prepare('SELECT id FROM user_passkeys WHERE credential_id = ?')
      .get(verified.credentialId);
    if (dup) throw new ApiError(409, 'passkey_already_registered');

    const transports = Array.isArray(input.transports)
      ? input.transports.filter((t) => typeof t === 'string').slice(0, 6)
      : [];
    const customLabel =
      input.label !== undefined && String(input.label).trim() ? text(input.label, 60) : '';
    const detectedLabel =
      input.detectedLabel !== undefined && String(input.detectedLabel).trim()
        ? text(input.detectedLabel, 60)
        : '';
    const transportFallback = transports.includes('usb')
      ? 'USB Security Key'
      : transports.includes('nfc')
        ? 'NFC Security Key'
        : transports.includes('hybrid')
          ? 'Cross-Device Passkey'
          : transports.includes('internal')
            ? 'Built-in Passkey'
            : `Passkey · ${nowIso.slice(0, 10)}`;
    const label = customLabel || verified.providerName || detectedLabel || transportFallback;

    const id = randomUUID();
    db.prepare(
      `INSERT INTO user_passkeys (
        id, user_id, credential_id, public_key_spki, algorithm, counter,
        transports_json, label, created_at, last_used_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    ).run(
      id,
      user.id,
      verified.credentialId,
      verified.publicKeySpki,
      verified.algorithm,
      verified.counter,
      JSON.stringify(transports),
      label,
      nowIso,
    );

    writeAuditLog(db, {
      user,
      action: 'member.passkey_register',
      targetType: 'passkey',
      targetId: id,
      detail: { label, algorithm: verified.algorithm },
      ip,
    });
    dispatchCircleNotification(db, notify, {
      recipientId: user.id,
      actorId: user.id,
      type: 'security_alert',
      title: '已新增通行密钥（Passkey）',
      excerpt: label ? `已绑定新通行密钥「${label}」，下次可使用生物识别免密登录。` : '已绑定新的免密登录通行密钥。',
      linkUrl: '/me?tab=security',
      allowSelf: true,
      skipEmail: true,
    });

    send(201, {
      ok: true,
      passkey: {
        id,
        credentialIdPreview: verified.credentialId.slice(0, 14),
        algorithm: verified.algorithm,
        label,
        createdAt: nowIso,
        lastUsedAt: null,
      },
    });
    return true;
  }

  const delPkMatch = /^\/api\/auth\/passkeys\/([^/]+)$/.exec(path);
  if (delPkMatch && method === 'DELETE') {
    const id = decodeURIComponent(delPkMatch[1]).trim();
    if (!id || id.length > 64) invalid();
    const res = db
      .prepare('DELETE FROM user_passkeys WHERE id = ? AND user_id = ?')
      .run(id, user.id);
    if (Number(res.changes || 0) > 0) {
      writeAuditLog(db, {
        user,
        action: 'member.passkey_delete',
        targetType: 'passkey',
        targetId: id,
        ip,
      });
      dispatchCircleNotification(db, notify, {
        recipientId: user.id,
        actorId: user.id,
        type: 'security_alert',
        title: '已移除一个通行密钥（Passkey）',
        excerpt: '如非本人操作，请立即前往账号安全页核查活跃设备与登录方式。',
        linkUrl: '/me?tab=security',
        allowSelf: true,
        skipEmail: true,
      });
    }
    send(200, { ok: true });
    return true;
  }

  // ── 19. Authenticated OAuth Account Linking List & Unbind ──────────────────
  if (method === 'GET' && path === `${BASE}/oauth/accounts`) {
    const accounts = db
      .prepare(
        `SELECT provider, provider_username, provider_email, provider_avatar_url, created_at, last_used_at
         FROM user_oauth_accounts
         WHERE user_id = ?
         ORDER BY created_at ASC`,
      )
      .all(user.id)
      .map((oa) => ({
        provider: oa.provider,
        providerUsername: oa.provider_username || '',
        providerEmail: oa.provider_email || '',
        providerAvatarUrl: oa.provider_avatar_url || '',
        createdAt: oa.created_at,
        lastUsedAt: oa.last_used_at || null,
      }));
    send(200, {
      hasPassword: validPasswordHash(user.password_hash),
      accounts,
    });
    return true;
  }

  const delOAuthMatch = /^\/api\/auth\/oauth\/accounts\/(github|google)$/.exec(path);
  if (delOAuthMatch && method === 'DELETE') {
    const provider = delOAuthMatch[1];
    const target = db
      .prepare('SELECT id, provider_username FROM user_oauth_accounts WHERE user_id = ? AND provider = ?')
      .get(user.id, provider);
    if (!target) {
      send(200, { ok: true });
      return true;
    }

    const hasPw = validPasswordHash(user.password_hash);
    const otherOAuthCount = Number(
      db
        .prepare('SELECT COUNT(*) AS c FROM user_oauth_accounts WHERE user_id = ? AND provider != ?')
        .get(user.id, provider)?.c || 0,
    );
    const passkeyCount = Number(
      db.prepare('SELECT COUNT(*) AS c FROM user_passkeys WHERE user_id = ?').get(user.id)?.c || 0,
    );
    if (!hasPw && otherOAuthCount === 0 && passkeyCount === 0) {
      throw new ApiError(400, 'cannot_unbind_last_auth_method');
    }

    db.prepare('DELETE FROM user_oauth_accounts WHERE id = ? AND user_id = ?').run(target.id, user.id);
    writeAuditLog(db, {
      user,
      action: 'member.oauth_unbind',
      targetType: 'oauth',
      targetId: provider,
      detail: { provider, providerUsername: target.provider_username || '' },
      ip,
    });
    dispatchCircleNotification(db, notify, {
      recipientId: user.id,
      actorId: user.id,
      type: 'security_alert',
      title: `已解绑 ${provider === 'github' ? 'GitHub' : 'Google'} 登录账号`,
      excerpt: '如非本人操作，请立即核查账号安全设置与登录密码。',
      linkUrl: '/me?tab=security',
      allowSelf: true,
      skipEmail: true,
    });
    send(200, { ok: true });
    return true;
  }

  return false;
}
