// npm run dev, then node scripts/check-guestbook.mjs. Uses an isolated temporary database.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createGuestbookServer } from '../server/app.mjs';
import { hashPassword } from '../server/auth.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const origin = process.env.CHECK_URL || 'http://127.0.0.1:5173';
const folder = await mkdtemp(join(tmpdir(), 'wwwss-guestbook-'));
const password = randomUUID();
const dbPath = join(folder, 'test.sqlite');
const server = createGuestbookServer({ dbPath, passwordHash: await hashPassword(password), allowedOrigins: [origin] });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const backend = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-mock-keychain', '--password-store=basic'],
});

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    localStorage.setItem('wwwss-lang', 'zh');
    localStorage.setItem('wwwss-theme', 'light');
  });
  await context.route('https://analytics.example.com/**', route => route.abort());
  await context.route('https://www.gravatar.com/**', route => route.fulfill({ status: 404, body: '' }));
  await context.route('**/api/guestbook/**', async route => {
    const response = await route.fetch({
      url: backend + new URL(route.request().url()).pathname + new URL(route.request().url()).search,
    });
    await route.fulfill({ response });
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.locator('#guestbook').scrollIntoViewIfNeeded();
  await page.getByText('留言簿还很安静，成为第一位留下足迹的访客吧。').waitFor();

  // 空提交校验 + 超限标红警示
  await page.locator('.gb-submit').click();
  await page.locator('.gb-notice.is-error').waitFor();

  await page.locator('.gb-desk [name=name]').fill('验证访客');
  await page.locator('#gb-wall-body').fill('a'.repeat(1005));
  assert.equal(await page.locator('.gb-count.is-over').count(), 1, 'over-limit count must highlight');

  // 光标插入表情
  await page.locator('#gb-wall-body').fill('前后');
  await page.locator('#gb-wall-body').press('ArrowLeft');
  await page.getByRole('button', { name: '插入表情', exact: true }).click();
  const firstEmoji = page.locator('emoji-picker').locator('button.emoji[role=menuitem]').first();
  await firstEmoji.waitFor();
  const unicode = await firstEmoji.textContent();
  await firstEmoji.click();
  await page.waitForFunction(value => document.querySelector('#gb-wall-body').value === value, `前${unicode}后`);
  assert.equal(await page.locator('#gb-wall-body').evaluate(e => document.activeElement === e), true);
  assert.equal(await page.locator('.gb-emoji-layer').count(), 0);

  // 提交失败保留草稿，使用 Ctrl/Meta+Enter 快捷键重试成功
  await page.route('**/api/guestbook/messages', route => route.fulfill({ status: 503, json: { error: 'storage_error' } }));
  await page.locator('.gb-submit').click();
  await page.locator('.gb-notice.is-error').waitFor();
  assert.equal(await page.locator('#gb-wall-body').inputValue(), `前${unicode}后`);
  await page.unroute('**/api/guestbook/messages');
  await page.locator('#gb-wall-body').focus();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter');
  await page.locator('.gb-notice:not(.is-error)').waitFor();
  assert.equal(await page.locator('#gb-wall-body').inputValue(), '');
  assert.equal(await page.locator('.gb-entry').count(), 0);

  // 管理后台审核、完整时间戳、搜索一键清空、敏感词与删除
  const admin = await context.newPage();
  admin.on('pageerror', error => errors.push(error.message));
  await admin.goto(`${origin}/admin/`);
  assert.equal(await admin.locator('script[src*="analytics.example.com"]').count(), 0);
  await admin.getByLabel('管理员密码').fill(password);
  await admin.getByRole('button', { name: '登录', exact: true }).click();
  await admin.locator('.ga-row').waitFor();

  const adminTimeText = await admin.locator('.ga-row time').first().textContent();
  assert.match(adminTimeText, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/, 'admin timestamp must include full date and seconds');

  await admin.locator('.ga-search input').fill('验证');
  await admin.locator('.ga-search-clear').click();
  assert.equal(await admin.locator('.ga-search input').inputValue(), '');

  await admin.getByRole('button', { name: '发布', exact: true }).click();
  await admin.getByText('审核状态已更新', { exact: true }).waitFor();

  await page.reload();
  await page.locator('#guestbook').scrollIntoViewIfNeeded();
  await page.locator('.gb-entry').waitFor();
  assert.equal(await page.locator('.gb-entry-body').first().textContent(), `前${unicode}后`);
  const publicData = await (await fetch(`${backend}/api/guestbook/messages`)).json();
  assert.equal('email' in publicData.messages[0], false);
  const displayedTime = await page.locator('.gb-entry time').first().textContent();
  assert.match(displayedTime, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.equal(await page.locator('.gb-entry time').first().getAttribute('datetime'), publicData.messages[0].createdAt);

  // 编辑后退回待审并删除
  await admin.getByRole('button', { name: /^已发布/ }).click();
  await admin.getByRole('button', { name: '编辑', exact: true }).click();
  await admin.locator('dialog textarea').fill('重新审核的留言');
  await admin.getByRole('button', { name: '保存', exact: true }).click();
  await admin.locator('dialog').waitFor({ state: 'hidden' });
  assert.equal((await (await fetch(`${backend}/api/guestbook/messages`)).json()).messages.length, 0);
  await admin.getByRole('button', { name: /^待审核/ }).click();
  await admin.getByRole('button', { name: '删除', exact: true }).click();
  await admin.locator('dialog').getByRole('button', { name: '删除', exact: true }).click();
  await admin.locator('dialog').waitFor({ state: 'hidden' });
  const deletedDb = new DatabaseSync(dbPath);
  assert.equal(deletedDb.prepare('SELECT count(*) n FROM messages').get().n, 0);
  deletedDb.close();

  // 敏感词管理
  await admin.getByRole('button', { name: '敏感词', exact: true }).click();
  await admin.getByRole('button', { name: '添加敏感词', exact: true }).click();
  await admin.getByLabel('词语或短语').fill('验证词');
  await admin.getByRole('button', { name: '保存', exact: true }).click();
  await admin.locator('.ga-word').waitFor();
  await admin.getByRole('button', { name: '停用', exact: true }).click();
  await admin.getByText('已停用', { exact: true }).waitFor();
  await admin.getByRole('button', { name: '删除', exact: true }).click();
  await admin.locator('dialog').getByRole('button', { name: '删除', exact: true }).click();
  await admin.locator('dialog').waitFor({ state: 'hidden' });

  // 分页加载更多
  const db = new DatabaseSync(dbPath);
  const insert = db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (let i = 0; i < 25; i++) {
    insert.run(
      randomUUID(),
      `验证访客 ${i + 1}`,
      '',
      `第 ${i + 1} 条公开测试留言。`,
      randomUUID(),
      'published',
      new Date(Date.now() - 86400000 - i * 60000).toISOString(),
      new Date(Date.now() - i * 60000).toISOString(),
    );
  }
  db.close();
  await page.reload();
  await page.locator('#guestbook').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll('.gb-entry').length === 20);
  await page.getByRole('button', { name: '加载更多', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.gb-entry').length === 25);

  // Gravatar 资料查询与手动昵称保护
  const profilePage = await context.newPage();
  let profileName = 'Public nickname';
  await profilePage.route('**/api/guestbook/profile', route =>
    route.fulfill({ json: { name: profileName, avatarUrl: 'https://www.gravatar.com/avatar/test?d=404' } }),
  );
  await profilePage.goto(origin);
  await profilePage.locator('#guestbook').scrollIntoViewIfNeeded();
  await profilePage.locator('.gb-desk [name=email]').fill('guest@example.test');
  await profilePage.waitForFunction(() => document.querySelector('.gb-desk [name=name]').value === 'Public nickname');
  await profilePage.locator('.gb-desk [name=name]').fill('My chosen name');
  profileName = 'Another public name';
  await profilePage.locator('.gb-desk [name=email]').fill('another@example.test');
  await profilePage.waitForResponse('**/api/guestbook/profile');
  assert.equal(await profilePage.locator('.gb-desk [name=name]').inputValue(), 'My chosen name');
  await profilePage.close();

  // 敏感文件拒绝访问
  for (const path of [
    '/.guestbook-admin.txt',
    '/data/guestbook.sqlite',
    '/data/guestbook.sqlite-wal',
    '/.guestbook-admin.txt?raw',
    `/@fs${fileURLToPath(new URL('../.guestbook-admin.txt', import.meta.url))}`,
  ]) {
    const response = await fetch(origin + path);
    assert.notEqual(response.status, 200, `sensitive file served: ${path}`);
  }

  assert.deepEqual(errors, []);
  console.log('PASS: embedded guestbook lifecycle, over-limit warning, shortcut submit, caret emoji, admin timestamps/clear search, words, pagination, profile and private files');

  if (process.env.RECORDER_PATH) {
    const privacy = await browser.newContext();
    const captures = [];
    await privacy.route('**/api/guestbook/**', route =>
      route.fulfill({ json: route.request().url().endsWith('/profile') ? { name: null, avatarUrl: null } : { messages: [], hasMore: false } }),
    );
    await privacy.route('https://www.gravatar.com/**', route => route.fulfill({ status: 404, body: '' }));
    await privacy.addInitScript(() => {
      window.umami = { getSession: () => ({ cache: 'isolated-test' }) };
      localStorage.setItem('wwwss-lang', 'zh');
    });
    await privacy.route('https://analytics.example.com/**', async route => {
      const url = route.request().url();
      if (url.endsWith('/recorder.js')) return route.fulfill({ contentType: 'text/javascript', body: await readFile(process.env.RECORDER_PATH, 'utf8') });
      if (url.endsWith('/recorder')) return route.fulfill({ json: { enabled: true, replayEnabled: true, sampleRate: 1, maskLevel: 'moderate' } });
      if (url.endsWith('/api/record')) {
        captures.push(route.request().postData());
        return route.fulfill({ json: {} });
      }
      return route.fulfill({ contentType: 'text/javascript', body: '' });
    });
    const testPage = await privacy.newPage();
    await testPage.goto(origin);
    await testPage.locator('#guestbook').scrollIntoViewIfNeeded();
    await testPage.locator('.gb-desk [name=name]').fill('PRIVATE_NAME_78291');
    await testPage.locator('.gb-desk [name=email]').fill('private78291@example.test');
    await testPage.locator('#gb-wall-body').fill('PRIVATE_BODY_78291');
    await testPage.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await testPage.waitForTimeout(2200);
    assert.ok(captures.some(value => value.includes('"type":2')), 'no full replay snapshot captured');
    const recorded = captures.join('');
    for (const marker of ['PRIVATE_NAME_78291', 'private78291@example.test', 'PRIVATE_BODY_78291', 'gb-wall-body']) {
      assert.equal(recorded.includes(marker), false, `replay leaked ${marker}`);
    }
    console.log('PASS: actual recorder emitted snapshots, guestbook content absent');
    await privacy.close();
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  await rm(folder, { recursive: true, force: true });
}
