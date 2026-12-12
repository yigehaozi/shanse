// Run with npm run dev active: node scripts/check-dev-stats.mjs
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transform } from 'esbuild'
import { createServer } from 'vite'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const origin = process.env.CHECK_URL || 'http://127.0.0.1:5173'
const responses = await Promise.all([fetch(`${origin}/stats.json`), fetch(`${origin}/stats.json?t=${Date.now()}`)])
const snapshots = await Promise.all(responses.map(async response => {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  return response.json()
}))
assert.deepEqual(snapshots[0], snapshots[1], 'Concurrent requests should share the same snapshot')
const stats = snapshots[0]
assert(Array.isArray(stats.countryViews) && stats.countryViews.length > 0)
assert.equal(stats.countryViews.reduce((sum, row) => sum + row.views, 0), stats.pageviews)
assert(Date.now() / 1000 - stats.updatedAt < 120, 'Development statistics must be fresh')
for (let i = 1; i < stats.countryViews.length; i++) {
  const previous = stats.countryViews[i - 1], current = stats.countryViews[i]
  assert(previous.views > current.views || (previous.views === current.views && (previous.code ?? '') <= (current.code ?? '')))
}

// 缺少授权配置时返回失败，不能静默回退到 public/stats.json 的示例数据。
const source = await readFile(new URL('./dev-stats.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { developmentStats } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
const temporary = await mkdtemp(join(tmpdir(), 'wwwss-dev-stats-check-'))
const isolated = await createServer({ root: temporary, configFile: false,
  publicDir: fileURLToPath(new URL('../public', import.meta.url)), plugins: [developmentStats({})],
  server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'silent' })
try {
  await isolated.listen()
  const address = isolated.httpServer.address()
  const response = await fetch(`http://127.0.0.1:${address.port}/stats.json`)
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'Statistics temporarily unavailable' })
} finally { await isolated.close(); await rm(temporary, { recursive: true, force: true }) }

const browser = await chromium.launch({ headless: true,
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-mock-keychain', '--password-store=basic'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.addInitScript(() => localStorage.setItem('wwwss-lang', 'zh'))
  await page.goto(origin)
  await page.locator('#observatory').scrollIntoViewIfNeeded()
  await page.waitForFunction(() => document.querySelectorAll('.ed-ledger-row').length > 0)
  const rows = await page.locator('.ed-ledger-row').count()
  assert.equal(rows, stats.countryViews.length)
  assert.equal(await page.locator('.ed-ledger-val').first().textContent(), stats.countryViews[0].views.toLocaleString('zh'))
  assert.equal(await page.getByText('地区明细暂不可用，稍后自动重试。', { exact: true }).count(), 0)
  await page.screenshot({ path: '/tmp/wwwss-development-real-stats.png' })
} finally { await browser.close() }
console.log(`PASS development statistics: ${stats.countries} regions, ${stats.pageviews} views; live browser, shared cache and failure without fixture fallback`)
