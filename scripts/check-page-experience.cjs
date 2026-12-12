// Run against npm run dev: node scripts/check-page-experience.cjs
// Uses an existing playwright-core installation and local Chrome; installs nothing.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

const origin = process.env.CHECK_URL || 'http://127.0.0.1:5173'
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const values = page => page.locator('.stats-bar b').allTextContents()
const settleValues = (page, expected) =>
  page.waitForFunction(
    expectedList =>
      JSON.stringify([...document.querySelectorAll('.stats-bar b')].map(e => e.textContent)) ===
      JSON.stringify(expectedList),
    expected,
  )

const LANG_BCP47 = {
  en: 'en',
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
  ja: 'ja',
  ko: 'ko',
  ru: 'ru',
  fr: 'fr',
  de: 'de',
  es: 'es',
  pt: 'pt',
}

async function switchLanguage(page, target) {
  const current = await page.evaluate(() => document.documentElement.lang)
  const want = LANG_BCP47[target] || target
  if (current === want) return
  await page.locator('.ed-header .ed-tools [data-lang-trigger="true"]').click()
  await page.locator(`.sw-lang-menu [role="option"][data-lang="${target}"]`).click()
  await page.waitForFunction(expectedLang => document.documentElement.lang === expectedLang, want)
}

async function run() {
  const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
    args: ['--use-mock-keychain', '--password-store=basic'],
  })
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await context.addInitScript(() => {
      localStorage.setItem('wwwss-lang', 'en')
      localStorage.setItem('wwwss-theme', 'dark')
      window.__copyMode = 'success'
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async text => {
            if (window.__copyMode === 'failure') throw new DOMException('Denied', 'NotAllowedError')
            window.__copied = text
          },
        },
      })
      const original = window.setInterval
      window.setInterval = (callback, delay, ...args) => {
        if (delay === 60000) window.__refreshStats = callback
        return original(callback, delay, ...args)
      }
    })

    const page = await context.newPage()
    const errors = []
    const hydrationWarnings = []
    const requestedUrls = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => {
      const text = msg.text()
      if (/hydration|did not match/i.test(text)) hydrationWarnings.push(text)
    })
    page.on('request', req => requestedUrls.push(req.url()))

    let payload = {
      visitors: 264,
      countries: 4,
      pageviews: 596,
      updatedAt: 1794614583,
      countryViews: [
        { code: 'US', views: 120 },
        { code: null, views: 26 },
        { code: 'CN', views: 350 },
        { code: 'JP', views: 100 },
      ],
    }
    let status = 200
    let release
    const pending = new Promise(resolve => {
      release = resolve
    })
    let hold = true
    await page.route('**/stats.json?*', async route => {
      if (hold) await pending
      await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) })
    })
    await page.route('https://analytics.example.com/**', route => route.abort())
    await page.route('**/api/guestbook/**', route => route.fulfill({ json: { messages: [], hasMore: false } }))

    await page.goto(origin)
    await page.locator('.stats-bar').scrollIntoViewIfNeeded()
    assert.deepEqual(await values(page), ['—', '—', '—'])
    hold = false
    release()
    await settleValues(page, ['264', '4', '596'])

    // 地区榜单排序（按浏览量降序）与本地化
    await page.locator('.ed-ledger-row').first().waitFor()
    const firstNames = await page.locator('.ed-ledger-name').allTextContents()
    assert.equal(firstNames[0], 'China')
    assert.equal(firstNames[1], 'United States')
    assert.equal(firstNames[2], 'Japan')
    assert.equal(firstNames[3], 'Unknown Region')

    const refresh = async () => {
      const response = page.waitForResponse(r => r.url().includes('/stats.json?'))
      await page.evaluate(() => window.__refreshStats())
      await response
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    }

    // 异常载荷容错：保持最近有效值
    for (const invalid of [
      null,
      {},
      { visitors: -1, countries: 4, pageviews: 596 },
      { visitors: 999, countries: '4', pageviews: 596 },
      { visitors: 999, countries: 1.5, pageviews: 596 },
    ]) {
      payload = invalid
      await refresh()
      assert.deepEqual(await values(page), ['264', '4', '596'])
    }
    status = 503
    await refresh()
    assert.deepEqual(await values(page), ['264', '4', '596'])
    status = 200
    payload = { visitors: 0, countries: 0, pageviews: 0, countryViews: [] }
    await refresh()
    assert.deepEqual(await values(page), ['0', '0', '0'])
    payload = {
      visitors: 264,
      countries: 4,
      pageviews: 596,
      updatedAt: 1794614600,
      countryViews: [
        { code: 'CN', views: 350 },
        { code: 'US', views: 120 },
        { code: 'JP', views: 100 },
        { code: null, views: 26 },
      ],
    }
    await refresh()
    await settleValues(page, ['264', '4', '596'])
    console.log('PASS statistics: loading, sorting, invalid tolerance, zero, recovery and count-up')

    // 3D 地球专项不变量：DPR 无双重相乘、无 COBE :root 样式污染、多次切换主题与轮询不嵌套 div
    await page.locator('.globe-stage').scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)
    const globeCheck = await page.evaluate(() => {
      const canvas = document.querySelector('.cobe-canvas')
      const slot = document.querySelector('.globe-canvas-slot')
      const cobeStyles = [...document.head.querySelectorAll('style')].filter(s =>
        s.textContent.includes('--cobe-visible-'),
      )
      if (!canvas || !slot) return { fallback: Boolean(document.querySelector('.globe-fallback')), cobeStyles: cobeStyles.length }
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      let depth = 0
      let node = canvas.parentElement
      while (node && node !== slot && depth < 20) {
        depth++
        node = node.parentElement
      }
      return {
        fallback: false,
        cobeStyles: cobeStyles.length,
        widthDelta: Math.abs(canvas.width - Math.round(rect.width * dpr)),
        wrapperDepth: depth,
      }
    })
    assert.equal(globeCheck.cobeStyles, 0, 'COBE must not inject 60fps :root anchor <style>')
    assert.equal(hydrationWarnings.length, 0, `Unexpected hydration warnings: ${hydrationWarnings.join('; ')}`)
    const geoLoadedBeforeHover = requestedUrls.some(url => url.includes('globeGeoLookup') || url.includes('vendor-globe-geo'))
    assert.equal(geoLoadedBeforeHover, false, 'globe geo polygon bundle must stay deferred until pointer hover')
    const guestbookLoadedBeforeScroll = requestedUrls.some(url => url.includes('/api/guestbook/messages'))
    assert.equal(guestbookLoadedBeforeScroll, false, 'guestbook API must not fire before approaching #guestbook')
    if (!globeCheck.fallback) {
      assert.ok(globeCheck.widthDelta <= 2, `COBE canvas width DPR mismatch: delta=${globeCheck.widthDelta}`)
      assert.ok(globeCheck.wrapperDepth <= 1, `COBE wrapper leaked: depth=${globeCheck.wrapperDepth}`)
      const box = await page.locator('.cobe-canvas').boundingBox()
      if (box) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.waitForTimeout(350)
      }
    }

    // 连续切换主题 6 次 + 刷新统计，验证 theme-color 同步且无嵌套 div 泄漏
    for (let i = 0; i < 6; i++) {
      await page.locator('.ed-header .ed-tool-icon').click()
      const sync = await page.evaluate(() => {
        const theme = document.documentElement.dataset.theme
        const metas = [...document.querySelectorAll('meta[name="theme-color"]')]
        return {
          theme,
          metaCount: metas.length,
          metaColor: metas[0]?.getAttribute('content'),
        }
      })
      assert.equal(sync.metaCount, 1)
      assert.equal(sync.metaColor, sync.theme === 'light' ? '#FCFCFA' : '#101010')
    }
    await refresh()
    if (!globeCheck.fallback) {
      const depthAfter = await page.evaluate(() => {
        const canvas = document.querySelector('.cobe-canvas')
        const slot = document.querySelector('.globe-canvas-slot')
        let depth = 0
        let node = canvas?.parentElement
        while (node && node !== slot && depth < 20) {
          depth++
          node = node.parentElement
        }
        return depth
      })
      assert.ok(depthAfter <= 1, `COBE wrapper leaked after theme/stats refresh: depth=${depthAfter}`)
    }
    console.log('PASS globe & theme-color: accurate DPR, zero :root style spam, no wrapper leak, single synced theme-color')

    // 社交分享弹窗：OG 预览图比例正确（无裁切）、社媒通道齐全、二维码存在、复制链接反馈
    await page.locator('.ps-hud-share').click()
    await page.locator('.ed-share-dialog').waitFor({ state: 'visible' })
    const shareCheck = await page.evaluate(() => {
      const dialog = document.querySelector('.ed-share-dialog')
      const img = dialog?.querySelector('.ed-share-preview img')
      const rect = img?.getBoundingClientRect()
      const qrPath = dialog?.querySelector('.ed-share-qr-frame svg path')
      const links = [...(dialog?.querySelectorAll('.ed-share-channel[href]') ?? [])].map(a => a.getAttribute('href'))
      return {
        open: Boolean(dialog?.open),
        ratio: rect && rect.height ? rect.width / rect.height : 0,
        hasQr: Boolean(qrPath && qrPath.getAttribute('d')?.length > 100),
        linkCount: links.length,
      }
    })
    assert.equal(shareCheck.open, true)
    assert.ok(Math.abs(shareCheck.ratio - 1200 / 630) < 0.08, `OG preview aspect ratio broken: ${shareCheck.ratio}`)
    assert.equal(shareCheck.hasQr, true)
    assert.equal(shareCheck.linkCount, 4)
    await page.locator('.ed-share-copy-btn').click()
    assert.equal(await page.evaluate(() => window.__copied), 'https://example.com/')
    await page.keyboard.press('Escape')
    await page.locator('.ed-share-dialog').waitFor({ state: 'hidden' })
    console.log('PASS social share dialog: OG preview ratio, 4 social channels, offline QR and copy link')

    // 域名展厅方案 B：展示 note 简介并随切换同步
    await page.locator('#collection').scrollIntoViewIfNeeded()
    const noteBefore = await page.locator('.ed-stage-note').textContent()
    assert.ok(noteBefore && noteBefore.includes('Shanse'))
    await page.locator('.ed-exhibit-trigger').nth(1).click()
    const noteSecond = await page.locator('.ed-stage-note').textContent()
    assert.notEqual(noteSecond, noteBefore)
    await page.locator('.ed-stage-actions .ed-btn-solid').click()
    assert.equal(await page.evaluate(() => window.__copied), '01.EXAMPLE')
    await page.locator('.copy-toast[role=status]').waitFor()
    console.log('PASS domains exhibit: curated note displayed and synced on selection + copy')

    // 剪贴板成功 / 失败手动复制回退 / Escape 关闭
    await page.locator('.ed-footer-contacts button').first().click()
    assert.equal(await page.evaluate(() => window.__copied), 'hello@example.com')
    await page.evaluate(() => {
      window.__copyMode = 'failure'
    })
    await page.locator('.ed-footer-contacts button').nth(1).click()
    await page.locator('.copy-toast-error [role=alert]').waitFor()
    assert.equal(await page.locator('.copy-toast input').inputValue(), 'shanse-demo')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.copy-toast').count(), 0)
    console.log('PASS clipboard: success, failure fallback and Escape dismiss')

    // 多语言 × 双主题 × 多视口零横向溢出 + 减少动效
    for (const language of ['en', 'zh', 'ja', 'ko', 'ru']) {
      await switchLanguage(page, language)
      for (const theme of ['dark', 'light']) {
        await page.evaluate(val => {
          document.documentElement.dataset.theme = val
        }, theme)
        for (const width of [320, 390, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 844 })
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
          assert.equal(overflow, false, `Horizontal overflow at ${language}/${theme}/${width}`)
        }
      }
    }

    await page.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await page.locator('.wordmark-shine').evaluate(e => getComputedStyle(e).display), 'none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })

    assert.deepEqual(errors, [])
    console.log('PASS responsive layout, reduced motion and zero runtime page errors')
    await context.close()
  } finally {
    await browser.close()
  }
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
