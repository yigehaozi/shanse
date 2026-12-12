import { randomBytes } from 'node:crypto';
import {
  STAFF_ROLES,
  can,
  checkAuthLockout,
  clearAuthLockout,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashPassword,
  hashRecoveryCode,
  recordAuthFailure,
  totpOtpAuthUrl,
  verifyPassword,
  verifyTotpToken,
} from '../auth.mjs';
import {
  ApiError,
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
import { MAX_UPLOAD_BYTES, formatMediaRow, parseMultipart, saveUploadedImage } from '../media.mjs';
import { classifyUidVanity } from '../uid.mjs';

const BASE = '/api/admin';

export function formatUser(row, db = null) {
  if (!row) return null;
  const uidMeta =
    db && row.uid != null
      ? classifyUidVanity(db, row.uid)
      : { uid: row.uid != null ? Number(row.uid) : null, isVanityUid: false, uidLabel: '' };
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
    bio: row.bio,
    role: row.role,
    status: row.status,
    totpEnabled: Boolean(row.totp_enabled),
    emailVerifiedAt: row.email_verified_at || null,
    circleQuota: Number(row.circle_quota ?? 1),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

export async function handleAdminAuthRoutes(ctx) {
  const { req, res, path, method, db, config, send, rateLimit, auth, ip } = ctx;

  // GET /api/admin/session
  if (method === 'GET' && path === `${BASE}/session`) {
    const user = auth.currentUser(req, 'admin');
    send(200, { authenticated: Boolean(user), user: formatUser(user, db) });
    return true;
  }

  // POST /api/admin/login
  if (method === 'POST' && path === `${BASE}/login`) {
    rateLimit(req, 'login');
    const input = await readJsonBody(req, 16384);
    fields(input, ['username', 'password', 'totpCode'], ['password']);
    if (typeof input.password !== 'string' || input.password.length < 1 || input.password.length > 1024) invalid();

    const identKey =
      typeof input.username === 'string' && input.username.trim()
        ? input.username.trim().toLowerCase()
        : '__default_admin__';
    const lockKeys = [`admin:ip:${ip}`, `admin:ident:${identKey}`];
    const lock = checkAuthLockout(db, lockKeys);
    if (lock.locked) {
      throw new ApiError(423, 'account_locked', { retryAfterSec: Math.ceil(lock.retryAfterMs / 1000) });
    }

    let user = null;
    if (typeof input.username === 'string' && input.username.trim()) {
      user = db
        .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
        .get(input.username.trim());
    } else {
      user = db
        .prepare("SELECT * FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at ASC LIMIT 1")
        .get();
    }

    if (
      !user ||
      !STAFF_ROLES.includes(user.role) ||
      user.status !== 'active' ||
      !(await verifyPassword(input.password, user.password_hash))
    ) {
      recordAuthFailure(db, lockKeys);
      throw new ApiError(401, 'unauthorized');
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
            action: 'auth.recovery_code_used',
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
    auth.createSession(req, res, user, rawToken, 'admin');
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), user.id);
    writeAuditLog(db, { user, action: 'auth.login', targetType: 'user', targetId: user.id, ip });
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    send(200, { authenticated: true, user: formatUser(fresh, db) });
    return true;
  }

  // POST /api/admin/logout
  if (method === 'POST' && path === `${BASE}/logout`) {
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const user = auth.currentUser(req, 'admin');
    auth.destroyCurrentSession(req, res, 'admin');
    if (user) writeAuditLog(db, { user, action: 'auth.logout', targetType: 'user', targetId: user.id, ip });
    send(200, { authenticated: false });
    return true;
  }

  // Authenticated profile endpoints below
  if (!path.startsWith(`${BASE}/profile`)) return false;
  const user = auth.requireAuth(req, 'admin');

  // POST /api/admin/profile/community-session (one-way mint member session cookie for signed-in staff)
  if (method === 'POST' && path === `${BASE}/profile/community-session`) {
    if (!can(user, 'dashboard:view')) throw new ApiError(403, 'forbidden');
    if ((req.headers['content-type'] || '').includes('application/json')) {
      const input = await readJsonBody(req, 4096);
      fields(input, []);
    }
    const rawToken = randomBytes(32).toString('hex');
    auth.createSession(req, res, user, rawToken, 'member');
    writeAuditLog(db, { user, action: 'auth.mint_community_session', targetType: 'user', targetId: user.id, ip });
    send(200, { ok: true, user: formatUser(user) });
    return true;
  }

  // GET /api/admin/profile
  if (method === 'GET' && path === `${BASE}/profile`) {
    send(200, { user: formatUser(user, db) });
    return true;
  }

  // PATCH /api/admin/profile (update profile info)
  if (method === 'PATCH' && path === `${BASE}/profile`) {
    const input = await readJsonBody(req, 16384);
    fields(input, ['displayName', 'email', 'avatarUrl', 'bio'], []);
    const displayName = 'displayName' in input ? text(input.displayName, 48) : user.display_name;
    const addr = 'email' in input ? email(input.email) : user.email;
    if (addr && db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?').get(addr, user.id)) {
      throw new ApiError(409, 'email_taken');
    }
    const avatar = 'avatarUrl' in input ? safeUrl(input.avatarUrl, { allowRelative: true, max: 512 }) : user.avatar_url;
    const bio = 'bio' in input ? text(input.bio, 400, { allowEmpty: true }) : user.bio;
    const now = new Date().toISOString();
    db.prepare(
      'UPDATE users SET display_name = ?, email = ?, avatar_url = ?, bio = ?, updated_at = ? WHERE id = ?',
    ).run(displayName, addr, avatar, bio, now, user.id);
    writeAuditLog(db, { user, action: 'profile.update', targetType: 'user', targetId: user.id, ip });
    send(200, { user: formatUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id), db) });
    return true;
  }

  // POST /api/admin/profile/avatar (upload & bind avatar for any authenticated role)
  if (method === 'POST' && path === `${BASE}/profile/avatar`) {
    const contentType = req.headers['content-type'] || '';
    if (!/^multipart\/form-data/i.test(contentType)) throw new ApiError(415, 'invalid_input');
    const raw = await readRawBody(req, MAX_UPLOAD_BYTES + 65536);
    const { files } = parseMultipart(raw, contentType);
    const file = files[0];
    if (!file) throw new ApiError(400, 'invalid_file');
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
    writeAuditLog(db, {
      user,
      action: 'profile.avatar_upload',
      targetType: 'user',
      targetId: user.id,
      detail: { mediaId: saved.id, url: saved.url, sizeBytes: saved.size_bytes },
      ip,
    });
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    send(200, { user: formatUser(fresh, db), media: formatMediaRow(saved, db) });
    return true;
  }

  // POST /api/admin/profile/password
  if (method === 'POST' && path === `${BASE}/profile/password`) {
    const input = await readJsonBody(req, 16384);
    fields(input, ['currentPassword', 'newPassword', 'revokeOthers'], ['currentPassword', 'newPassword']);
    if (
      typeof input.currentPassword !== 'string' ||
      typeof input.newPassword !== 'string' ||
      input.newPassword.length < 8 ||
      input.newPassword.length > 256
    ) {
      invalid('weak_password');
    }
    if (!(await verifyPassword(input.currentPassword, user.password_hash))) {
      throw new ApiError(401, 'invalid_password');
    }
    const nextHash = await hashPassword(input.newPassword);
    const revokeOthers = input.revokeOthers !== false;
    const nextVersion = revokeOthers ? Number(user.token_version || 1) + 1 : Number(user.token_version || 1);
    db.prepare('UPDATE users SET password_hash = ?, token_version = ?, updated_at = ? WHERE id = ?').run(
      nextHash,
      nextVersion,
      new Date().toISOString(),
      user.id,
    );
    if (revokeOthers) {
      const currentHash = auth.currentTokenHash(req, 'admin');
      if (currentHash) {
        db.prepare('UPDATE sessions SET token_version = ? WHERE token_hash = ?').run(nextVersion, currentHash);
      }
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(user.id, currentHash || '');
    }
    writeAuditLog(db, { user, action: 'profile.password_changed', targetType: 'user', targetId: user.id, ip });
    send(200, { updated: true });
    return true;
  }

  // POST /api/admin/profile/2fa/setup
  if (method === 'POST' && path === `${BASE}/profile/2fa/setup`) {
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

  // POST /api/admin/profile/2fa/enable
  if (method === 'POST' && path === `${BASE}/profile/2fa/enable`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['code']);
    const secret = decryptSecret(user.totp_secret_enc, config.encryptionSecret);
    if (!secret) throw new ApiError(400, 'totp_not_initialized');
    if (!verifyTotpToken(secret, input.code)) throw new ApiError(400, 'invalid_totp');
    const recoveryCodes = generateRecoveryCodes(8);
    const hashes = recoveryCodes.map(hashRecoveryCode);
    db.prepare(
      'UPDATE users SET totp_enabled = 1, recovery_codes_json = ?, updated_at = ? WHERE id = ?',
    ).run(JSON.stringify(hashes), new Date().toISOString(), user.id);
    writeAuditLog(db, { user, action: 'profile.2fa_enabled', targetType: 'user', targetId: user.id, ip });
    send(200, { enabled: true, recoveryCodes });
    return true;
  }

  // POST /api/admin/profile/2fa/disable
  if (method === 'POST' && path === `${BASE}/profile/2fa/disable`) {
    const input = await readJsonBody(req, 4096);
    fields(input, ['password']);
    if (!(await verifyPassword(String(input.password || ''), user.password_hash))) {
      throw new ApiError(401, 'invalid_password');
    }
    db.prepare(
      "UPDATE users SET totp_enabled = 0, totp_secret_enc = '', recovery_codes_json = '[]', updated_at = ? WHERE id = ?",
    ).run(new Date().toISOString(), user.id);
    writeAuditLog(db, { user, action: 'profile.2fa_disabled', targetType: 'user', targetId: user.id, ip });
    send(200, { enabled: false });
    return true;
  }

  // GET /api/admin/profile/sessions
  if (method === 'GET' && path === `${BASE}/profile/sessions`) {
    const currentHash = auth.currentTokenHash(req);
    const rows = db
      .prepare(
        `SELECT id, token_hash, ip, user_agent, created_at, last_seen_at, expires_at
         FROM sessions WHERE user_id = ? AND expires_at > ?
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

  // DELETE /api/admin/profile/sessions/:id
  const sessMatch = /^\/api\/admin\/profile\/sessions\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && sessMatch) {
    const input = await readJsonBody(req, 4096);
    fields(input, []);
    const targetId = decodeURIComponent(sessMatch[1]);
    if (targetId === 'others') {
      const currentHash = auth.currentTokenHash(req);
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(user.id, currentHash || '');
    } else {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND (id = ? OR substr(token_hash, 1, 12) = ?)').run(
        user.id,
        targetId,
        targetId,
      );
    }
    writeAuditLog(db, {
      user,
      action: 'profile.session_revoked',
      targetType: 'session',
      targetId,
      ip,
    });
    send(200, { revoked: true });
    return true;
  }

  return false;
}
