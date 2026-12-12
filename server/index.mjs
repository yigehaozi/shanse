import { createSiteServer } from './app.mjs';

const port = Number(process.env.GUESTBOOK_PORT || process.env.SITE_PORT || 8788);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid GUESTBOOK_PORT.');

const server = createSiteServer({
  dbPath: process.env.SITE_DB_PATH || process.env.GUESTBOOK_DB_PATH || 'data/guestbook.sqlite',
  uploadsDir: process.env.UPLOADS_DIR || 'data/uploads',
  distDir: process.env.DIST_DIR || 'dist',
  siteUrl: process.env.SITE_URL || 'https://example.com',
  siteSecret: process.env.SITE_SECRET || '',
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  passwordHash: process.env.GUESTBOOK_PASSWORD_HASH,
  allowedOrigins: (
    process.env.GUESTBOOK_ALLOWED_ORIGINS ||
    'https://example.com,http://127.0.0.1:5173,http://localhost:5173'
  )
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  production: process.env.NODE_ENV === 'production',
  trustLoopbackProxy: process.env.GUESTBOOK_TRUST_LOOPBACK_PROXY === 'true',
  gravatarApiKey: process.env.GRAVATAR_API_KEY,
});

server.listen(port, '127.0.0.1', () => console.log(`Shanse Site API listening on 127.0.0.1:${port}`));

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  server.closeIdleConnections?.();
  const forceTimer = setTimeout(() => {
    server.closeAllConnections?.();
  }, 5000);
  forceTimer.unref();
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, shutdown);
