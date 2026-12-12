import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';

test('defaultThemeSkin: bootstrap default, admin validation, persistence & SSR meta injection', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-theme-skin-'));
  const dbPath = join(dir, 'site.sqlite');
  const distDir = join(dir, 'dist');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(distDir, { recursive: true });
  writeFileSync(
    join(distDir, 'index.html'),
    `<!DOCTYPE html><html lang="zh-CN"><head><meta name="description" content="" /><link rel="canonical" href="" /><meta property="og:type" content="" /><meta property="og:url" content="" /><meta property="og:title" content="" /><meta property="og:description" content="" /><meta property="og:image" content="" /><meta name="twitter:title" content="" /><meta name="twitter:description" content="" /><meta name="twitter:image" content="" /><meta name="wwwss-default-skin" content="swiss" /><title>山色</title></head><body><div id="root"></div></body></html>`,
  );

  const passwordHash = await hashPassword('ThemePass!2026');
  const server = createSiteServer({
    dbPath,
    distDir,
    passwordHash,
    siteSecret: 'theme-skin-test-secret-0123456789abcdef',
    siteUrl: 'http://127.0.0.1',
    allowedOrigins: ['http://127.0.0.1'],
    trustProxy: false,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function api(path, { method = 'GET', body, cookie } = {}) {
    const headers = { origin: 'http://127.0.0.1' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (cookie) headers.cookie = cookie;
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* non-json */
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  try {
    // 1. Default public bootstrap returns 'swiss'
    const boot0 = await api('/api/blog/bootstrap');
    assert.equal(boot0.status, 200);
    assert.equal(boot0.json.settings.defaultThemeSkin, 'swiss');

    // 2. Login as admin
    const login = await api('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'ThemePass!2026' },
    });
    assert.equal(login.status, 200);
    const setCookie = login.headers.getSetCookie?.()?.[0] || login.headers.get('set-cookie') || '';
    const cookie = setCookie.split(';')[0];
    assert.ok(cookie);

    // 3. Invalid skin is rejected with 400
    const bad = await api('/api/admin/settings', {
      method: 'PATCH',
      cookie,
      body: { defaultThemeSkin: 'neon_cyberpunk' },
    });
    assert.equal(bad.status, 400);

    // 4. Valid update to 'minimal' persists & reflects in bootstrap
    const okMinimal = await api('/api/admin/settings', {
      method: 'PATCH',
      cookie,
      body: { defaultThemeSkin: 'minimal' },
    });
    assert.equal(okMinimal.status, 200);
    assert.equal(okMinimal.json.settings.defaultThemeSkin, 'minimal');

    const boot1 = await api('/api/blog/bootstrap');
    assert.equal(boot1.json.settings.defaultThemeSkin, 'minimal');

    // 5. Valid update to 'paper' reflects in live SSR HTML meta tag
    const okPaper = await api('/api/admin/settings', {
      method: 'PATCH',
      cookie,
      body: { defaultThemeSkin: 'paper' },
    });
    assert.equal(okPaper.status, 200);
    assert.equal(okPaper.json.settings.defaultThemeSkin, 'paper');

    const htmlRes = await api('/');
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.text, /<meta name="wwwss-default-skin" content="paper" \/>/);

    // 6. Configurable contactEmail & contactWechat persist & allow empty hide
    assert.equal(boot0.json.settings.contactEmail, '');
    assert.equal(boot0.json.settings.contactWechat, '');
    const okContacts = await api('/api/admin/settings', {
      method: 'PATCH',
      cookie,
      body: { contactEmail: 'hello@example.com', contactWechat: '' },
    });
    assert.equal(okContacts.status, 200);
    assert.equal(okContacts.json.settings.contactEmail, 'hello@example.com');
    assert.equal(okContacts.json.settings.contactWechat, '');
    const boot2 = await api('/api/blog/bootstrap');
    assert.equal(boot2.json.settings.contactEmail, 'hello@example.com');
    assert.equal(boot2.json.settings.contactWechat, '');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});
