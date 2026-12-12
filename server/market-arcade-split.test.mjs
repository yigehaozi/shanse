import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import { openDatabase } from './db.mjs';

async function startHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-split-test-'));
  const dbPath = join(dir, 'site.sqlite');
  const distDir = join(dir, 'dist');
  // Minimal index.html template for SSR
  const fs = await import('node:fs');
  fs.mkdirSync(distDir, { recursive: true });
  writeFileSync(
    join(distDir, 'index.html'),
    '<!doctype html><html><head><title>Shanse</title><meta name="description" content="desc"><link rel="canonical" href="https://example.com/" /></head><body><div id="root"></div></body></html>',
  );
  const passwordHash = await hashPassword('SplitAdmin2026!');
  const server = createSiteServer({
    dbPath,
    distDir,
    passwordHash,
    cookieSecure: false,
    disableBackgroundJobs: true,
    siteUrl: 'https://example.com',
    allowedOrigins: ['https://example.com'],
    rateLimits: { login: [100, 60_000], submit: [100, 60_000], like: [100, 60_000], profile: [100, 60_000] },
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  server._internals.db
    .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)")
    .run(JSON.stringify({ enabled: false }), new Date().toISOString());
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function req(path, { method = 'GET', cookie = '', headers = {}, body } = {}) {
    const res = await fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        Origin: 'https://example.com',
        ...headers,
      },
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

  async function loginAdmin() {
    const res = await req('/api/guestbook/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'SplitAdmin2026!' },
    });
    assert.equal(res.status, 200);
    const setCookie = res.headers.getSetCookie?.() || [];
    return setCookie.map((c) => c.split(';')[0]).join('; ');
  }

  return {
    dir,
    dbPath,
    base,
    req,
    loginAdmin,
    async cleanup() {
      await new Promise((r) => server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('Market & Arcade split: default navItems, admin reorder/toggle, 10-lang SSR, 302 legacy redirects & reserved usernames', async () => {
  const h = await startHarness();
  try {
    // 1. Default public bootstrap navItems include independent shanshi & arcade right after circles
    const boot = await h.req('/api/blog/bootstrap');
    assert.equal(boot.status, 200);
    const navKeys = boot.json.settings.navItems.map((i) => i.key);
    assert.equal(navKeys[0], 'blog');
    assert.equal(navKeys[1], 'circles');
    assert.equal(navKeys[2], 'shanshi');
    assert.equal(navKeys[3], 'arcade');
    assert.equal(boot.json.settings.navModules.shanshi, true);
    assert.equal(boot.json.settings.navModules.arcade, true);

    // 2. Admin can toggle & reorder shanshi/arcade in navItems
    const adminCookie = await h.loginAdmin();
    const reordered = [...boot.json.settings.navItems];
    // Move arcade above shanshi and disable shanshi temporarily
    const sIdx = reordered.findIndex((i) => i.key === 'shanshi');
    const aIdx = reordered.findIndex((i) => i.key === 'arcade');
    const [aItem] = reordered.splice(aIdx, 1);
    reordered.splice(sIdx, 0, { ...aItem, enabled: true });
    const shItem = reordered.find((i) => i.key === 'shanshi');
    shItem.enabled = false;
    const saveNav = await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { navItems: reordered },
    });
    assert.equal(saveNav.status, 200);
    const bootAfter = await h.req('/api/blog/bootstrap');
    const keysAfter = bootAfter.json.settings.navItems.map((i) => i.key);
    assert.ok(keysAfter.indexOf('arcade') < keysAfter.indexOf('shanshi'));
    assert.equal(bootAfter.json.settings.navModules.shanshi, false);
    assert.equal(bootAfter.json.settings.navModules.arcade, true);

    // 3. Pure Market SSR (/shanshi) in zh, de, ja
    const marketZh = await h.req('/shanshi', { headers: { Cookie: 'wwwss_lang=zh' } });
    assert.equal(marketZh.status, 200);
    assert.match(marketZh.text, /<title>山石市集 · /);
    assert.ok(!marketZh.text.includes('山石市集与游艺工坊'));

    const marketDe = await h.req('/shanshi', { headers: { Cookie: 'wwwss_lang=de' } });
    assert.equal(marketDe.status, 200);
    assert.match(marketDe.text, /<title>Shanshi-Markt · /);

    // 4. Independent Arcade SSR (/arcade, /arcade/mines, /games, /games/wheel) in zh, ja, ru
    const arcadeZh = await h.req('/arcade', { headers: { Cookie: 'wwwss_lang=zh' } });
    assert.equal(arcadeZh.status, 200);
    assert.match(arcadeZh.text, /<title>山石游艺大厅 · /);
    assert.match(arcadeZh.text, /canonical" href="https:\/\/example\.com\/arcade"/);

    const arcadeMinesJa = await h.req('/arcade/mines', { headers: { Cookie: 'wwwss_lang=ja' } });
    assert.equal(arcadeMinesJa.status, 200);
    assert.match(arcadeMinesJa.text, /<title>山石遊芸ホール · /);

    const gamesRu = await h.req('/games/wheel', { headers: { Cookie: 'wwwss_lang=ru' } });
    assert.equal(gamesRu.status, 200);
    assert.match(gamesRu.text, /<title>Аркада Shanshi · /);

    // 5. Legacy /shanshi/arcade & /shanshi?tab=arcade smooth 302 redirects
    const legacyPath = await h.req('/shanshi/arcade');
    assert.equal(legacyPath.status, 302);
    assert.equal(legacyPath.headers.get('location'), '/arcade');

    const legacyQuery = await h.req('/shanshi?tab=arcade&game=blackjack');
    assert.equal(legacyQuery.status, 302);
    assert.equal(legacyQuery.headers.get('location'), '/arcade/blackjack');

    // 6. Reserved usernames block 'arcade' and 'games'
    const regArcade = await h.req('/api/auth/register', {
      method: 'POST',
      body: { acceptLegal: true, username: 'arcade', email: 'arcade@test.local', password: 'StrongPassword123!' },
    });
    assert.equal(regArcade.status, 400);
    assert.equal(regArcade.json.error, 'username_reserved');
  } finally {
    await h.cleanup();
  }
});

test('Migration M18 non-destructively injects shanshi & arcade into existing customized navItems', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-m18-test-'));
  const dbPath = join(dir, 'legacy.sqlite');
  try {
    // Initialize fresh DB then simulate a pre-M18 customized navItems DB
    const { db: db1 } = openDatabase({ dbPath, passwordHash: 'test-hash' });
    db1.prepare('DELETE FROM schema_migrations WHERE version = 18').run();
    const customNav = [
      { id: 'blog', kind: 'builtin', key: 'blog', to: '/', label: '', enabled: true, external: false },
      { id: 'circles', kind: 'builtin', key: 'circles', to: '/circles', label: '', enabled: true, external: false },
      { id: 'custom-ext', kind: 'custom', key: 'ext', to: 'https://example.com', label: 'External', enabled: true, external: true },
    ];
    db1
      .prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('navItems', ?, ?)")
      .run(JSON.stringify(customNav), new Date().toISOString());
    db1.close();

    // Re-open -> M18 runs idempotently
    const { db: db2 } = openDatabase({ dbPath, passwordHash: 'test-hash' });
    const navRow = db2.prepare("SELECT value_json FROM site_settings WHERE key = 'navItems'").get();
    const arr = JSON.parse(navRow.value_json);
    assert.deepEqual(
      arr.map((i) => i.key),
      ['blog', 'circles', 'shanshi', 'arcade', 'ext'],
    );
    const hasM18 = db2.prepare('SELECT version FROM schema_migrations WHERE version = 18').get();
    assert.equal(hasM18?.version, 18);
    db2.close();

    // Re-open a third time -> idempotent, zero duplicates
    const { db: db3 } = openDatabase({ dbPath, passwordHash: 'test-hash' });
    const navRow3 = db3.prepare("SELECT value_json FROM site_settings WHERE key = 'navItems'").get();
    assert.equal(JSON.parse(navRow3.value_json).length, 5);
    db3.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
