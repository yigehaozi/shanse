import { randomUUID } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanupExpiredGeoCache, syncOfflineGeoIfDue } from './geo.mjs';
import { runWeeklyEconomyDigests } from './economy.mjs';
import { writeAuditLog } from './http-utils.mjs';
import { countMediaReferences } from './media.mjs';
import { syncAllFriendFeeds } from './rss-aggregator.mjs';
import { runAutoWeeklyDigestIfDue } from './weekly-digest.mjs';

export function publishDueScheduledPosts(db) {
  const now = new Date().toISOString();
  const due = db
    .prepare(
      `SELECT id, slug, title FROM posts
       WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?`,
    )
    .all(now);
  if (!due.length) return 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    const stmt = db.prepare(
      `UPDATE posts SET status = 'published', published_at = COALESCE(published_at, scheduled_at, ?), updated_at = ?
       WHERE id = ? AND status = 'scheduled'`,
    );
    for (const post of due) {
      stmt.run(now, now, post.id);
      writeAuditLog(db, {
        user: null,
        action: 'post.auto_published',
        targetType: 'post',
        targetId: post.id,
        detail: { slug: post.slug, title: post.title },
      });
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return due.length;
}

export function cleanupExpiredSessions(db) {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
}

export function cleanupCommunityState(db, uploadsDir = null) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // 1. Clean expired email tokens & lockouts & old idempotency records (>7 days)
  db.prepare('DELETE FROM auth_email_tokens WHERE expires_at <= ?').run(now);
  db.prepare('DELETE FROM auth_lockouts WHERE locked_until <= ? AND updated_at <= ?').run(
    now,
    now - 24 * 60 * 60 * 1000,
  );
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('DELETE FROM circle_submissions WHERE created_at <= ?').run(sevenDaysAgo);

  // 2. Auto-unmute expired circle_members and log to circle_mod_logs
  const expiredMutes = db
    .prepare(
      `SELECT circle_id, user_id FROM circle_members
       WHERE status = 'muted' AND muted_until IS NOT NULL AND muted_until <= ?`,
    )
    .all(nowIso);
  for (const row of expiredMutes) {
    db.prepare(
      "UPDATE circle_members SET status = 'active', muted_until = NULL, updated_at = ? WHERE circle_id = ? AND user_id = ? AND status = 'muted'",
    ).run(nowIso, row.circle_id, row.user_id);
    db.prepare(
      `INSERT INTO circle_mod_logs (id, circle_id, actor_id, action, target_type, target_id, reason, meta_json, created_at)
       VALUES (?, ?, NULL, 'member.auto_unmute', 'member', ?, 'mute_expired', '{}', ?)`,
    ).run(randomUUID(), row.circle_id, row.user_id, nowIso);
  }

  // 3. Clean orphan member media uploads (>24h old with 0 references)
  if (uploadsDir) {
    const dayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const candidates = db
      .prepare(
        `SELECT m.id, m.url, m.storage_key
         FROM media m
         JOIN users u ON u.id = m.uploader_id
         WHERE u.role = 'member' AND m.created_at <= ?
         LIMIT 50`,
      )
      .all(dayAgo);
    const safeRoot = resolve(uploadsDir);
    for (const item of candidates) {
      if (countMediaReferences(db, item.url, item.id) === 0) {
        db.prepare('DELETE FROM media WHERE id = ?').run(item.id);
        const fullPath = resolve(safeRoot, item.storage_key);
        if (fullPath.startsWith(`${safeRoot}/`) && existsSync(fullPath)) {
          try {
            unlinkSync(fullPath);
          } catch {
            /* ignore unlink race */
          }
        }
      }
    }
  }
}

export function createScheduler(
  db,
  { analytics = null, notify = null, uploadsDir = null, geoDataDir = null, geoSyncFetchImpl = null, siteUrl = '' } = {},
) {
  let timer = null;
  let lastFeedSyncAt = 0;
  let lastGeoSyncCheckAt = Date.now() - (58 * 60 * 1000); // First due check ~2 minutes after boot
  let lastEconomyDigestCheckAt = 0;
  let lastWeeklyDigestCheckAt = 0;
  const FEED_SYNC_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 hours
  const GEO_SYNC_CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check hourly; executes once per configured intervalDays (default 7d)
  const ECONOMY_DIGEST_CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check hourly; sends once per ISO week on Monday
  const WEEKLY_DIGEST_CHECK_INTERVAL_MS = 30 * 60 * 1000; // Check every 30m; fires once per ISO week at configured day/hour

  function tick() {
    try {
      publishDueScheduledPosts(db);
      cleanupExpiredSessions(db);
      cleanupCommunityState(db, uploadsDir);
      cleanupExpiredGeoCache(db);
      analytics?.syncIfDue?.();
      const now = Date.now();
      if (now - lastFeedSyncAt >= FEED_SYNC_INTERVAL_MS) {
        lastFeedSyncAt = now;
        void syncAllFriendFeeds(db).catch(() => {});
      }
      if (now - lastGeoSyncCheckAt >= GEO_SYNC_CHECK_INTERVAL_MS) {
        lastGeoSyncCheckAt = now;
        void syncOfflineGeoIfDue(db, {
          dataDir: geoDataDir || undefined,
          fetchImpl: geoSyncFetchImpl || globalThis.fetch,
        }).catch(() => {});
      }
      if (notify && now - lastEconomyDigestCheckAt >= ECONOMY_DIGEST_CHECK_INTERVAL_MS) {
        lastEconomyDigestCheckAt = now;
        runWeeklyEconomyDigests(db, notify);
      }
      if (notify && now - lastWeeklyDigestCheckAt >= WEEKLY_DIGEST_CHECK_INTERVAL_MS) {
        lastWeeklyDigestCheckAt = now;
        runAutoWeeklyDigestIfDue(db, notify, { siteUrl });
      }
    } catch {
      /* Scheduler must not crash server */
    }
  }
  return {
    tick,
    start(intervalMs = 30_000) {
      if (timer) return;
      tick();
      timer = setInterval(tick, intervalMs);
      timer.unref?.();
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
