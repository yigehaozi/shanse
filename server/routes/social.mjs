import { ApiError, gravatarAvatarUrl, invalid, pageParams } from '../http-utils.mjs';

function resolveTargetUser(db, rawHandle) {
  const handle = String(rawHandle || '').trim();
  if (!handle || handle.length > 64) return null;
  if (/^[1-9]\d{0,9}$/.test(handle)) {
    return db
      .prepare("SELECT id, uid, username, display_name, avatar_url, avatar_frame, email, role, bio FROM users WHERE uid = ? AND status = 'active' AND COALESCE(is_ai, 0) = 0")
      .get(Number(handle));
  }
  return db
    .prepare("SELECT id, uid, username, display_name, avatar_url, avatar_frame, email, role, bio FROM users WHERE LOWER(username) = LOWER(?) AND status = 'active' AND COALESCE(is_ai, 0) = 0")
    .get(handle);
}

function getFollowCounts(db, targetUserId, viewerId = null) {
  const followerCount = Number(
    db.prepare('SELECT COUNT(*) AS c FROM user_follows WHERE following_id = ?').get(targetUserId)?.c || 0,
  );
  const followingCount = Number(
    db.prepare('SELECT COUNT(*) AS c FROM user_follows WHERE follower_id = ?').get(targetUserId)?.c || 0,
  );
  const isFollowing = viewerId
    ? Boolean(
        db
          .prepare('SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ?')
          .get(viewerId, targetUserId),
      )
    : false;
  return { followerCount, followingCount, isFollowing };
}

export async function handleSocialRoutes(ctx) {
  const { req, url, path, method, db, send, auth } = ctx;

  // 1. Follow status: GET /api/users/:handle/follow-status
  const statusMatch = /^\/api\/users\/([^/]+)\/follow-status$/.exec(path);
  if (statusMatch && (method === 'GET' || method === 'HEAD')) {
    const target = resolveTargetUser(db, decodeURIComponent(statusMatch[1]));
    if (!target) throw new ApiError(404, 'user_not_found');
    const viewer = auth.currentMember(req);
    send(200, {
      targetUserId: target.id,
      username: target.username,
      ...getFollowCounts(db, target.id, viewer?.id || null),
    });
    return true;
  }

  // 2. Follow / Unfollow creator: POST | DELETE /api/users/:handle/follow
  const followMatch = /^\/api\/users\/([^/]+)\/follow$/.exec(path);
  if (followMatch && (method === 'POST' || method === 'DELETE')) {
    const user = auth.requireMember(req);
    const target = resolveTargetUser(db, decodeURIComponent(followMatch[1]));
    if (!target) throw new ApiError(404, 'user_not_found');
    if (target.id === user.id) throw new ApiError(400, 'cannot_follow_self');

    if (method === 'POST') {
      db.prepare('INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(
        user.id,
        target.id,
        new Date().toISOString(),
      );
    } else {
      db.prepare('DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?').run(user.id, target.id);
    }
    send(200, {
      ok: true,
      targetUserId: target.id,
      username: target.username,
      ...getFollowCounts(db, target.id, user.id),
    });
    return true;
  }

  // 3. List followed creators: GET /api/me/following
  if (path === '/api/me/following' && (method === 'GET' || method === 'HEAD')) {
    const user = auth.requireMember(req);
    const rows = db
      .prepare(
        `SELECT u.id, u.uid, u.username, u.display_name, u.avatar_url, u.avatar_frame, u.name_style, u.email, u.role, u.bio, f.created_at AS followed_at
         FROM user_follows f
         JOIN users u ON u.id = f.following_id
         WHERE f.follower_id = ? AND u.status = 'active'
         ORDER BY f.created_at DESC
         LIMIT 200`,
      )
      .all(user.id);
    send(200, {
      following: rows.map((r) => ({
        id: r.id,
        uid: r.uid || null,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url || gravatarAvatarUrl(r.email) || '',
        avatarFrame: r.avatar_frame || '',
        nameStyle: r.name_style || '',
        role: r.role,
        bio: r.bio || '',
        followedAt: r.followed_at,
      })),
    });
    return true;
  }

  // 4. Merged Following Feed (Followed creators' forum topics + published blog posts): GET /api/forum/following
  if (path === '/api/forum/following' && (method === 'GET' || method === 'HEAD')) {
    const user = auth.requireMember(req);
    const { offset, limit } = pageParams(url, 20);
    const followedRows = db
      .prepare('SELECT following_id FROM user_follows WHERE follower_id = ?')
      .all(user.id);
    const followedIds = followedRows.map((r) => r.following_id);
    if (followedIds.length === 0) {
      send(200, { items: [], followingCount: 0, hasMore: false });
      return true;
    }

    const ph = followedIds.map(() => '?').join(', ');
    const threadRows = db
      .prepare(
        `SELECT t.id, t.title, t.kind, t.reply_count, t.reaction_count, t.view_count, t.created_at,
                c.slug AS board_slug, c.name AS board_name,
                u.id AS author_id, u.username AS author_username, u.display_name AS author_name,
                u.avatar_url AS author_avatar, u.avatar_frame AS author_frame, u.name_style AS author_name_style, u.email AS author_email, u.role AS author_role
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         JOIN users u ON u.id = t.author_id
         WHERE t.author_id IN (${ph})
           AND t.status = 'published'
           AND c.status = 'active'
           AND c.visibility = 'public'
         ORDER BY t.created_at DESC
         LIMIT 50`,
      )
      .all(...followedIds);

    const postRows = db
      .prepare(
        `SELECT p.id, p.slug, p.title, p.excerpt, p.view_count, p.like_count, COALESCE(p.published_at, p.created_at) AS pub_at,
                u.id AS author_id, u.username AS author_username, u.display_name AS author_name,
                u.avatar_url AS author_avatar, u.avatar_frame AS author_frame, u.name_style AS author_name_style, u.email AS author_email, u.role AS author_role
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.author_id IN (${ph})
           AND p.status = 'published'
           AND COALESCE(p.access_password_hash, '') = ''
         ORDER BY pub_at DESC
         LIMIT 30`,
      )
      .all(...followedIds);

    const merged = [
      ...threadRows.map((t) => ({
        itemType: 'thread',
        id: t.id,
        title: t.title,
        url: `/t/${encodeURIComponent(t.id)}`,
        boardSlug: t.board_slug,
        boardName: t.board_name,
        kind: t.kind || 'discussion',
        excerpt: '',
        replyCount: Number(t.reply_count || 0),
        viewCount: Number(t.view_count || 0),
        createdAt: t.created_at,
        author: {
          id: t.author_id,
          username: t.author_username,
          displayName: t.author_name,
          avatarUrl: t.author_avatar || gravatarAvatarUrl(t.author_email) || '',
          avatarFrame: t.author_frame || '',
          nameStyle: t.author_name_style || '',
          role: t.author_role,
        },
      })),
      ...postRows.map((p) => ({
        itemType: 'post',
        id: p.id,
        title: p.title,
        url: `/posts/${encodeURIComponent(p.slug)}`,
        boardSlug: '',
        boardName: '',
        kind: 'article',
        excerpt: String(p.excerpt || '').slice(0, 180),
        replyCount: 0,
        viewCount: Number(p.view_count || 0),
        createdAt: p.pub_at,
        author: {
          id: p.author_id,
          username: p.author_username,
          displayName: p.author_name,
          avatarUrl: p.author_avatar || gravatarAvatarUrl(p.author_email) || '',
          avatarFrame: p.author_frame || '',
          nameStyle: p.author_name_style || '',
          role: p.author_role,
        },
      })),
    ].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const slice = merged.slice(offset, offset + limit);
    send(200, {
      items: slice,
      followingCount: followedIds.length,
      total: merged.length,
      hasMore: offset + limit < merged.length,
    });
    return true;
  }

  return false;
}
