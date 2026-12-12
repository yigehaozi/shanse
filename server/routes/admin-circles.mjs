import { randomBytes, randomUUID } from 'node:crypto';
import { decryptSecret, encryptSecret, sha256Hex } from '../auth.mjs';
import { dispatchCircleNotification, resolveCircleModNotifications } from '../circles-notify.mjs';
import {
  ApiError,
  escapeLike,
  fields,
  invalid,
  isoDateOptional,
  pageParams,
  rawText,
  readJsonBody,
  safeUrl,
  strictSlug,
  text,
  writeAuditLog,
} from '../http-utils.mjs';
import { RESERVED_CIRCLE_SLUGS, recomputeCircleCounts, writeCircleModLog } from './circles.mjs';
import { isValidPostPolicy, parseTagsJson, resolveEffectivePostPolicy } from '../forum-helpers.mjs';
import { awardActivationBonuses, clawbackByRef, getEconomySettings, refundThreadBounty } from '../economy.mjs';
import { resolveUserLevelState } from '../economy-config.mjs';
import { checkAndGrantAchievementMedals, getEquippedMedalsMap } from '../economy-market.mjs';
import { getSiteSettings } from '../settings.mjs';
import { classifyUidVanity, invalidateUidCache, parsePositiveUid } from '../uid.mjs';

const VISIBILITIES = new Set(['public', 'restricted', 'private']);
const JOIN_MODES = new Set(['open', 'approval', 'invite_only']);
const CIRCLE_STATUSES = new Set(['active', 'pending_approval', 'archived']);

export async function handleAdminCircleRoutes(ctx) {
  const { req, url, path, method, db, config, send, auth, notify, ip } = ctx;

  // ── 0. Admin Forum Sections CRUD & Board Reorder & Cross-Board Threads ──
  if (path === '/api/admin/forum/sections' && method === 'GET') {
    auth.requirePermission(req, 'circles:read');
    const rows = db
      .prepare(
        `SELECT s.*,
           (SELECT COUNT(*) FROM circles c WHERE c.section_id = s.id) AS board_count,
           (SELECT COUNT(*) FROM circle_threads t JOIN circles c ON c.id = t.circle_id WHERE c.section_id = s.id AND t.status = 'published') AS thread_count
         FROM forum_sections s
         ORDER BY s.sort_order ASC, s.created_at ASC`,
      )
      .all();
    send(200, {
      sections: rows.map((s) => ({
        id: s.id,
        slug: s.slug,
        name: s.name,
        description: s.description || '',
        iconKey: s.icon_key || 'folder',
        accentColor: s.accent_color || '',
        sortOrder: Number(s.sort_order || 0),
        isCollapsedDefault: Boolean(s.is_collapsed_default),
        boardCount: Number(s.board_count || 0),
        threadCount: Number(s.thread_count || 0),
        createdAt: s.created_at,
        updatedAt: s.updated_at,
      })),
    });
    return true;
  }

  if (path === '/api/admin/forum/sections' && method === 'POST') {
    const actor = auth.requirePermission(req, 'circles:manage');
    const body = await readJsonBody(req, 8192);
    fields(body, ['slug', 'name', 'description', 'iconKey', 'accentColor', 'sortOrder', 'isCollapsedDefault'], ['slug', 'name']);
    const slug = strictSlug(body.slug);
    if (slug.length < 2 || slug.length > 48) throw new ApiError(400, 'invalid_slug');
    if (db.prepare('SELECT id FROM forum_sections WHERE slug = ?').get(slug)) {
      throw new ApiError(409, 'slug_taken');
    }
    const name = text(body.name, 48, { min: 1 });
    const description = body.description !== undefined ? text(body.description, 200, { allowEmpty: true }) : '';
    const iconKey = body.iconKey !== undefined ? text(body.iconKey, 24, { allowEmpty: true }) || 'folder' : 'folder';
    const accentColor = body.accentColor !== undefined ? text(body.accentColor, 24, { allowEmpty: true }) : '';
    const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Math.round(Number(body.sortOrder)) : 50;
    const isCollapsedDefault = body.isCollapsedDefault ? 1 : 0;
    const id = `sec_${randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO forum_sections (
        id, slug, name, description, icon_key, accent_color, sort_order, is_collapsed_default, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, slug, name, description, iconKey, accentColor, sortOrder, isCollapsedDefault, nowIso, nowIso);
    writeAuditLog(db, {
      user: actor,
      action: 'forum.section_create',
      targetType: 'forum_section',
      targetId: id,
      detail: { slug, name, sortOrder },
      ip,
    });
    send(201, {
      section: {
        id,
        slug,
        name,
        description,
        iconKey,
        accentColor,
        sortOrder,
        isCollapsedDefault: Boolean(isCollapsedDefault),
        boardCount: 0,
        threadCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    });
    return true;
  }

  const adminSecMatch = /^\/api\/admin\/forum\/sections\/([^/]+)$/.exec(path);
  if (adminSecMatch) {
    const secId = decodeURIComponent(adminSecMatch[1]);
    const existing = db.prepare('SELECT * FROM forum_sections WHERE id = ? OR slug = ?').get(secId, secId.toLowerCase());

    if (method === 'PATCH') {
      const actor = auth.requirePermission(req, 'circles:manage');
      if (!existing) throw new ApiError(404, 'section_not_found');
      const body = await readJsonBody(req, 8192);
      fields(body, ['slug', 'name', 'description', 'iconKey', 'accentColor', 'sortOrder', 'isCollapsedDefault'], []);
      let slug = existing.slug;
      if (body.slug !== undefined) {
        slug = strictSlug(body.slug);
        if (slug.length < 2 || slug.length > 48) throw new ApiError(400, 'invalid_slug');
        const conflict = db.prepare('SELECT id FROM forum_sections WHERE slug = ? AND id != ?').get(slug, existing.id);
        if (conflict) throw new ApiError(409, 'slug_taken');
      }
      const name = body.name !== undefined ? text(body.name, 48, { min: 1 }) : existing.name;
      const description =
        body.description !== undefined ? text(body.description, 200, { allowEmpty: true }) : existing.description || '';
      const iconKey =
        body.iconKey !== undefined ? text(body.iconKey, 24, { allowEmpty: true }) || 'folder' : existing.icon_key || 'folder';
      const accentColor =
        body.accentColor !== undefined ? text(body.accentColor, 24, { allowEmpty: true }) : existing.accent_color || '';
      const sortOrder =
        body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
          ? Math.round(Number(body.sortOrder))
          : Number(existing.sort_order || 0);
      const isCollapsedDefault =
        body.isCollapsedDefault !== undefined ? (body.isCollapsedDefault ? 1 : 0) : existing.is_collapsed_default;
      const nowIso = new Date().toISOString();

      db.prepare(
        `UPDATE forum_sections
         SET slug = ?, name = ?, description = ?, icon_key = ?, accent_color = ?,
             sort_order = ?, is_collapsed_default = ?, updated_at = ?
         WHERE id = ?`,
      ).run(slug, name, description, iconKey, accentColor, sortOrder, isCollapsedDefault, nowIso, existing.id);
      writeAuditLog(db, {
        user: actor,
        action: 'forum.section_update',
        targetType: 'forum_section',
        targetId: existing.id,
        detail: { slug, name, sortOrder },
        ip,
      });
      send(200, {
        section: {
          id: existing.id,
          slug,
          name,
          description,
          iconKey,
          accentColor,
          sortOrder,
          isCollapsedDefault: Boolean(isCollapsedDefault),
          updatedAt: nowIso,
        },
      });
      return true;
    }

    if (method === 'DELETE') {
      const actor = auth.requirePermission(req, 'circles:manage');
      if (!existing) throw new ApiError(404, 'section_not_found');
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('UPDATE circles SET section_id = NULL WHERE section_id = ?').run(existing.id);
        db.prepare('DELETE FROM forum_sections WHERE id = ?').run(existing.id);
        writeAuditLog(db, {
          user: actor,
          action: 'forum.section_delete',
          targetType: 'forum_section',
          targetId: existing.id,
          detail: { slug: existing.slug, name: existing.name },
          ip,
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      send(200, { ok: true, id: existing.id });
      return true;
    }
  }

  if (path === '/api/admin/forum/boards/reorder' && method === 'POST') {
    const actor = auth.requirePermission(req, 'circles:manage');
    const body = await readJsonBody(req, 32768);
    fields(body, ['items'], ['items']);
    if (!Array.isArray(body.items) || body.items.length > 200) invalid();
    const nowIso = new Date().toISOString();
    const upd = db.prepare('UPDATE circles SET section_id = ?, sort_order = ?, updated_at = ? WHERE id = ?');
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const item of body.items) {
        if (!item || typeof item.id !== 'string') continue;
        const secId = item.sectionId ? String(item.sectionId).trim().slice(0, 64) : null;
        const sortOrder = Number.isFinite(Number(item.sortOrder)) ? Math.round(Number(item.sortOrder)) : 0;
        upd.run(secId, sortOrder, nowIso, item.id);
      }
      writeAuditLog(db, {
        user: actor,
        action: 'forum.boards_reorder',
        targetType: 'circle',
        targetId: 'batch',
        detail: { count: body.items.length },
        ip,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    send(200, { ok: true });
    return true;
  }

  if (path === '/api/admin/forum/threads' && method === 'GET') {
    auth.requirePermission(req, 'circles:read');
    const circleId = String(url.searchParams.get('circleId') || '').trim();
    const status = String(url.searchParams.get('status') || '').trim();
    const filter = String(url.searchParams.get('filter') || '').trim().toLowerCase();
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
    const { offset, limit } = pageParams(url, 30, 100);

    const where = ["t.status != 'deleted'"];
    const params = [];
    if (circleId) {
      where.push('t.circle_id = ?');
      params.push(circleId);
    }
    if (status && ['published', 'pending_review', 'hidden'].includes(status)) {
      where.push('t.status = ?');
      params.push(status);
    }
    if (filter === 'global_pinned') where.push('t.global_pinned = 1');
    else if (filter === 'essence') where.push('(t.is_essence = 1 OR t.featured = 1)');
    else if (filter === 'pinned') where.push('t.pinned = 1');
    else if (filter === 'locked') where.push('t.locked = 1');
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(t.title LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }
    const whereSql = where.join(' AND ');
    const total = Number(
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM circle_threads t JOIN circles c ON c.id = t.circle_id JOIN users u ON u.id = t.author_id WHERE ${whereSql}`,
        )
        .get(...params)?.c || 0,
    );
    const rows = db
      .prepare(
        `SELECT t.*, c.slug AS circle_slug, c.name AS circle_name, c.accent_color AS circle_accent_color,
                u.username AS author_username, u.display_name AS author_display_name
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         JOIN users u ON u.id = t.author_id
         WHERE ${whereSql}
         ORDER BY t.global_pinned DESC, t.pinned DESC, COALESCE(t.last_reply_at, t.created_at) DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);
    send(200, {
      threads: rows.map((r) => ({
        id: r.id,
        circleId: r.circle_id,
        circleSlug: r.circle_slug,
        circleName: r.circle_name,
        circleAccentColor: r.circle_accent_color || '',
        kind: r.kind,
        title: r.title,
        tags: parseTagsJson(r.tags_json),
        status: r.status,
        pinned: Boolean(r.pinned),
        globalPinned: Boolean(r.global_pinned),
        isEssence: Boolean(r.is_essence || r.featured),
        locked: Boolean(r.locked),
        replyCount: Number(r.reply_count || 0),
        viewCount: Number(r.view_count || 0),
        author: {
          id: r.author_id,
          username: r.author_username,
          displayName: r.author_display_name || r.author_username,
        },
        lastReplyAt: r.last_reply_at,
        createdAt: r.created_at,
      })),
      total,
      offset,
      limit,
    });
    return true;
  }

  // ── 1. Global Circle Reports (match BEFORE /api/admin/circles/:id!) ──
  if (path === '/api/admin/circles/reports' && method === 'GET') {
    auth.requirePermission(req, 'circles:moderate');
    const status = String(url.searchParams.get('status') || 'open').trim();
    const circleId = String(url.searchParams.get('circleId') || '').trim();
    const { offset, limit } = pageParams(url, 30, 100);

    const where = [];
    const params = [];
    if (status && status !== 'all' && ['open', 'resolved', 'dismissed'].includes(status)) {
      where.push('r.status = ?');
      params.push(status);
    }
    if (circleId) {
      where.push('r.circle_id = ?');
      params.push(circleId);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS c FROM circle_reports r ${whereSql}`).get(...params).c;
    const rows = db
      .prepare(
        `SELECT r.*,
           c.slug AS circle_slug, c.name AS circle_name,
           ru.username AS reporter_username, ru.display_name AS reporter_display_name,
           hu.username AS handler_username, hu.display_name AS handler_display_name
         FROM circle_reports r
         JOIN circles c ON c.id = r.circle_id
         JOIN users ru ON ru.id = r.reporter_id
         LEFT JOIN users hu ON hu.id = r.handled_by
         ${whereSql}
         ORDER BY r.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    send(200, {
      reports: rows.map((r) => ({
        id: r.id,
        circleId: r.circle_id,
        circleSlug: r.circle_slug,
        circleName: r.circle_name,
        targetType: r.target_type,
        targetId: r.target_id,
        reason: r.reason,
        detail: r.detail,
        status: r.status,
        resolutionNote: r.resolution_note,
        reporter: {
          id: r.reporter_id,
          username: r.reporter_username,
          displayName: r.reporter_display_name || r.reporter_username,
        },
        handler: r.handler_username
          ? { username: r.handler_username, displayName: r.handler_display_name || r.handler_username }
          : null,
        createdAt: r.created_at,
        handledAt: r.handled_at,
      })),
      total,
      offset,
      limit,
    });
    return true;
  }

  const adminReportPatch = /^\/api\/admin\/circles\/reports\/([^/]+)$/.exec(path);
  if (adminReportPatch && method === 'PATCH') {
    const actor = auth.requirePermission(req, 'circles:moderate');
    const reportId = decodeURIComponent(adminReportPatch[1]);
    const report = db
      .prepare(
        `SELECT r.*, c.slug AS circle_slug, c.name AS circle_name
         FROM circle_reports r
         JOIN circles c ON c.id = r.circle_id
         WHERE r.id = ?`,
      )
      .get(reportId);
    if (!report) throw new ApiError(404, 'report_not_found');

    const body = await readJsonBody(req, 4096);
    fields(body, ['status', 'resolutionNote', 'contentAction'], ['status']);
    if (!['resolved', 'dismissed'].includes(body.status)) invalid();
    const resolutionNote =
      body.resolutionNote !== undefined ? text(body.resolutionNote, 400, { allowEmpty: true }) : '';
    const contentAction = body.contentAction || 'none';
    if (!['none', 'hide', 'delete'].includes(contentAction)) invalid();

    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        'UPDATE circle_reports SET status = ?, handled_by = ?, resolution_note = ?, handled_at = ? WHERE id = ?',
      ).run(body.status, actor.id, resolutionNote, nowIso, report.id);

      if (contentAction !== 'none') {
        const nextContentStatus = contentAction === 'delete' ? 'deleted' : 'hidden';
        if (report.target_type === 'thread') {
          db.prepare('UPDATE circle_threads SET status = ?, updated_at = ? WHERE id = ?').run(
            nextContentStatus,
            nowIso,
            report.target_id,
          );
          recomputeCircleCounts(db, report.circle_id);
        } else if (report.target_type === 'reply') {
          db.prepare('UPDATE circle_replies SET status = ?, updated_at = ? WHERE id = ?').run(
            nextContentStatus,
            nowIso,
            report.target_id,
          );
          const rep = db.prepare('SELECT thread_id FROM circle_replies WHERE id = ?').get(report.target_id);
          if (rep) {
            const cnt = db
              .prepare("SELECT COUNT(*) AS c FROM circle_replies WHERE thread_id = ? AND status = 'published'")
              .get(rep.thread_id).c;
            db.prepare('UPDATE circle_threads SET reply_count = ? WHERE id = ?').run(cnt, rep.thread_id);
          }
        }
      }

      writeCircleModLog(db, {
        circleId: report.circle_id,
        actorId: actor.id,
        action: `admin_report_${body.status}`,
        targetType: report.target_type,
        targetId: report.target_id,
        reason: resolutionNote,
        meta: { reportId: report.id, contentAction },
      });
      writeAuditLog(db, {
        user: actor,
        action: `circle.report_${body.status}`,
        targetType: 'circle_report',
        targetId: report.id,
        detail: { circleSlug: report.circle_slug, contentAction, resolutionNote },
        ip,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    resolveCircleModNotifications(db, report.circle_id, 'reports', actor.id);

    if (contentAction !== 'none') {
      const actionLabel = contentAction === 'delete' ? '删除' : '隐藏';
      if (report.target_type === 'thread') {
        const targetThread = db.prepare('SELECT id, author_id, title FROM circle_threads WHERE id = ?').get(report.target_id);
        clawbackByRef(db, notify, {
          refType: 'thread',
          refId: report.target_id,
          reason: '举报核实并隐藏/删除主题，关联山石奖励已自动回撤',
          notifyUser: true,
          actorId: actor.id,
        });
        refundThreadBounty(db, notify, {
          threadId: report.target_id,
          reason: '问答主题已被处理下架，未结算悬赏已退回',
        });
        if (targetThread?.author_id) {
          dispatchCircleNotification(db, notify, {
            recipientId: targetThread.author_id,
            actorId: actor.id,
            type: 'thread_moderated',
            circleId: report.circle_id,
            threadId: targetThread.id,
            title: `你的主题「${targetThread.title}」因举报核实已被${actionLabel}`,
            excerpt: resolutionNote || `站务已对板块「${report.circle_name}」内的该主题执行${actionLabel}处理。`,
            linkUrl: `/f/${encodeURIComponent(report.circle_slug)}`,
            skipCircleVisibilityCheck: true,
          });
        }
      } else if (report.target_type === 'reply') {
        const targetReply = db
          .prepare(
            `SELECT r.id, r.author_id, r.thread_id, r.body_md, t.title AS thread_title
             FROM circle_replies r
             LEFT JOIN circle_threads t ON t.id = r.thread_id
             WHERE r.id = ?`,
          )
          .get(report.target_id);
        clawbackByRef(db, notify, {
          refType: 'reply',
          refId: report.target_id,
          reason: '举报核实并隐藏/删除回复，关联山石奖励已自动回撤',
          notifyUser: true,
          actorId: actor.id,
        });
        if (targetReply?.author_id) {
          dispatchCircleNotification(db, notify, {
            recipientId: targetReply.author_id,
            actorId: actor.id,
            type: 'reply_moderated',
            circleId: report.circle_id,
            threadId: targetReply.thread_id || null,
            replyId: targetReply.id,
            title: `你在「${targetReply.thread_title || report.circle_name}」中的回复因举报核实已被${actionLabel}`,
            excerpt: resolutionNote || String(targetReply.body_md || '').slice(0, 120),
            linkUrl: targetReply.thread_id ? `/t/${encodeURIComponent(targetReply.thread_id)}` : `/f/${encodeURIComponent(report.circle_slug)}`,
            skipCircleVisibilityCheck: true,
          });
        }
      }
    }

    dispatchCircleNotification(db, notify, {
      recipientId: report.reporter_id,
      actorId: actor.id,
      type: 'report_resolved',
      circleId: report.circle_id,
      title: `你在「${report.circle_name}」提交的举报已由站务处理`,
      excerpt: resolutionNote || body.status,
      linkUrl: `/f/${encodeURIComponent(report.circle_slug)}`,
    });

    send(200, { ok: true, status: body.status });
    return true;
  }

  // ── 2. Admin Circles List & Create ──
  if (path === '/api/admin/circles' && method === 'GET') {
    auth.requirePermission(req, 'circles:read');
    const status = String(url.searchParams.get('status') || '').trim();
    const visibility = String(url.searchParams.get('visibility') || '').trim();
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
    const { offset, limit } = pageParams(url, 30, 100);

    const where = [];
    const params = [];
    if (status && CIRCLE_STATUSES.has(status)) {
      where.push('c.status = ?');
      params.push(status);
    }
    if (visibility && VISIBILITIES.has(visibility)) {
      where.push('c.visibility = ?');
      params.push(visibility);
    }
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(c.name LIKE ? ESCAPE '\\' OR c.slug LIKE ? ESCAPE '\\' OR c.tagline LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS c FROM circles c ${whereSql}`).get(...params).c;
    const rows = db
      .prepare(
        `SELECT c.*, s.slug AS section_slug, s.name AS section_name,
           u.username AS creator_username, u.display_name AS creator_display_name,
           (SELECT COUNT(*) FROM circle_reports r WHERE r.circle_id = c.id AND r.status = 'open') AS open_reports
         FROM circles c
         LEFT JOIN forum_sections s ON s.id = c.section_id
         LEFT JOIN users u ON u.id = c.creator_id
         ${whereSql}
         ORDER BY CASE WHEN c.status = 'pending_approval' THEN 0 ELSE 1 END, COALESCE(s.sort_order, 9999) ASC, c.sort_order ASC, c.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    const stats = db
      .prepare(
        `SELECT
           COUNT(*) AS totalCircles,
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS activeCircles,
           SUM(CASE WHEN status = 'pending_approval' THEN 1 ELSE 0 END) AS pendingCircles,
           (SELECT COUNT(*) FROM circle_threads WHERE status = 'published') AS totalThreads,
           (SELECT COUNT(*) FROM circle_replies WHERE status = 'published') AS totalReplies,
           (SELECT COUNT(*) FROM circle_reports WHERE status = 'open') AS openReports
         FROM circles`,
      )
      .get();

    send(200, {
      circles: rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        tagline: r.tagline,
        descriptionMd: r.description_md,
        rulesMd: r.rules_md,
        avatarUrl: r.avatar_url,
        bannerUrl: r.banner_url,
        visibility: r.visibility,
        joinMode: r.join_mode,
        status: r.status,
        sectionId: r.section_id || null,
        sectionSlug: r.section_slug || null,
        sectionName: r.section_name || null,
        sortOrder: Number(r.sort_order || 0),
        accentColor: r.accent_color || '',
        iconKey: r.icon_key || 'hash',
        postPolicy: resolveEffectivePostPolicy(r),
        allowMemberThreads: Boolean(r.allow_member_threads),
        allowNonMemberInteract:
          r.allow_non_member_interact === undefined ? true : Boolean(r.allow_non_member_interact),
        memberCount: Number(r.member_count || 0),
        watcherCount: Number(r.watcher_count ?? r.member_count ?? 0),
        threadCount: Number(r.thread_count || 0),
        openReports: Number(r.open_reports || 0),
        creator: r.creator_username
          ? { username: r.creator_username, displayName: r.creator_display_name || r.creator_username }
          : null,
        lastActivityAt: r.last_activity_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      stats: {
        totalCircles: Number(stats?.totalCircles || 0),
        activeCircles: Number(stats?.activeCircles || 0),
        pendingCircles: Number(stats?.pendingCircles || 0),
        totalThreads: Number(stats?.totalThreads || 0),
        totalReplies: Number(stats?.totalReplies || 0),
        openReports: Number(stats?.openReports || 0),
      },
      total,
      offset,
      limit,
    });
    return true;
  }

  if (path === '/api/admin/circles' && method === 'POST') {
    const actor = auth.requirePermission(req, 'circles:manage');
    const body = await readJsonBody(req, 32768);
    fields(
      body,
      [
        'slug',
        'name',
        'tagline',
        'descriptionMd',
        'rulesMd',
        'avatarUrl',
        'bannerUrl',
        'visibility',
        'joinMode',
        'allowMemberThreads',
        'allowNonMemberInteract',
        'sectionId',
        'sortOrder',
        'accentColor',
        'iconKey',
        'postPolicy',
      ],
      ['slug', 'name'],
    );
    const slug = strictSlug(body.slug);
    if (slug.length < 2 || slug.length > 48 || RESERVED_CIRCLE_SLUGS.has(slug)) {
      throw new ApiError(400, 'reserved_circle_slug');
    }
    if (db.prepare('SELECT id FROM circles WHERE slug = ?').get(slug)) {
      throw new ApiError(409, 'slug_taken');
    }
    const name = text(body.name, 60, { min: 2 });
    const tagline = body.tagline !== undefined ? text(body.tagline, 160, { allowEmpty: true }) : '';
    const descriptionMd = body.descriptionMd !== undefined ? rawText(body.descriptionMd, 4000, { allowEmpty: true }) : '';
    const rulesMd = body.rulesMd !== undefined ? rawText(body.rulesMd, 4000, { allowEmpty: true }) : '';
    const avatarUrl = body.avatarUrl !== undefined ? safeUrl(body.avatarUrl, { allowRelative: true }) : '';
    const bannerUrl = body.bannerUrl !== undefined ? safeUrl(body.bannerUrl, { allowRelative: true }) : '';
    const visibility = body.visibility ?? 'public';
    const joinMode = body.joinMode ?? (visibility === 'private' ? 'invite_only' : 'open');
    const allowMemberThreads = body.allowMemberThreads === undefined ? 1 : body.allowMemberThreads ? 1 : 0;
    const allowNonMemberInteract =
      body.allowNonMemberInteract === undefined ? 1 : body.allowNonMemberInteract ? 1 : 0;
    const postPolicy =
      body.postPolicy !== undefined
        ? body.postPolicy
        : !allowMemberThreads
          ? 'staff_only'
          : visibility === 'public'
            ? 'all_members'
            : 'board_members';
    if (!VISIBILITIES.has(visibility) || !JOIN_MODES.has(joinMode) || !isValidPostPolicy(postPolicy)) invalid();
    const sectionId = body.sectionId ? String(body.sectionId).trim().slice(0, 64) : null;
    const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Math.round(Number(body.sortOrder)) : 50;
    const accentColor = body.accentColor !== undefined ? text(body.accentColor, 24, { allowEmpty: true }) : '';
    const iconKey = body.iconKey !== undefined ? text(body.iconKey, 24, { allowEmpty: true }) || 'hash' : 'hash';

    const id = randomUUID();
    const nowIso = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO circles (
          id, slug, name, tagline, description_md, rules_md, avatar_url, banner_url,
          visibility, join_mode, status, allow_member_threads, allow_non_member_interact,
          section_id, sort_order, accent_color, icon_key, post_policy, watcher_count,
          member_count, thread_count, last_activity_at, creator_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, ?, ?, ?, ?)`,
      ).run(
        id,
        slug,
        name,
        tagline,
        descriptionMd,
        rulesMd,
        avatarUrl,
        bannerUrl,
        visibility,
        joinMode,
        allowMemberThreads,
        allowNonMemberInteract,
        sectionId,
        sortOrder,
        accentColor,
        iconKey,
        postPolicy,
        nowIso,
        actor.id,
        nowIso,
        nowIso,
      );
      db.prepare(
        `INSERT INTO circle_members (circle_id, user_id, role, status, joined_at, updated_at)
         VALUES (?, ?, 'owner', 'active', ?, ?)`,
      ).run(id, actor.id, nowIso, nowIso);
      db.prepare(
        'INSERT OR IGNORE INTO forum_board_watches (circle_id, user_id, notify_new_thread, created_at) VALUES (?, ?, 0, ?)',
      ).run(id, actor.id, nowIso);
      writeAuditLog(db, {
        user: actor,
        action: 'circle.create',
        targetType: 'circle',
        targetId: id,
        detail: { slug, name, visibility, joinMode },
        ip,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    send(201, { id, slug, name, status: 'active' });
    return true;
  }

  // ── 3. PATCH & DELETE /api/admin/circles/:id ──
  const adminCircleIdMatch = /^\/api\/admin\/circles\/([^/]+)$/.exec(path);
  if (adminCircleIdMatch) {
    const circleId = decodeURIComponent(adminCircleIdMatch[1]);
    const circle = db.prepare('SELECT * FROM circles WHERE id = ? OR slug = ?').get(circleId, circleId.toLowerCase());

    if (method === 'PATCH') {
      const actor = auth.requirePermission(req, 'circles:manage');
      if (!circle) throw new ApiError(404, 'circle_not_found');
      const body = await readJsonBody(req, 32768);
      fields(
        body,
        [
          'name',
          'tagline',
          'descriptionMd',
          'rulesMd',
          'avatarUrl',
          'bannerUrl',
          'visibility',
          'joinMode',
          'status',
          'allowMemberThreads',
          'allowNonMemberInteract',
          'sectionId',
          'sortOrder',
          'accentColor',
          'iconKey',
          'postPolicy',
        ],
        [],
      );

      const name = body.name !== undefined ? text(body.name, 60, { min: 2 }) : circle.name;
      const tagline = body.tagline !== undefined ? text(body.tagline, 160, { allowEmpty: true }) : circle.tagline;
      const descriptionMd =
        body.descriptionMd !== undefined ? rawText(body.descriptionMd, 4000, { allowEmpty: true }) : circle.description_md;
      const rulesMd = body.rulesMd !== undefined ? rawText(body.rulesMd, 4000, { allowEmpty: true }) : circle.rules_md;
      const avatarUrl =
        body.avatarUrl !== undefined ? safeUrl(body.avatarUrl, { allowRelative: true }) : circle.avatar_url;
      const bannerUrl =
        body.bannerUrl !== undefined ? safeUrl(body.bannerUrl, { allowRelative: true }) : circle.banner_url;
      const visibility = body.visibility !== undefined ? body.visibility : circle.visibility;
      const joinMode = body.joinMode !== undefined ? body.joinMode : circle.join_mode;
      const status = body.status !== undefined ? body.status : circle.status;
      const allowMemberThreads =
        body.allowMemberThreads !== undefined ? (body.allowMemberThreads ? 1 : 0) : circle.allow_member_threads;
      const allowNonMemberInteract =
        body.allowNonMemberInteract !== undefined
          ? body.allowNonMemberInteract
            ? 1
            : 0
          : circle.allow_non_member_interact === undefined
            ? 1
            : circle.allow_non_member_interact;
      let postPolicy = resolveEffectivePostPolicy(circle);
      if (body.postPolicy !== undefined) {
        if (!isValidPostPolicy(body.postPolicy)) invalid('invalid_post_policy');
        postPolicy = body.postPolicy;
      } else if (body.allowMemberThreads !== undefined && !allowMemberThreads) {
        postPolicy = 'staff_only';
      }
      const sectionId =
        body.sectionId !== undefined
          ? body.sectionId
            ? String(body.sectionId).trim().slice(0, 64)
            : null
          : circle.section_id || null;
      const sortOrder =
        body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
          ? Math.round(Number(body.sortOrder))
          : Number(circle.sort_order || 0);
      const accentColor =
        body.accentColor !== undefined ? text(body.accentColor, 24, { allowEmpty: true }) : circle.accent_color || '';
      const iconKey =
        body.iconKey !== undefined ? text(body.iconKey, 24, { allowEmpty: true }) || 'hash' : circle.icon_key || 'hash';

      if (!VISIBILITIES.has(visibility) || !JOIN_MODES.has(joinMode) || !CIRCLE_STATUSES.has(status)) invalid();
      const nowIso = new Date().toISOString();

      db.prepare(
        `UPDATE circles
         SET name = ?, tagline = ?, description_md = ?, rules_md = ?, avatar_url = ?, banner_url = ?,
             visibility = ?, join_mode = ?, status = ?, allow_member_threads = ?, allow_non_member_interact = ?,
             section_id = ?, sort_order = ?, accent_color = ?, icon_key = ?, post_policy = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        name,
        tagline,
        descriptionMd,
        rulesMd,
        avatarUrl,
        bannerUrl,
        visibility,
        joinMode,
        status,
        allowMemberThreads,
        allowNonMemberInteract,
        sectionId,
        sortOrder,
        accentColor,
        iconKey,
        postPolicy,
        nowIso,
        circle.id,
      );

      writeCircleModLog(db, {
        circleId: circle.id,
        actorId: actor.id,
        action: 'admin_circle_updated',
        targetType: 'circle',
        targetId: circle.id,
        meta: { prevStatus: circle.status, status, visibility, joinMode },
      });
      writeAuditLog(db, {
        user: actor,
        action: 'circle.update',
        targetType: 'circle',
        targetId: circle.id,
        detail: { slug: circle.slug, prevStatus: circle.status, status, visibility, joinMode },
        ip,
      });

      send(200, { ok: true, id: circle.id, slug: circle.slug, status });
      return true;
    }

    if (method === 'DELETE') {
      const actor = auth.requirePermission(req, 'circles:manage');
      if (!circle) throw new ApiError(404, 'circle_not_found');
      const body = await readJsonBody(req, 4096);
      fields(body, ['confirmSlug'], ['confirmSlug']);
      if (String(body.confirmSlug || '').trim().toLowerCase() !== circle.slug) {
        throw new ApiError(400, 'confirm_slug_mismatch');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare("DELETE FROM circle_reactions WHERE target_type = 'thread' AND target_id IN (SELECT id FROM circle_threads WHERE circle_id = ?)").run(circle.id);
        db.prepare("DELETE FROM circle_reactions WHERE target_type = 'reply' AND target_id IN (SELECT id FROM circle_replies WHERE circle_id = ?)").run(circle.id);
        db.prepare('DELETE FROM circles WHERE id = ?').run(circle.id);
        writeAuditLog(db, {
          user: actor,
          action: 'circle.delete',
          targetType: 'circle',
          targetId: circle.id,
          detail: { slug: circle.slug, name: circle.name },
          ip,
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      send(200, { ok: true, deletedSlug: circle.slug });
      return true;
    }
  }

  // ── 4. Admin Community Members Management (/api/admin/members) ──
  if (path === '/api/admin/members' && method === 'GET') {
    auth.requirePermission(req, 'users:manage');
    const status = String(url.searchParams.get('status') || '').trim();
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
    const { offset, limit } = pageParams(url, 30, 100);

    const where = ["u.role = 'member'", 'COALESCE(u.is_ai, 0) = 0'];
    const params = [];
    if (status && ['active', 'disabled', 'pending_verification', 'pending_approval', 'suspended'].includes(status)) {
      where.push('u.status = ?');
      params.push(status);
    }
    if (q) {
      const uidSearch = parsePositiveUid(q);
      const like = `%${escapeLike(q)}%`;
      if (uidSearch !== null) {
        where.push("(u.uid = ? OR u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
        params.push(uidSearch, like, like, like);
      } else {
        where.push("(u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
        params.push(like, like, like);
      }
    }

    const settings = getSiteSettings(db);
    const defaultMemberInviteQuota = Number.isInteger(settings.circles?.defaultMemberInviteQuota)
      ? settings.circles.defaultMemberInviteQuota
      : 5;
    const defaultMemberInviteExpireDays = Number.isInteger(settings.circles?.memberInviteExpireDays)
      ? settings.circles.memberInviteExpireDays
      : 7;

    const whereSql = where.join(' AND ');
    const total = db.prepare(`SELECT COUNT(*) AS c FROM users u WHERE ${whereSql}`).get(...params).c;
    const rows = db
      .prepare(
        `SELECT u.*,
           inv.uid AS inviter_uid, inv.username AS inviter_username, inv.display_name AS inviter_display_name,
           (SELECT COUNT(*) FROM circle_members cm WHERE cm.user_id = u.id AND cm.status IN ('active','muted')) AS circles_joined,
           (SELECT COUNT(*) FROM circle_threads t WHERE t.author_id = u.id AND t.status = 'published') AS threads_count,
           (SELECT COUNT(*) FROM circle_replies r WHERE r.author_id = u.id AND r.status = 'published') AS replies_count,
           (SELECT COUNT(*) FROM users iu WHERE iu.invited_by = u.id) AS invited_count
         FROM users u
         LEFT JOIN users inv ON inv.id = u.invited_by
         WHERE ${whereSql}
         ORDER BY CASE WHEN u.status = 'pending_approval' THEN 0 ELSE 1 END, u.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    const ecoCfg = getEconomySettings(db);
    const medalMap = getEquippedMedalsMap(
      db,
      rows.map((u) => u.id),
    );
    const ownedMedalCounts = new Map();
    if (rows.length > 0) {
      const ph = rows.map(() => '?').join(',');
      const mcRows = db
        .prepare(`SELECT user_id, COUNT(*) AS c FROM user_medals WHERE user_id IN (${ph}) GROUP BY user_id`)
        .all(...rows.map((u) => u.id));
      for (const r of mcRows) ownedMedalCounts.set(r.user_id, Number(r.c || 0));
    }

    send(200, {
      defaultMemberInviteQuota,
      defaultMemberInviteExpireDays,
      members: rows.map((u) => {
        const uidMeta = classifyUidVanity(db, u.uid);
        const customInviteQuota = u.invite_quota != null ? Number(u.invite_quota) : null;
        const customInviteExpireDays = u.invite_expire_days != null ? Number(u.invite_expire_days) : null;
        const lvState = resolveUserLevelState(
          {
            coinLevel: Number(u.coin_level ?? 1),
            coinEarnedTotal: Number(u.coin_earned_total ?? 0),
            coinBalance: Number(u.coin_balance ?? 0),
          },
          ecoCfg,
        );
        return {
          id: u.id,
          uid: uidMeta.uid,
          isVanityUid: uidMeta.isVanityUid,
          uidLabel: uidMeta.uidLabel,
          username: u.username,
          displayName: u.display_name,
          email: u.email,
          avatarUrl: u.avatar_url,
          avatarFrame: u.avatar_frame || '',
          bio: u.bio,
          role: u.role,
          status: u.status,
          emailVerifiedAt: u.email_verified_at,
          circleQuota: Number(u.circle_quota ?? 1),
          inviteQuota: customInviteQuota,
          effectiveInviteQuota: customInviteQuota != null ? customInviteQuota : defaultMemberInviteQuota,
          inviteExpireDays: customInviteExpireDays,
          effectiveInviteExpireDays:
            customInviteExpireDays != null ? customInviteExpireDays : defaultMemberInviteExpireDays,
          invitedCount: Number(u.invited_count || 0),
          invitedBy: u.inviter_username
            ? {
                uid: u.inviter_uid != null ? Number(u.inviter_uid) : null,
                username: u.inviter_username,
                displayName: u.inviter_display_name || u.inviter_username,
              }
            : null,
          circlesJoined: Number(u.circles_joined || 0),
          threadsCount: Number(u.threads_count || 0),
          repliesCount: Number(u.replies_count || 0),
          coinBalance: Number(u.coin_balance ?? 0),
          coinEarnedTotal: Number(u.coin_earned_total ?? 0),
          coinLevel: lvState.level,
          coinLevelInfo: {
            level: lvState.level,
            nameZh: lvState.current.nameZh,
            nameEn: lvState.current.nameEn,
            badgeTone: lvState.current.badgeTone,
          },
          customSeal: u.custom_seal_enabled && u.custom_seal ? String(u.custom_seal) : '',
          equippedMedals: medalMap.get(u.id) || [],
          ownedMedalsCount: ownedMedalCounts.get(u.id) || 0,
          createdAt: u.created_at,
          lastLoginAt: u.last_login_at,
        };
      }),
      total,
      offset,
      limit,
    });
    return true;
  }

  const adminMemberPatch = /^\/api\/admin\/members\/([^/]+)$/.exec(path);
  if (adminMemberPatch && method === 'PATCH') {
    const actor = auth.requirePermission(req, 'users:manage');
    const memberId = decodeURIComponent(adminMemberPatch[1]);
    const member = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'member'").get(memberId);
    if (!member) throw new ApiError(404, 'user_not_found');

    const body = await readJsonBody(req, 4096);
    fields(body, ['status', 'circleQuota', 'inviteQuota', 'inviteExpireDays', 'verifyEmail', 'uid'], []);
    const nextStatus = body.status !== undefined ? body.status : member.status;
    if (!['active', 'disabled', 'pending_verification', 'pending_approval', 'suspended'].includes(nextStatus)) {
      invalid();
    }
    const nextQuota = body.circleQuota !== undefined ? Number(body.circleQuota) : Number(member.circle_quota ?? 1);
    if (!Number.isInteger(nextQuota) || nextQuota < 0 || nextQuota > 999) invalid();

    let nextInviteQuota = member.invite_quota != null ? Number(member.invite_quota) : null;
    if ('inviteQuota' in body) {
      if (body.inviteQuota === null || body.inviteQuota === '') {
        nextInviteQuota = null;
      } else {
        const parsedIq = Number(body.inviteQuota);
        if (!Number.isInteger(parsedIq) || parsedIq < 0 || parsedIq > 999) invalid();
        nextInviteQuota = parsedIq;
      }
    }

    let nextInviteExpireDays = member.invite_expire_days != null ? Number(member.invite_expire_days) : null;
    if ('inviteExpireDays' in body) {
      if (body.inviteExpireDays === null || body.inviteExpireDays === '') {
        nextInviteExpireDays = null;
      } else {
        const parsedDays = Number(body.inviteExpireDays);
        if (!Number.isInteger(parsedDays) || parsedDays < 0 || parsedDays > 365) invalid();
        nextInviteExpireDays = parsedDays;
      }
    }

    let nextUid = member.uid != null ? Number(member.uid) : null;
    const uidChanged = body.uid !== undefined && body.uid !== null && String(body.uid).trim() !== '';
    if (uidChanged) {
      const parsed = parsePositiveUid(body.uid);
      if (!parsed) invalid('invalid_uid');
      nextUid = parsed;
    }

    const nowIso = new Date().toISOString();
    const bumpToken = nextStatus !== 'active';
    const nextEmailVerified = body.verifyEmail ? member.email_verified_at || nowIso : member.email_verified_at;

    db.exec('BEGIN IMMEDIATE');
    try {
      if (uidChanged && nextUid !== member.uid) {
        const conflict = db
          .prepare('SELECT id, username FROM users WHERE uid = ? AND id != ? LIMIT 1')
          .get(nextUid, member.id);
        if (conflict) throw new ApiError(409, 'uid_taken', { heldBy: conflict.username });
      }
      db.prepare(
        `UPDATE users
         SET uid = ?, status = ?, circle_quota = ?, invite_quota = ?, invite_expire_days = ?, email_verified_at = ?,
             token_version = token_version + ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        nextUid,
        nextStatus,
        nextQuota,
        nextInviteQuota,
        nextInviteExpireDays,
        nextEmailVerified,
        bumpToken ? 1 : 0,
        nowIso,
        member.id,
      );
      if (bumpToken) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(member.id);
      }
      writeAuditLog(db, {
        user: actor,
        action: 'member.update',
        targetType: 'user',
        targetId: member.id,
        detail: {
          username: member.username,
          prevStatus: member.status,
          status: nextStatus,
          circleQuota: nextQuota,
          inviteQuota: nextInviteQuota,
          inviteExpireDays: nextInviteExpireDays,
          ...(uidChanged ? { prevUid: member.uid, nextUid } : {}),
        },
        ip,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    if (uidChanged) invalidateUidCache(db);
    if (member.status !== 'active' && nextStatus === 'active') {
      const freshMember = db.prepare('SELECT * FROM users WHERE id = ?').get(member.id);
      if (freshMember) {
        awardActivationBonuses(db, notify, freshMember);
        checkAndGrantAchievementMedals(db, notify, freshMember.id, { silent: true });
        dispatchCircleNotification(db, notify, {
          recipientId: freshMember.id,
          actorId: actor.id,
          type: 'account_notice',
          title: member.status === 'pending_approval' ? '你的注册申请已通过审核' : '你的账号已恢复正常使用',
          excerpt:
            member.status === 'pending_approval'
              ? '欢迎正式加入山色社区，现在可以在论坛发帖、回复与参与互动。'
              : '管理员已解除账号限制，你现在可以正常使用全部社区功能。',
          linkUrl: '/me',
        });
        if (freshMember.invited_by) {
          checkAndGrantAchievementMedals(db, notify, freshMember.invited_by);
          dispatchCircleNotification(db, notify, {
            recipientId: freshMember.invited_by,
            actorId: freshMember.id,
            type: 'invite_redeemed',
            title: `你邀请的 ${freshMember.display_name || freshMember.username} 已成功加入社区`,
            excerpt: `受邀好友 @${freshMember.username}（UID #${freshMember.uid ?? '—'}）已完成注册激活。`,
            linkUrl: `/u/${encodeURIComponent(freshMember.username)}`,
          });
        }
      }
    }
    if (uidChanged && nextUid !== member.uid && nextStatus === 'active') {
      const uidMetaNote = classifyUidVanity(db, nextUid);
      dispatchCircleNotification(db, notify, {
        recipientId: member.id,
        actorId: actor.id,
        type: 'account_notice',
        title: `你的专属数字 ID 已变更为 UID #${nextUid}`,
        excerpt:
          member.uid != null
            ? `管理员已将你的账号数字 ID 由 #${member.uid} 调整为 #${nextUid}${uidMetaNote.uidLabel ? `（${uidMetaNote.uidLabel}）` : ''}。`
            : `管理员已为你指派数字 ID #${nextUid}。`,
        linkUrl: '/me',
      });
    }

    const uidMeta = classifyUidVanity(db, nextUid);
    send(200, {
      ok: true,
      id: member.id,
      uid: uidMeta.uid,
      isVanityUid: uidMeta.isVanityUid,
      uidLabel: uidMeta.uidLabel,
      status: nextStatus,
      circleQuota: nextQuota,
      inviteQuota: nextInviteQuota,
      inviteExpireDays: nextInviteExpireDays,
    });
    return true;
  }

  // ── 5. Registration Invite Codes (/api/admin/reg-invites) ──
  if (path === '/api/admin/reg-invites' && method === 'GET') {
    auth.requirePermission(req, 'users:manage');
    const scope = String(url.searchParams.get('scope') || 'all').trim();
    const whereClause =
      scope === 'admin'
        ? "WHERE i.issuer_scope = 'admin'"
        : scope === 'member'
          ? "WHERE i.issuer_scope = 'member'"
          : '';
    const rows = db
      .prepare(
        `SELECT i.*, u.uid AS creator_uid, u.username AS creator_username,
                u.display_name AS creator_display_name, u.role AS creator_role
         FROM auth_reg_invites i
         LEFT JOIN users u ON u.id = i.created_by
         ${whereClause}
         ORDER BY i.created_at DESC
         LIMIT 200`,
      )
      .all();
    send(200, {
      invites: rows.map((r) => {
        let code = '';
        if (r.code_enc) {
          try {
            code = decryptSecret(r.code_enc, config.encryptionSecret) || '';
          } catch {
            code = '';
          }
        }
        return {
          id: r.id,
          code,
          codePrefix: r.code_prefix,
          invitePath: code ? `/i/${encodeURIComponent(code)}` : '',
          issuerScope: r.issuer_scope === 'member' ? 'member' : 'admin',
          maxUses: r.max_uses,
          usesCount: r.uses_count,
          expiresAt: r.expires_at,
          revokedAt: r.revoked_at,
          note: r.note,
          creatorUid: r.creator_uid != null ? Number(r.creator_uid) : null,
          creatorUsername: r.creator_username || '',
          creatorRole: r.creator_role || '',
          creatorName: r.creator_display_name || r.creator_username || '',
          createdAt: r.created_at,
        };
      }),
    });
    return true;
  }

  if (path === '/api/admin/reg-invites' && method === 'POST') {
    const actor = auth.requirePermission(req, 'users:manage');
    const body = (req.headers['content-type'] || '').includes('application/json')
      ? await readJsonBody(req, 4096)
      : {};
    fields(body, ['maxUses', 'expiresAt', 'expireDays', 'note'], []);
    const maxUses = body.maxUses === undefined ? 1 : Number(body.maxUses);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 500) invalid();
    let expiresAt = isoDateOptional(body.expiresAt);
    if (!expiresAt && body.expireDays !== undefined && body.expireDays !== null && body.expireDays !== '') {
      const days = Number(body.expireDays);
      if (!Number.isInteger(days) || days < 0 || days > 365) invalid('invalid_expire_days');
      if (days > 0) {
        expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      }
    }
    const note = body.note !== undefined ? text(body.note, 200, { allowEmpty: true }) : '';

    const rawCode = `REG-${randomBytes(9).toString('base64url')}`;
    const codeEnc = encryptSecret(rawCode, config.encryptionSecret);
    const id = randomUUID();
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO auth_reg_invites (id, code_hash, code_prefix, code_enc, created_by, issuer_scope, max_uses, uses_count, expires_at, note, created_at)
       VALUES (?, ?, ?, ?, ?, 'admin', ?, 0, ?, ?, ?)`,
    ).run(id, sha256Hex(rawCode), rawCode.slice(0, 10), codeEnc, actor.id, maxUses, expiresAt, note, nowIso);

    writeAuditLog(db, {
      user: actor,
      action: 'reg_invite.create',
      targetType: 'auth_reg_invite',
      targetId: id,
      detail: { maxUses, expiresAt, note },
      ip,
    });

    send(201, {
      invite: {
        id,
        code: rawCode,
        codePrefix: rawCode.slice(0, 10),
        invitePath: `/i/${encodeURIComponent(rawCode)}`,
        issuerScope: 'admin',
        maxUses,
        usesCount: 0,
        expiresAt,
        note,
        createdAt: nowIso,
      },
    });
    return true;
  }

  const regInviteDel = /^\/api\/admin\/reg-invites\/([^/]+)$/.exec(path);
  if (regInviteDel && method === 'DELETE') {
    const actor = auth.requirePermission(req, 'users:manage');
    const invId = decodeURIComponent(regInviteDel[1]);
    const nowIso = new Date().toISOString();
    const res = db
      .prepare('UPDATE auth_reg_invites SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .run(nowIso, invId);
    if (res.changes === 0) throw new ApiError(404, 'invite_not_found');

    writeAuditLog(db, {
      user: actor,
      action: 'reg_invite.revoke',
      targetType: 'auth_reg_invite',
      targetId: invId,
      detail: {},
      ip,
    });
    send(200, { ok: true });
    return true;
  }

  return false;
}
