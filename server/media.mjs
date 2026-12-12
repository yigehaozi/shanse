import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { ApiError } from './http-utils.mjs';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Inspects file magic bytes to allow ONLY safe raster image formats:
 * PNG, JPEG, WebP, GIF, AVIF. Explicitly rejects SVG/HTML/XML/scripts.
 */
export function detectSafeImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.length >= 24 ? buf.readUInt32BE(16) : null;
    const height = buf.length >= 24 ? buf.readUInt32BE(20) : null;
    return { mime: 'image/png', ext: '.png', width, height };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    const dims = parseJpegDimensions(buf);
    return { mime: 'image/jpeg', ext: '.jpg', width: dims?.width ?? null, height: dims?.height ?? null };
  }

  // GIF: GIF87a / GIF89a
  const gifSig = buf.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    const width = buf.length >= 10 ? buf.readUInt16LE(6) : null;
    const height = buf.length >= 10 ? buf.readUInt16LE(8) : null;
    return { mime: 'image/gif', ext: '.gif', width, height };
  }

  // WebP: RIFF .... WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const dims = parseWebpDimensions(buf);
    return { mime: 'image/webp', ext: '.webp', width: dims?.width ?? null, height: dims?.height ?? null };
  }

  // AVIF: ISO BMFF ftyp box containing avif/avis brand
  if (buf.length >= 16 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const boxSize = Math.min(buf.readUInt32BE(0), buf.length, 64);
    const brands = buf.subarray(8, boxSize).toString('ascii');
    if (brands.includes('avif') || brands.includes('avis')) {
      return { mime: 'image/avif', ext: '.avif', width: null, height: null };
    }
  }

  return null;
}

function parseJpegDimensions(buf) {
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0x01) continue;
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > buf.length) break;
    const length = buf.readUInt16BE(offset);
    if (length < 2 || offset + length > buf.length) break;
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      return {
        height: buf.readUInt16BE(offset + 3),
        width: buf.readUInt16BE(offset + 5),
      };
    }
    offset += length;
  }
  return null;
}

function parseWebpDimensions(buf) {
  if (buf.length < 30) return null;
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === 'VP8 ' && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

/**
 * Pure-Node multipart/form-data parser supporting single file upload + simple fields.
 */
export function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  if (!match) throw new ApiError(400, 'invalid_input');
  const boundary = match[1] || match[2];
  const delim = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from('\r\n\r\n');
  const fields = {};
  const files = [];

  let pos = buffer.indexOf(delim);
  if (pos === -1) throw new ApiError(400, 'invalid_input');

  while (pos !== -1) {
    pos += delim.length;
    if (buffer[pos] === 0x2d && buffer[pos + 1] === 0x2d) break; // -- closing boundary
    if (buffer[pos] === 0x0d && buffer[pos + 1] === 0x0a) pos += 2;
    const nextPos = buffer.indexOf(delim, pos);
    if (nextPos === -1) break;
    const partEnd =
      buffer[nextPos - 2] === 0x0d && buffer[nextPos - 1] === 0x0a ? nextPos - 2 : nextPos;
    const headerEnd = buffer.indexOf(headerSep, pos);
    if (headerEnd === -1 || headerEnd > partEnd) {
      pos = nextPos;
      continue;
    }

    const headerStr = buffer.subarray(pos, headerEnd).toString('utf8');
    const bodyBuf = buffer.subarray(headerEnd + 4, partEnd);
    const dispLine = headerStr
      .split('\r\n')
      .find((line) => line.toLowerCase().startsWith('content-disposition:'));
    if (dispLine) {
      const nameMatch = /\bname="([^"]+)"/i.exec(dispLine);
      const fileMatch = /\bfilename="([^"]*)"/i.exec(dispLine);
      const fieldName = nameMatch?.[1] || '';
      if (fileMatch) {
        const rawFilename = basename(fileMatch[1] || 'upload').replace(/[\0\r\n]/g, '');
        files.push({ fieldName, filename: rawFilename, buffer: bodyBuf });
      } else if (fieldName) {
        fields[fieldName] = bodyBuf.toString('utf8');
      }
    }
    pos = nextPos;
  }

  return { fields, files };
}

export function saveUploadedImage({ uploadsDir, buffer, originalFilename, alt = '', uploaderId, db }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new ApiError(400, 'invalid_file');
  }
  const detected = detectSafeImage(buffer);
  if (!detected) {
    throw new ApiError(400, 'unsupported_media_type');
  }

  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const id = randomUUID();
  const storageKey = `${yyyy}/${mm}/${id}${detected.ext}`;
  const fullPath = resolve(uploadsDir, storageKey);
  const safeRoot = resolve(uploadsDir);
  if (!fullPath.startsWith(`${safeRoot}/`) && fullPath !== safeRoot) {
    throw new ApiError(400, 'invalid_input');
  }

  mkdirSync(dirname(fullPath), { recursive: true, mode: 0o755 });
  writeFileSync(fullPath, buffer, { mode: 0o644 });

  const cleanName =
    basename(originalFilename || `image${detected.ext}`)
      .replace(/[^\w.\-\u4E00-\u9FFF ]+/g, '_')
      .slice(0, 120) || `image${detected.ext}`;
  const url = `/uploads/${storageKey}`;
  const createdAt = now.toISOString();

  db.prepare(
    `INSERT INTO media (id, filename, storage_key, url, mime_type, size_bytes, width, height, alt, uploader_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    cleanName,
    storageKey,
    url,
    detected.mime,
    buffer.length,
    detected.width,
    detected.height,
    String(alt || '').trim().slice(0, 240),
    uploaderId ?? null,
    createdAt,
  );

  return db.prepare('SELECT * FROM media WHERE id = ?').get(id);
}

export function deleteStoredMedia(uploadsDir, storageKey) {
  const safeRoot = resolve(uploadsDir);
  const fullPath = resolve(uploadsDir, storageKey);
  if (!fullPath.startsWith(`${safeRoot}/`)) return;
  try {
    if (existsSync(fullPath)) unlinkSync(fullPath);
  } catch {
    /* ignore missing file */
  }
}

const EXT_TO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

export function serveUploadFile(uploadsDir, relPath, res, headOnly = false) {
  if (!/^\d{4}\/\d{2}\/[a-f0-9-]+\.(png|jpg|jpeg|webp|gif|avif)$/i.test(relPath)) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(headOnly ? undefined : JSON.stringify({ error: 'not_found' }));
    return;
  }
  const safeRoot = resolve(uploadsDir);
  const fullPath = resolve(uploadsDir, relPath);
  if (!fullPath.startsWith(`${safeRoot}/`) || !existsSync(fullPath)) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(headOnly ? undefined : JSON.stringify({ error: 'not_found' }));
    return;
  }
  const stats = statSync(fullPath);
  const mime = EXT_TO_MIME[extname(fullPath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': String(stats.size),
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  if (headOnly) {
    res.end();
    return;
  }
  createReadStream(fullPath).pipe(res);
}

export function countMediaReferences(db, url, mediaId = null) {
  if (!url && !mediaId) return 0;
  let total = 0;
  if (url) {
    const pattern = `%${url.replace(/[\\%_]/g, '\\$&')}%`;
    const postHits = db
      .prepare(
        "SELECT COUNT(*) AS c FROM posts WHERE cover_url = ? OR content_md LIKE ? ESCAPE '\\'",
      )
      .get(url, pattern).c;
    const pageHits = db
      .prepare("SELECT COUNT(*) AS c FROM pages WHERE content_md LIKE ? ESCAPE '\\'")
      .get(pattern).c;
    const userHits = db.prepare('SELECT COUNT(*) AS c FROM users WHERE avatar_url = ?').get(url).c;
    const seriesHits = db.prepare('SELECT COUNT(*) AS c FROM series WHERE cover_url = ?').get(url).c;
    const pulseHits = db
      .prepare("SELECT COUNT(*) AS c FROM pulse_notes WHERE content_md LIKE ? ESCAPE '\\' OR images_json LIKE ? ESCAPE '\\'")
      .get(pattern, pattern).c;
    const linkHits = db.prepare('SELECT COUNT(*) AS c FROM friend_links WHERE logo_url = ?').get(url).c;
    const circleHits = db
      .prepare('SELECT COUNT(*) AS c FROM circles WHERE avatar_url = ? OR banner_url = ?')
      .get(url, url).c;
    const threadHits = db
      .prepare(
        "SELECT COUNT(*) AS c FROM circle_threads WHERE status != 'deleted' AND (content_md LIKE ? ESCAPE '\\' OR images_json LIKE ? ESCAPE '\\')",
      )
      .get(pattern, pattern).c;
    const replyHits = db
      .prepare(
        "SELECT COUNT(*) AS c FROM circle_replies WHERE status != 'deleted' AND (body_md LIKE ? ESCAPE '\\' OR images_json LIKE ? ESCAPE '\\')",
      )
      .get(pattern, pattern).c;
    total += postHits + pageHits + userHits + seriesHits + pulseHits + linkHits + circleHits + threadHits + replyHits;
  }
  const attachHits = mediaId
    ? db.prepare('SELECT COUNT(*) AS c FROM circle_attachments WHERE media_id = ?').get(mediaId).c
    : url
      ? db
          .prepare(
            'SELECT COUNT(*) AS c FROM circle_attachments ca JOIN media m ON m.id = ca.media_id WHERE m.url = ?',
          )
          .get(url).c
      : 0;
  return total + attachHits;
}

export function formatMediaRow(row, db) {
  return {
    id: row.id,
    filename: row.filename,
    storageKey: row.storage_key,
    url: row.url,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    width: row.width,
    height: row.height,
    alt: row.alt,
    uploaderId: row.uploader_id,
    createdAt: row.created_at,
    refCount: db ? countMediaReferences(db, row.url, row.id) : 0,
  };
}
