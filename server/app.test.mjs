import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { mkdtemp, rm, stat, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { createGuestbookServer } from './app.mjs';
import { hashPassword, verifyPassword } from './auth.mjs';

const PASSWORD = 'test-only-password-not-a-real-credential';
const ORIGIN = 'http://127.0.0.1:5173';
const passwordHash = await hashPassword(PASSWORD);
const nativeFetch = globalThis.fetch;
const execute = promisify(execFile);
const sample = (overrides = {}) => ({ name: '访客', email: 'visitor@example.test', body: '你好，路过留个脚印。', seed: randomUUID(), requestId: randomUUID(), ...overrides });

async function fixture(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'guestbook-test-'));
  const dbPath = join(dir, 'guestbook.sqlite');
  const server = createGuestbookServer({ dbPath, passwordHash, allowedOrigins: [ORIGIN], ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((done, reject) => server.close((error) => error ? reject(error) : done()));
    await rm(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api/guestbook`;
  async function request(path, { method = 'GET', json, cookie, origin = ORIGIN, headers = {}, raw } = {}) {
    const response = await nativeFetch(`${base}${path}`, {
      method,
      headers: { ...(origin ? { Origin: origin } : {}), ...(json !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: raw ?? (json === undefined ? undefined : JSON.stringify(json)),
    });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie'), headers: response.headers };
  }
  async function login() {
    const result = await request('/admin/login', { method: 'POST', json: { password: PASSWORD } });
    assert.equal(result.status, 200);
    return result.cookie.split(';')[0];
  }
  async function pausePatch(path, json, cookie) {
    const received = once(server, 'request');
    const pending = httpRequest(`${base}${path}`, {
      method: 'PATCH', headers: { Origin: ORIGIN, Cookie: cookie, 'Content-Type': 'application/json' },
    });
    t.after(() => pending.destroy());
    const response = new Promise((resolveResponse, reject) => {
      pending.on('error', reject);
      pending.on('response', async (incoming) => {
        let raw = '';
        for await (const chunk of incoming) raw += chunk;
        resolveResponse({ status: incoming.statusCode, data: JSON.parse(raw) });
      });
    });
    pending.flushHeaders();
    // The server handler has started and is awaiting this request's body.
    await received;
    return () => { pending.end(JSON.stringify(json)); return response; };
  }
  return { request, login, dbPath, pausePatch };
}

test('scrypt credentials reject wrong passwords and invalid configuration', async () => {
  assert.equal(await verifyPassword(PASSWORD, passwordHash), true);
  assert.equal(await verifyPassword('wrong', passwordHash), false);
  assert.throws(() => createGuestbookServer({ passwordHash: 'plain-password' }), /valid scrypt/);
  assert.throws(() => createGuestbookServer({ passwordHash, allowedOrigins: ['https://example.com/path'] }), /exact HTTP/);
});

test('admin authorization, CSRF origin, cookie attributes, logout and expiry', async (t) => {
  const { request, dbPath } = await fixture(t, { production: true });
  assert.deepEqual((await request('/admin/session')).data, { authenticated: false });
  for (const path of ['/admin/messages', '/admin/words']) assert.equal((await request(path)).status, 401);
  for (const origin of [null, 'https://attacker.example', `${ORIGIN}.attacker.example`]) {
    const result = await request('/admin/login', { method: 'POST', json: { password: PASSWORD }, origin });
    assert.equal(result.status, 403);
    assert.equal(result.data.error, 'origin_denied');
  }
  assert.equal((await request('/admin/login', { method: 'POST', json: { password: 'wrong' } })).status, 401);
  const logged = await request('/admin/login', { method: 'POST', json: { password: PASSWORD } });
  assert.match(logged.cookie, /HttpOnly/);
  assert.match(logged.cookie, /SameSite=Strict/);
  assert.match(logged.cookie, /Secure/);
  assert.match(logged.cookie, /Max-Age=86400/);
  const cookie = logged.cookie.split(';')[0];
  assert.equal((await request('/admin/session', { cookie })).data.authenticated, true);
  const db = new DatabaseSync(dbPath);
  const stored = db.prepare('SELECT * FROM sessions').get();
  assert.notEqual(stored.token_hash, cookie.split('=')[1]);
  assert.equal(stored.token_hash, createHash('sha256').update(cookie.split('=')[1]).digest('hex'));
  assert.equal((await request('/admin/logout', { method: 'POST', json: {}, cookie, origin: 'https://attacker.example' })).status, 403);
  assert.equal((await request('/admin/session', { cookie })).data.authenticated, true);
  const logout = await request('/admin/logout', { method: 'POST', json: {}, cookie });
  assert.equal(logout.data.authenticated, false);
  assert.match(logout.cookie, /Max-Age=0/);
  assert.equal((await request('/admin/session', { cookie })).data.authenticated, false);
  const relogin = await request('/admin/login', { method: 'POST', json: { password: PASSWORD } });
  db.prepare('UPDATE sessions SET expires_at = 0').run();
  db.close();
  assert.equal((await request('/admin/session', { cookie: relogin.cookie.split(';')[0] })).data.authenticated, false);
});

test('submission is pending, idempotent, cannot publish itself, and never appears publicly before approval', async (t) => {
  const { request, login } = await fixture(t);
  const message = sample();
  assert.equal((await request('/messages', { method: 'POST', json: { ...message, status: 'published' } })).status, 400);
  const first = await request('/messages', { method: 'POST', json: message });
  assert.equal(first.status, 201);
  assert.equal(first.data.status, 'pending');
  assert.deepEqual((await request('/messages', { method: 'POST', json: message })).data, first.data);
  assert.equal((await request('/messages', { method: 'POST', json: { ...message, body: 'different' } })).status, 409);
  assert.deepEqual((await request('/messages')).data, { messages: [], hasMore: false });
  assert.equal((await request(`/admin/messages/${first.data.id}`, { method: 'PATCH', json: { status: 'published' } })).status, 401);
  const cookie = await login();
  const listing = await request('/admin/messages', { cookie });
  assert.equal(listing.data.messages.length, 1);
  assert.equal(listing.data.messages[0].email, message.email);
  assert.deepEqual(listing.data.counts, { pending: 1, published: 0, rejected: 0 });
});

test('moderation transitions, edits requiring re-review, public projection and deletion', async (t) => {
  const { request, login, dbPath } = await fixture(t);
  const message = sample();
  const created = await request('/messages', { method: 'POST', json: message });
  const path = `/admin/messages/${created.data.id}`;
  const submittedAt = '2025-01-02T03:04:05.000Z';
  const db = new DatabaseSync(dbPath);
  db.prepare('UPDATE messages SET created_at = ? WHERE id = ?').run(submittedAt, created.data.id);
  db.close();
  const cookie = await login();
  const patch = (json, origin = ORIGIN) => request(path, { method: 'PATCH', json, cookie, origin });
  assert.equal((await patch({ status: 'published' }, 'https://attacker.example')).status, 403);
  const approved = await patch({ status: 'published' });
  assert.equal(approved.data.message.status, 'published');
  assert.ok(approved.data.message.publishedAt);
  const published = await request('/messages');
  assert.deepEqual(Object.keys(published.data.messages[0]).sort(), ['id', 'name', 'body', 'seed', 'avatarUrl', 'avatarFrame', 'createdAt', 'publishedAt'].sort());
  assert.equal(published.data.messages[0].createdAt, submittedAt);
  assert.notEqual(published.data.messages[0].createdAt, published.data.messages[0].publishedAt);
  assert.equal(JSON.stringify(published.data).includes(message.email), false);
  assert.match(published.data.messages[0].avatarUrl, /^https:\/\/www.gravatar.com\/avatar\/[a-f0-9]{64}\?s=96&d=404$/);
  assert.equal((await patch({ status: 'rejected' })).status, 409);
  const edited = await patch({ name: '新昵称', body: '调整后的正文' });
  assert.equal(edited.data.message.status, 'pending');
  assert.equal(edited.data.message.publishedAt, null);
  assert.equal(edited.data.message.createdAt, submittedAt);
  assert.equal((await request('/messages')).data.messages.length, 0);
  assert.equal((await patch({ status: 'rejected' })).data.message.status, 'rejected');
  assert.equal((await patch({ status: 'published' })).status, 409);
  assert.equal((await patch({ status: 'pending' })).data.message.status, 'pending');
  assert.equal((await patch({ status: 'published' })).status, 200);
  assert.equal((await request('/messages')).data.messages[0].createdAt, submittedAt);
  assert.equal((await patch({ status: 'published', name: 'bypass' })).status, 400);
  assert.equal((await patch({ status: 'other' })).status, 400);
  assert.equal((await patch('unexpected string')).status, 400);
  assert.equal((await request(path, { method: 'DELETE', json: {}, cookie })).data.deleted, true);
  assert.equal((await request('/admin/messages?status=all', { cookie })).data.messages.length, 0);
  assert.equal((await patch({ status: 'published' })).status, 404);
  assert.deepEqual((await request('/messages', { method: 'POST', json: message })).data, created.data);
  assert.equal((await request('/admin/messages?status=all', { cookie })).data.messages.length, 0);
});

test('words deduplicate case-insensitively and match current name/body without changing state', async (t) => {
  const { request, login } = await fixture(t);
  const cookie = await login();
  const add = (json) => request('/admin/words', { method: 'POST', json, cookie });
  const ad = await add({ text: ' 广告 ' });
  assert.equal(ad.status, 201);
  assert.equal(ad.data.word.text, '广告');
  const caseWord = await add({ text: 'TEST' });
  assert.equal((await add({ text: 'test' })).status, 409);
  assert.equal((await add({ text: '   ' })).status, 400);
  assert.equal((await add({ text: 'x', enabled: 'yes' })).status, 400);
  await request('/messages', { method: 'POST', json: sample({ name: 'Test', body: '有广告内容' }) });
  let listing = await request('/admin/messages', { cookie });
  assert.deepEqual(listing.data.messages[0].matches, ['广告', 'TEST']);
  assert.equal(listing.data.messages[0].status, 'pending');
  await request(`/admin/words/${ad.data.word.id}`, { method: 'PATCH', json: { enabled: false }, cookie });
  listing = await request('/admin/messages', { cookie });
  assert.deepEqual(listing.data.messages[0].matches, ['TEST']);
  assert.equal((await request(`/admin/words/${ad.data.word.id}`, { method: 'PATCH', json: { text: 'test' }, cookie })).status, 409);
  await request(`/admin/words/${caseWord.data.word.id}`, { method: 'DELETE', json: {}, cookie });
  assert.deepEqual((await request('/admin/messages', { cookie })).data.messages[0].matches, []);
  assert.equal((await request('/admin/words', { cookie })).data.words.length, 1);
});

test('delayed moderation requests validate the latest status after the body arrives', async (t) => {
  const { request, login, pausePatch } = await fixture(t);
  const cookie = await login();
  const created = await request('/messages', { method: 'POST', json: sample() });
  const path = `/admin/messages/${created.data.id}`;
  const finishApproval = await pausePatch(path, { status: 'published' }, cookie);
  const rejection = await request(path, { method: 'PATCH', json: { status: 'rejected' }, cookie });
  assert.equal(rejection.data.message.status, 'rejected');
  const lateApproval = await finishApproval();
  assert.equal(lateApproval.status, 409);
  assert.equal(lateApproval.data.error, 'conflict');
  assert.equal((await request('/admin/messages?status=rejected', { cookie })).data.messages.length, 1);
  assert.equal((await request('/messages')).data.messages.length, 0);
});

test('delayed word toggles preserve a concurrently saved rename', async (t) => {
  const { request, login, pausePatch } = await fixture(t);
  const cookie = await login();
  const created = await request('/admin/words', { method: 'POST', json: { text: '原词' }, cookie });
  const path = `/admin/words/${created.data.word.id}`;
  const finishToggle = await pausePatch(path, { enabled: false }, cookie);
  const rename = await request(path, { method: 'PATCH', json: { text: '新词' }, cookie });
  assert.equal(rename.data.word.text, '新词');
  const toggled = await finishToggle();
  assert.equal(toggled.status, 200);
  assert.deepEqual(toggled.data.word, { id: created.data.word.id, text: '新词', enabled: false });
  assert.deepEqual((await request('/admin/words', { cookie })).data.words, [toggled.data.word]);
});

test('input boundaries, JSON-only and 16KB request limit', async (t) => {
  const { request } = await fixture(t);
  for (const overrides of [{ name: '' }, { name: '😀'.repeat(33) }, { body: 'x'.repeat(1001) }, { email: 'bad' }, { email: `${'a'.repeat(250)}@example.test` }, { seed: 'not-uuid' }, { requestId: 'bad' }]) {
    assert.equal((await request('/messages', { method: 'POST', json: sample(overrides) })).status, 400);
  }
  assert.equal((await request('/messages', { method: 'POST', json: sample({ name: '😀'.repeat(32), body: '😀'.repeat(1000), email: '' }) })).status, 201);
  assert.equal((await request('/messages', { method: 'POST', json: sample(), headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await request('/messages', { method: 'POST', raw: '{bad json' })).status, 400);
  assert.equal((await request('/messages', { method: 'POST', raw: JSON.stringify({ body: 'x'.repeat(17000) }) })).status, 413);
  for (const path of ['/messages?limit=101', '/messages?offset=-1', '/messages?limit=0']) assert.equal((await request(path)).status, 400);
});

test('pagination, literal search escaping and optional email', async (t) => {
  const { request, login } = await fixture(t);
  const cookie = await login();
  for (const name of ['100%访客', '第二位']) {
    const message = sample({ name });
    delete message.email;
    const created = await request('/messages', { method: 'POST', json: message });
    await request(`/admin/messages/${created.data.id}`, { method: 'PATCH', json: { status: 'published' }, cookie });
  }
  const first = (await request('/messages?limit=1')).data;
  const second = (await request('/messages?limit=1&offset=1')).data;
  assert.equal(first.hasMore, true);
  assert.equal(second.hasMore, false);
  assert.notEqual(first.messages[0].id, second.messages[0].id);
  assert.equal(first.messages[0].avatarUrl, null);
  assert.equal((await request('/admin/messages?status=all&q=%25', { cookie })).data.messages.length, 1);
  assert.equal((await request('/admin/messages?status=all&q=%27%20OR%201%3D1', { cookie })).data.messages.length, 0);
});

test('rate limits cover login, new submissions and profile; untrusted XFF cannot bypass', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  const { request } = await fixture(t, { rateLimits: { login: [1, 60000], submit: [1, 60000], profile: [1, 60000] } });
  assert.equal((await request('/admin/login', { method: 'POST', json: { password: 'wrong' } })).status, 401);
  assert.equal((await request('/admin/login', { method: 'POST', json: { password: PASSWORD }, headers: { 'X-Forwarded-For': '192.0.2.99' } })).status, 429);
  const message = sample();
  assert.equal((await request('/messages', { method: 'POST', json: message })).status, 201);
  assert.equal((await request('/messages', { method: 'POST', json: message })).status, 201);
  assert.equal((await request('/messages', { method: 'POST', json: sample(), headers: { 'X-Forwarded-For': '192.0.2.98' } })).status, 429);
  assert.equal((await request('/profile', { method: 'POST', json: { email: 'visitor@example.test' } })).status, 200);
  assert.equal((await request('/profile', { method: 'POST', json: { email: 'visitor@example.test' } })).status, 429);
});

test('profile lookup works without a key, adds optional auth, and degrades without leaking secrets', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let outbound;
  globalThis.fetch = async (url, options) => {
    outbound = { url, options };
    return { ok: true, json: async () => ({ display_name: '公开资料昵称' }) };
  };
  const { request } = await fixture(t);
  const anonymous = await request('/profile', { method: 'POST', json: { email: ' Visitor@Example.Test ' } });
  assert.equal(anonymous.data.name, '公开资料昵称');
  assert.match(outbound.url, /^https:\/\/api.gravatar.com\/v3\/profiles\/[a-f0-9]{64}$/);
  assert.equal(outbound.options.headers.Authorization, undefined);
  assert.equal(outbound.options.redirect, 'error');
  assert.ok(outbound.options.signal instanceof AbortSignal);
  assert.match(anonymous.data.avatarUrl, new RegExp(createHash('sha256').update('visitor@example.test').digest('hex')));
  assert.equal((await request('/profile', { method: 'POST', json: { email: '' } })).status, 400);
  const withApi = await fixture(t, { gravatarApiKey: 'test-only-api-key' });
  globalThis.fetch = async (url, options) => {
    outbound = { url, options };
    return { ok: true, json: async () => ({ display_name: '真实资料昵称' }) };
  };
  const found = await withApi.request('/profile', { method: 'POST', json: { email: 'visitor@example.test' } });
  assert.equal(found.data.name, '真实资料昵称');
  assert.equal(outbound.options.headers.Authorization, 'Bearer test-only-api-key');
  assert.equal(JSON.stringify(found.data).includes('test-only-api-key'), false);
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  assert.equal((await request('/profile', { method: 'POST', json: { email: 'visitor@example.test' } })).data.name, null);
  globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });
  assert.equal((await request('/profile', { method: 'POST', json: { email: 'visitor@example.test' } })).data.name, null);
  globalThis.fetch = async () => { throw new Error('remote failure'); };
  assert.equal((await withApi.request('/profile', { method: 'POST', json: { email: 'visitor@example.test' } })).data.name, null);
});

test('setup writes private credentials, does not echo them, and never overwrites', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'guestbook-setup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const setupPath = resolve('server/setup.mjs');
  const first = await execute(process.execPath, [setupPath], { cwd: dir });
  const credentials = await readFile(join(dir, '.guestbook-admin.txt'), 'utf8');
  const env = await readFile(join(dir, '.env.guestbook'), 'utf8');
  const password = credentials.split('\n')[0].split('：')[1];
  assert.equal(first.stdout.includes(password), false);
  assert.equal(first.stderr.includes(password), false);
  assert.equal((await stat(join(dir, '.guestbook-admin.txt'))).mode & 0o777, 0o600);
  assert.equal((await stat(join(dir, '.env.guestbook'))).mode & 0o777, 0o600);
  assert.equal(await verifyPassword(password, env.match(/GUESTBOOK_PASSWORD_HASH='([^']+)'/)[1]), true);
  await assert.rejects(execute(process.execPath, [setupPath], { cwd: dir }));
  assert.equal(await readFile(join(dir, '.env.guestbook'), 'utf8'), env);
  await rm(join(dir, '.env.guestbook'));
  await writeFile(join(dir, '.guestbook-admin.txt'), 'existing credential');
  await assert.rejects(execute(process.execPath, [setupPath], { cwd: dir }));
  assert.equal(await readFile(join(dir, '.guestbook-admin.txt'), 'utf8'), 'existing credential');
});

test('SQLite state and hashed sessions survive closing and reopening the server', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'guestbook-reopen-'));
  const dbPath = join(dir, 'guestbook.sqlite');
  let server;
  t.after(async () => {
    if (server?.listening) await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  });
  async function start() {
    server = createGuestbookServer({ dbPath, passwordHash, allowedOrigins: [ORIGIN] });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return `http://127.0.0.1:${server.address().port}/api/guestbook`;
  }
  let base = await start();
  await nativeFetch(`${base}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sample()) });
  const login = await nativeFetch(`${base}/admin/login`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  await login.json();
  await new Promise((done) => server.close(done));
  base = await start();
  const response = await nativeFetch(`${base}/admin/messages`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).messages.length, 1);
  assert.equal((await stat(dbPath)).mode & 0o777, 0o600);
  const db = new DatabaseSync(dbPath);
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  db.close();
});
