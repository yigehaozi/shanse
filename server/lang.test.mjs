import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openDatabase } from './db.mjs';
import { createSsrService } from './ssr.mjs';
import { renderGeoBlockedHtml } from './geo-html.mjs';
import {
  detectRequestLanguage,
  parseAcceptLanguage,
  parseCookieLang,
  resolveLanguageTag,
} from './lang.mjs';

test('resolveLanguageTag, parseAcceptLanguage & parseCookieLang handle all 10 locales and weights', () => {
  assert.equal(resolveLanguageTag('zh-CN'), 'zh');
  assert.equal(resolveLanguageTag('zh-SG'), 'zh');
  assert.equal(resolveLanguageTag('zh-TW'), 'zh-TW');
  assert.equal(resolveLanguageTag('zh-HK'), 'zh-TW');
  assert.equal(resolveLanguageTag('zh-Hant'), 'zh-TW');
  assert.equal(resolveLanguageTag('ja-JP'), 'ja');
  assert.equal(resolveLanguageTag('ko_KR'), 'ko');
  assert.equal(resolveLanguageTag('ru-RU'), 'ru');
  assert.equal(resolveLanguageTag('fr-CA'), 'fr');
  assert.equal(resolveLanguageTag('de-DE'), 'de');
  assert.equal(resolveLanguageTag('es-MX'), 'es');
  assert.equal(resolveLanguageTag('pt-BR'), 'pt');
  assert.equal(resolveLanguageTag('ar-SA'), null);

  assert.equal(parseAcceptLanguage('sv-SE,ja;q=0.9,en-US;q=0.8'), 'ja');
  assert.equal(parseAcceptLanguage('en;q=0.5, zh-CN;q=0.9, zh-TW;q=0.7'), 'zh');
  assert.equal(parseAcceptLanguage('zh-Hant-HK,zh;q=0.8'), 'zh-TW');
  assert.equal(parseAcceptLanguage(''), null);

  assert.equal(parseCookieLang('foo=1; wwwss_lang=ko; bar=2'), 'ko');
  assert.equal(parseCookieLang('wwwss_lang=zh-TW'), 'zh-TW');
  assert.equal(parseCookieLang('wwwss_lang=auto'), null);

  // Priority: Cookie > Accept-Language > Country hint > Fallback
  assert.equal(
    detectRequestLanguage(
      { headers: { cookie: 'wwwss_lang=fr', 'accept-language': 'zh-CN,zh;q=0.9' } },
      { countryCode: 'CN' },
    ),
    'fr',
  );
  assert.equal(
    detectRequestLanguage(
      { headers: { 'accept-language': 'ja,en;q=0.8' } },
      { countryCode: 'CN' },
    ),
    'ja',
  );
  assert.equal(detectRequestLanguage({ headers: {} }, { countryCode: 'CN' }), 'zh');
  assert.equal(detectRequestLanguage({ headers: {} }, { countryCode: 'TW' }), 'zh-TW');
  assert.equal(detectRequestLanguage({ headers: {} }), 'en');
});

test('SSR zero-FOUL serves ZH shell to zh requests, EN shell to en requests, and strips mismatched shells', () => {
  const distDir = resolve(process.cwd(), 'dist');
  assert.ok(existsSync(join(distDir, 'index.html')), 'dist/index.html must exist');
  assert.ok(existsSync(join(distDir, 'ssr-shell-zh.html')), 'dist/ssr-shell-zh.html must exist');

  const dir = mkdtempSync(join(tmpdir(), 'wwwss-lang-ssr-'));
  const { db } = openDatabase({ dbPath: join(dir, 'guestbook.sqlite'), passwordHash: 'test-hash' });
  try {
    const ssr = createSsrService({ db, distDir, siteUrl: 'https://example.com' });

    // 1. Simplified Chinese Accept-Language on / -> Chinese SSR shell directly (0ms FOUL)
    const zhHome = ssr.renderHtmlPage('/', null, {
      headers: { 'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8' },
    });
    assert.equal(zhHome.status, 200);
    assert.ok(zhHome.html.includes('<html lang="zh-CN"'));
    assert.ok(zhHome.html.includes('<meta name="wwwss-ssr-lang" content="zh" />'));
    assert.ok(zhHome.html.includes('data-ssr-lang="zh"'));
    assert.ok(zhHome.html.includes('首页'));
    assert.ok(!zhHome.html.includes('data-ssr-lang="en"'));

    // 2. English Accept-Language on / -> English SSR shell directly
    const enHome = ssr.renderHtmlPage('/', null, {
      headers: { 'accept-language': 'en-US,en;q=0.9' },
    });
    assert.equal(enHome.status, 200);
    assert.ok(enHome.html.includes('<html lang="en"'));
    assert.ok(enHome.html.includes('<meta name="wwwss-ssr-lang" content="en" />'));
    assert.ok(enHome.html.includes('data-ssr-lang="en"'));

    // 3. Explicit wwwss_lang=zh cookie overrides English Accept-Language
    const cookieZhHome = ssr.renderHtmlPage('/', null, {
      headers: { cookie: 'wwwss_lang=zh', 'accept-language': 'en-US,en;q=0.9' },
    });
    assert.ok(cookieZhHome.html.includes('<meta name="wwwss-ssr-lang" content="zh" />'));
    assert.ok(cookieZhHome.html.includes('data-ssr-lang="zh"'));

    // 4. Japanese Accept-Language on / -> strips EN shell so zero English flashes, preserves SEO
    const jaHome = ssr.renderHtmlPage('/', null, {
      headers: { 'accept-language': 'ja-JP,ja;q=0.9' },
    });
    assert.ok(jaHome.html.includes('<html lang="ja"'));
    assert.ok(jaHome.html.includes('<meta name="wwwss-ssr-lang" content="" />'));
    assert.ok(jaHome.html.includes('<div id="root"></div>'));
    assert.ok(jaHome.html.includes('<noscript>'));

    // 5. Sub-route (/circles) strips homepage shell so homepage feed never flashes
    const zhCircles = ssr.renderHtmlPage('/circles', null, {
      headers: { 'accept-language': 'zh-CN,zh;q=0.9' },
    });
    assert.equal(zhCircles.status, 200);
    assert.ok(zhCircles.html.includes('<html lang="zh-CN"'));
    assert.ok(zhCircles.html.includes('<meta name="wwwss-ssr-lang" content="" />'));
    assert.ok(zhCircles.html.includes('<div id="root"></div>'));
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('renderGeoBlockedHtml renders initial HTML directly in negotiated visitor language (zero FOUL)', () => {
  const geo = {
    ip: '114.114.114.114',
    countryCode: 'CN',
    countryName: '中国大陆',
    countryNameEn: 'Mainland China',
    regionName: 'Jiangsu',
    city: 'Nanjing',
    isp: 'China Telecom',
    asn: 'AS4134',
    source: 'cloudflare',
    path: '/',
    checkedAt: '2026-11-26T00:00:00Z',
  };

  const jaHtml = renderGeoBlockedHtml({ geo, initialLang: 'ja' });
  assert.ok(jaHtml.includes('<html lang="ja">'));
  assert.ok(jaHtml.includes('現在のネットワーク環境からは直接アクセスできません'));
  assert.ok(jaHtml.includes('<span id="lang-code">JA</span>'));

  const frHtml = renderGeoBlockedHtml({ geo, initialLang: 'fr' });
  assert.ok(frHtml.includes('<html lang="fr">'));
  assert.ok(frHtml.includes('Accès direct indisponible depuis votre réseau'));
  assert.ok(frHtml.includes('<span id="brand-name">Shanse</span>'));
});

test('SSR homepage shell dynamically filters and reorders built-in nav items (zero nav flash)', () => {
  const distDir = resolve(process.cwd(), 'dist');
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-nav-ssr-'));
  const { db } = openDatabase({ dbPath: join(dir, 'guestbook.sqlite'), passwordHash: 'test-hash' });
  try {
    const customNavItems = [
      { id: 'blog', kind: 'builtin', key: 'blog', to: '/', label: '', enabled: true, external: false },
      { id: 'archive', kind: 'builtin', key: 'archive', to: '/archive', label: '文章归档', enabled: true, external: false },
      { id: 'circles', kind: 'builtin', key: 'circles', to: '/circles', label: '', enabled: true, external: false },
      { id: 'shanshi', kind: 'builtin', key: 'shanshi', to: '/shanshi', label: '', enabled: false, external: false },
      { id: 'arcade', kind: 'builtin', key: 'arcade', to: '/arcade', label: '', enabled: false, external: false },
      { id: 'notes', kind: 'builtin', key: 'notes', to: '/notes', label: '', enabled: false, external: false },
      { id: 'links', kind: 'builtin', key: 'links', to: '/links', label: '', enabled: false, external: false },
      { id: 'guestbook', kind: 'builtin', key: 'guestbook', to: '/guestbook', label: '', enabled: false, external: false },
      { id: 'domains', kind: 'builtin', key: 'domains', to: '/domains', label: '', enabled: false, external: false },
      { id: 'observatory', kind: 'builtin', key: 'observatory', to: '/observatory', label: '', enabled: false, external: false },
    ];
    db.prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('navItems', ?, ?)").run(
      JSON.stringify(customNavItems),
      new Date().toISOString(),
    );

    const ssr = createSsrService({ db, distDir, siteUrl: 'https://example.com' });
    const zhHome = ssr.renderHtmlPage('/', null, {
      headers: { 'accept-language': 'zh-CN,zh;q=0.9' },
    });
    const topNavMatch = zhHome.html.match(/<nav\b[^>]*class="[^"]*\bsw-top-nav\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(topNavMatch, 'SSR ZH homepage must contain .sw-top-nav');
    const topNavInner = topNavMatch[1];
    assert.ok(topNavInner.includes('data-nav-key="blog"'));
    assert.ok(topNavInner.includes('data-nav-key="archive"'));
    assert.ok(topNavInner.includes('文章归档'));
    assert.ok(topNavInner.includes('data-nav-key="circles"'));
    assert.ok(topNavInner.indexOf('data-nav-key="archive"') < topNavInner.indexOf('data-nav-key="circles"'));
    for (const disabledKey of ['shanshi', 'arcade', 'notes', 'links', 'guestbook', 'domains', 'observatory']) {
      assert.ok(!topNavInner.includes(`data-nav-key="${disabledKey}"`), `top nav must not flash disabled ${disabledKey}`);
    }

    const mobileBarMatch = zhHome.html.match(/<nav\b[^>]*class="[^"]*\bsw-mobile-bar\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(mobileBarMatch, 'SSR ZH homepage must contain .sw-mobile-bar');
    assert.ok(!mobileBarMatch[1].includes('data-nav-key="shanshi"'));
    assert.ok(!mobileBarMatch[1].includes('data-nav-key="arcade"'));

    const enHome = ssr.renderHtmlPage('/', null, {
      headers: { 'accept-language': 'en-US,en;q=0.9' },
    });
    const enTopNavMatch = enHome.html.match(/<nav\b[^>]*class="[^"]*\bsw-top-nav\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(enTopNavMatch, 'SSR EN homepage must contain .sw-top-nav');
    assert.ok(!enTopNavMatch[1].includes('data-nav-key="domains"'));
    assert.ok(!enTopNavMatch[1].includes('data-nav-key="observatory"'));
    assert.ok(!enTopNavMatch[1].includes('data-nav-key="guestbook"'));
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
