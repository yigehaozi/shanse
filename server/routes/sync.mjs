import { randomUUID } from 'node:crypto';
import { ApiError, fields, invalid, readJsonBody, text } from '../http-utils.mjs';

const MAX_BOOKMARKS_PER_USER = 200;
const MAX_HIGHLIGHTS_PER_USER = 500;
const MAX_DRAFTS_PER_USER = 30;
const MAX_DRAFT_PAYLOAD_BYTES = 64 * 1024;

function formatBookmarkRow(r) {
  return {
    slug: r.post_slug,
    title: r.post_title,
    categoryName: r.category_name || undefined,
    readingMinutes: Math.max(1, Number(r.reading_minutes || 1)),
    progressRatio: Number(r.progress_ratio || 0),
    scrollY: Number(r.scroll_y || 0),
    savedAt: r.saved_at,
    updatedAt: r.updated_at,
  };
}

function formatHighlightRow(r) {
  return {
    id: r.id,
    postSlug: r.post_slug,
    postTitle: r.post_title,
    quoteText: r.quote_text,
    note: r.note || '',
    createdAt: r.created_at,
  };
}

function formatDraftRow(r) {
  let payload = {};
  try {
    payload = JSON.parse(r.payload_json || '{}') || {};
  } catch {
    payload = {};
  }
  return {
    draftKey: r.draft_key,
    scope: r.scope || 'thread',
    title: r.title || '',
    payload,
    updatedAt: r.updated_at,
  };
}

export async function handleSyncRoutes(ctx) {
  const { req, url, path, method, db, send, auth } = ctx;
  const isBookmarkRoute = path === '/api/me/bookmarks' || path.startsWith('/api/me/bookmarks/');
  const isHighlightRoute = path === '/api/me/highlights' || path.startsWith('/api/me/highlights/');
  const isDraftRoute = path === '/api/me/drafts' || path.startsWith('/api/me/drafts/');
  if (!isBookmarkRoute && !isHighlightRoute && !isDraftRoute) return false;

  const user = auth.requireMember(req);

  // ── 1. Bookmarks & Reading Progress Sync (/api/me/bookmarks) ──
  if (path === '/api/me/bookmarks' && (method === 'GET' || method === 'HEAD')) {
    const rows = db
      .prepare(
        `SELECT * FROM user_post_bookmarks
         WHERE user_id = ?
         ORDER BY saved_at DESC
         LIMIT ?`,
      )
      .all(user.id, MAX_BOOKMARKS_PER_USER);
    send(200, { bookmarks: rows.map(formatBookmarkRow) });
    return true;
  }

  if (path === '/api/me/bookmarks' && method === 'PUT') {
    const input = await readJsonBody(req, 65536);
    const items = Array.isArray(input?.items) ? input.items.slice(0, MAX_BOOKMARKS_PER_USER) : [input];
    const nowIso = new Date().toISOString();

    const upsert = db.prepare(
      `INSERT INTO user_post_bookmarks (
        user_id, post_slug, post_title, category_name, reading_minutes,
        progress_ratio, scroll_y, saved_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, post_slug) DO UPDATE SET
        post_title = CASE WHEN excluded.post_title != '' THEN excluded.post_title ELSE user_post_bookmarks.post_title END,
        category_name = CASE WHEN excluded.category_name != '' THEN excluded.category_name ELSE user_post_bookmarks.category_name END,
        reading_minutes = CASE WHEN excluded.reading_minutes > 0 THEN excluded.reading_minutes ELSE user_post_bookmarks.reading_minutes END,
        progress_ratio = MAX(user_post_bookmarks.progress_ratio, excluded.progress_ratio),
        scroll_y = MAX(user_post_bookmarks.scroll_y, excluded.scroll_y),
        updated_at = excluded.updated_at`,
    );

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const raw of items) {
        if (!raw || typeof raw !== 'object') continue;
        const slug = String(raw.slug || '').trim().slice(0, 160);
        const title = String(raw.title || '').trim().slice(0, 220);
        if (!slug) continue;
        const categoryName = String(raw.categoryName || '').trim().slice(0, 80);
        const readingMinutes = Math.max(1, Math.min(600, Math.round(Number(raw.readingMinutes || 1) || 1)));
        const progressRatio = Math.max(0, Math.min(1, Number(raw.progressRatio || 0) || 0));
        const scrollY = Math.max(0, Math.round(Number(raw.scrollY || 0) || 0));
        const savedAt =
          typeof raw.savedAt === 'string' && !Number.isNaN(Date.parse(raw.savedAt))
            ? new Date(raw.savedAt).toISOString()
            : nowIso;
        upsert.run(user.id, slug, title || slug, categoryName, readingMinutes, progressRatio, scrollY, savedAt, nowIso);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const rows = db
      .prepare('SELECT * FROM user_post_bookmarks WHERE user_id = ? ORDER BY saved_at DESC LIMIT ?')
      .all(user.id, MAX_BOOKMARKS_PER_USER);
    send(200, { ok: true, bookmarks: rows.map(formatBookmarkRow) });
    return true;
  }

  if (path === '/api/me/bookmarks' && method === 'DELETE') {
    db.prepare('DELETE FROM user_post_bookmarks WHERE user_id = ?').run(user.id);
    send(200, { ok: true, bookmarks: [] });
    return true;
  }

  const delBmMatch = /^\/api\/me\/bookmarks\/([^/]+)$/.exec(path);
  if (delBmMatch && method === 'DELETE') {
    const slug = decodeURIComponent(delBmMatch[1]).trim();
    if (!slug) invalid();
    db.prepare('DELETE FROM user_post_bookmarks WHERE user_id = ? AND post_slug = ?').run(user.id, slug);
    send(200, { ok: true });
    return true;
  }

  // ── 2. Article Quote Highlights (/api/me/highlights) ──
  if (path === '/api/me/highlights' && (method === 'GET' || method === 'HEAD')) {
    const slugFilter = String(url.searchParams.get('slug') || '').trim();
    const rows = slugFilter
      ? db
          .prepare(
            'SELECT * FROM user_highlights WHERE user_id = ? AND post_slug = ? ORDER BY created_at DESC LIMIT ?',
          )
          .all(user.id, slugFilter, MAX_HIGHLIGHTS_PER_USER)
      : db
          .prepare('SELECT * FROM user_highlights WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
          .all(user.id, MAX_HIGHLIGHTS_PER_USER);
    send(200, { highlights: rows.map(formatHighlightRow) });
    return true;
  }

  if (path === '/api/me/highlights' && method === 'POST') {
    const input = await readJsonBody(req, 16384);
    fields(input, ['postSlug', 'postTitle', 'quoteText', 'note'], ['postSlug', 'quoteText']);
    const postSlug = text(input.postSlug, 160);
    const postTitle = input.postTitle !== undefined ? text(input.postTitle, 220, { allowEmpty: true }) : postSlug;
    const quoteText = text(input.quoteText, 600);
    const note = input.note !== undefined ? text(input.note, 400, { allowEmpty: true }) : '';
    if (!postSlug || !quoteText) invalid();

    const existing = db
      .prepare('SELECT * FROM user_highlights WHERE user_id = ? AND post_slug = ? AND quote_text = ?')
      .get(user.id, postSlug, quoteText);
    if (existing) {
      send(200, { ok: true, deduplicated: true, highlight: formatHighlightRow(existing) });
      return true;
    }

    const cnt = Number(
      db.prepare('SELECT COUNT(*) AS c FROM user_highlights WHERE user_id = ?').get(user.id)?.c || 0,
    );
    if (cnt >= MAX_HIGHLIGHTS_PER_USER) {
      throw new ApiError(400, 'highlights_limit_reached');
    }

    const id = randomUUID();
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_highlights (id, user_id, post_slug, post_title, quote_text, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, user.id, postSlug, postTitle || postSlug, quoteText, note, nowIso);
    const row = db.prepare('SELECT * FROM user_highlights WHERE id = ?').get(id);
    send(201, { ok: true, highlight: formatHighlightRow(row) });
    return true;
  }

  const delHlMatch = /^\/api\/me\/highlights\/([^/]+)$/.exec(path);
  if (delHlMatch && method === 'DELETE') {
    const id = decodeURIComponent(delHlMatch[1]).trim();
    if (!id || id.length > 64) invalid();
    db.prepare('DELETE FROM user_highlights WHERE user_id = ? AND id = ?').run(user.id, id);
    send(200, { ok: true });
    return true;
  }

  // ── 3. Cloud Drafts (/api/me/drafts) ──
  if (path === '/api/me/drafts' && (method === 'GET' || method === 'HEAD')) {
    const keyFilter = String(url.searchParams.get('key') || '').trim();
    if (keyFilter) {
      const row = db
        .prepare('SELECT * FROM user_drafts WHERE user_id = ? AND draft_key = ?')
        .get(user.id, keyFilter);
      send(200, { draft: row ? formatDraftRow(row) : null });
      return true;
    }
    const rows = db
      .prepare('SELECT * FROM user_drafts WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?')
      .all(user.id, MAX_DRAFTS_PER_USER);
    send(200, { drafts: rows.map(formatDraftRow) });
    return true;
  }

  if (path === '/api/me/drafts' && method === 'PUT') {
    const input = await readJsonBody(req, MAX_DRAFT_PAYLOAD_BYTES + 4096);
    fields(input, ['draftKey', 'scope', 'title', 'payload'], ['draftKey', 'payload']);
    const draftKey = text(input.draftKey, 160);
    const scope = input.scope === 'reply' ? 'reply' : 'thread';
    const title = input.title !== undefined ? text(input.title, 200, { allowEmpty: true }) : '';
    const payloadJson = JSON.stringify(input.payload ?? {});
    if (Buffer.byteLength(payloadJson, 'utf8') > MAX_DRAFT_PAYLOAD_BYTES) {
      throw new ApiError(413, 'draft_too_large');
    }
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_drafts (user_id, draft_key, scope, title, payload_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, draft_key) DO UPDATE SET
         scope = excluded.scope,
         title = excluded.title,
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`,
    ).run(user.id, draftKey, scope, title, payloadJson, nowIso);
    // Keep only the newest MAX_DRAFTS_PER_USER drafts
    db.prepare(
      `DELETE FROM user_drafts
       WHERE user_id = ? AND draft_key NOT IN (
         SELECT draft_key FROM user_drafts WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?
       )`,
    ).run(user.id, user.id, MAX_DRAFTS_PER_USER);
    send(200, { ok: true, updatedAt: nowIso });
    return true;
  }

  const delDraftMatch = /^\/api\/me\/drafts\/(.+)$/.exec(path);
  if (delDraftMatch && method === 'DELETE') {
    const draftKey = decodeURIComponent(delDraftMatch[1]).trim();
    if (!draftKey || draftKey.length > 160) invalid();
    db.prepare('DELETE FROM user_drafts WHERE user_id = ? AND draft_key = ?').run(user.id, draftKey);
    send(200, { ok: true });
    return true;
  }

  return false;
}
