import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { hashPassword } from './auth.mjs';

const configPath = resolve('.env.guestbook');
const credentialPath = resolve('.guestbook-admin.txt');
if (existsSync(configPath) || existsSync(credentialPath)) {
  throw new Error('Guestbook configuration already exists; setup will not overwrite it.');
}
const password = randomBytes(24).toString('base64url');
const siteSecret = randomBytes(32).toString('hex');
const passwordHash = await hashPassword(password);
const contents = [
  `GUESTBOOK_PASSWORD_HASH='${passwordHash}'`,
  `SITE_SECRET='${siteSecret}'`,
  `ADMIN_USERNAME=admin`,
  `GUESTBOOK_PORT=8788`,
  `GUESTBOOK_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173,https://example.com`,
  `GUESTBOOK_DB_PATH=data/guestbook.sqlite`,
  `UPLOADS_DIR=data/uploads`,
  `SITE_URL=https://example.com`,
  '',
].join('\n');

writeFileSync(
  credentialPath,
  `留言管理登录密码：${password}\n管理员账号：admin\n仅用于本站管理，不代表任何访客身份。\n`,
  { flag: 'wx', mode: 0o600 },
);
try {
  writeFileSync(configPath, contents, { flag: 'wx', mode: 0o600 });
} catch (error) {
  unlinkSync(credentialPath);
  throw error;
}
console.log('Site configuration created. Read .guestbook-admin.txt locally for the admin credentials.');
