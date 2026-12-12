import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_LEGACY_ALIASES,
  LEGAL_POLICY_VERSION,
  LEGAL_SLUGS,
  LEGAL_UPDATED_DATE,
  buildLegalSsrMeta,
} from './legal.mjs';

const ROOT_DIR = resolve(import.meta.dirname, '..');

async function startHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-legal-test-'));
  const dbPath = join(dir, 'site.sqlite');
  const distDir = join(dir, 'dist');
  mkdirSync(distDir, { recursive: true });
  writeFileSync(
    join(distDir, 'index.html'),
    '<!doctype html><html lang="en"><head><title>Shanse</title><meta name="description" content="desc" /><link rel="canonical" href="https://example.com/" /><meta property="og:type" content="website" /><meta property="og:url" content="https://example.com/" /><meta property="og:title" content="Shanse" /><meta property="og:description" content="desc" /><meta property="og:image" content="https://example.com/og-image.png" /></head><body><div id="root"></div></body></html>',
  );
  const passwordHash = await hashPassword('LegalAdmin2026!');
  const server = createSiteServer({
    dbPath,
    distDir,
    passwordHash,
    cookieSecure: false,
    disableBackgroundJobs: true,
    siteUrl: 'https://example.com',
    allowedOrigins: ['https://example.com'],
    rateLimits: {
      login: [100, 60_000],
      register: [100, 60_000],
      submit: [100, 60_000],
      like: [100, 60_000],
      profile: [100, 60_000],
    },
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
    const setCookies = res.headers.getSetCookie?.() || [];
    const nextCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, headers: res.headers, text, json, cookie: nextCookie };
  }

  return {
    server,
    db: server._internals.db,
    req,
    async cleanup() {
      await new Promise((r) => server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('Frontend and backend legal policy version constants & all 10 locale bundles stay strictly synchronized', () => {
  const typesSrc = readFileSync(join(ROOT_DIR, 'src/legal/legalTypes.ts'), 'utf8');
  assert.ok(
    typesSrc.includes(`LEGAL_POLICY_VERSION = '${LEGAL_POLICY_VERSION}'`),
    'src/legal/legalTypes.ts LEGAL_POLICY_VERSION must match server/legal.mjs',
  );
  assert.ok(
    typesSrc.includes(`LEGAL_EFFECTIVE_DATE = '${LEGAL_EFFECTIVE_DATE}'`),
    'src/legal/legalTypes.ts LEGAL_EFFECTIVE_DATE must match server/legal.mjs',
  );
  assert.ok(
    typesSrc.includes(`LEGAL_UPDATED_DATE = '${LEGAL_UPDATED_DATE}'`),
    'src/legal/legalTypes.ts LEGAL_UPDATED_DATE must match server/legal.mjs',
  );

  const uiI18nSrc = readFileSync(join(ROOT_DIR, 'src/legal/legalUiI18n.ts'), 'utf8');
  assert.ok(!/127\.0\.0\.1|localhost|www\.ss|stat\.www\.ss/i.test(uiI18nSrc), 'legalUiI18n.ts must not hardcode hostnames');

  const locales = ['zh', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'fr', 'de', 'es', 'pt'];
  const requiredWidgets = [
    "widget: 'umami-optout'",
    "widget: 'privacy-rights'",
    "widget: 'live-earn-table'",
    "widget: 'live-level-ladder'",
    "widget: 'live-sinks-table'",
    "widget: 'live-arcade-table'",
  ];
  for (const loc of locales) {
    const filePath = join(ROOT_DIR, `src/legal/locales/${loc}.ts`);
    assert.ok(existsSync(filePath), `Missing legal locale bundle: ${loc}.ts`);
    const content = readFileSync(filePath, 'utf8');
    assert.ok(content.includes("kind: 'terms'"), `${loc}.ts missing terms doc`);
    assert.ok(content.includes("kind: 'privacy'"), `${loc}.ts missing privacy doc`);
    assert.ok(content.includes("kind: 'rules'"), `${loc}.ts missing rules doc`);
    for (const w of requiredWidgets) {
      assert.ok(content.includes(w), `${loc}.ts missing ${w}`);
    }
    assert.ok(
      !/pow_consumed|\bPoW\b|Proof-of-Work|Web Worker|VACUUM INTO|0600|Magic Bytes|audit_logs|legal_accepted_version|8 req \/ 15 min|8 次 \/ 15 分/i.test(
        content,
      ),
      `${loc}.ts must not expose internal security blueprints, DB table names, or exact rate-limit thresholds`,
    );
    // Enforce full 10 Terms + 9 Privacy + 12 Rules chapter depth across all 10 languages
    const termSections = (content.match(/id: 't-/g) || []).length;
    const privSections = (content.match(/id: 'p-/g) || []).length;
    const ruleSections = (content.match(/id: 'r-/g) || []).length;
    assert.equal(termSections, 10, `${loc}.ts expected 10 terms chapters, got ${termSections}`);
    assert.equal(privSections, 9, `${loc}.ts expected 9 privacy chapters, got ${privSections}`);
    assert.equal(ruleSections, 12, `${loc}.ts expected 12 rules chapters, got ${ruleSections}`);
    // Enforce 100% dynamic domain interpolation (zero hardcoded hosts or local addresses)
    assert.ok(!/127\.0\.0\.1|localhost|www\.ss|stat\.www\.ss/i.test(content), `${loc}.ts must not hardcode hostnames`);
    assert.ok(content.includes('{siteUrl}') && content.includes('{siteHost}') && content.includes('{umamiHost}'), `${loc}.ts missing dynamic domain placeholders`);
    assert.ok(content.includes('@ai'), `${loc}.ts missing @ai assistant legal disclosure`);

    // Verify SSR legal meta dynamically interpolates custom deployment host with zero example.com leakage
    for (const slug of LEGAL_SLUGS) {
      const meta = buildLegalSsrMeta({
        slug,
        reqLang: loc,
        siteName: 'CustomBrand',
        baseUrl: 'https://mirror.example.org',
      });
      assert.equal(meta.canonical, `https://mirror.example.org/${slug}`);
      assert.ok(meta.description.includes('mirror.example.org'), `${loc}/${slug} description missing dynamic host`);
      assert.ok(!meta.description.includes('example.com'), `${loc}/${slug} description leaked hardcoded example.com`);
      assert.ok(!meta.noscriptHtml.includes('example.com'), `${loc}/${slug} noscriptHtml leaked hardcoded example.com`);
    }
  }
});

test('Registration enforces explicit legal consent, persists version/timestamp/IP, supports re-consent & reserves legal usernames', async () => {
  const h = await startHarness();
  try {
    // 1. Missing acceptLegal -> 400 legal_consent_required
    const missingConsent = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'alice_legal',
        email: 'alice@example.com',
        password: 'Password123!',
      },
    });
    assert.equal(missingConsent.status, 400);
    assert.equal(missingConsent.json?.error, 'legal_consent_required');

    // 2. Explicit acceptLegal: false -> 400 legal_consent_required
    const falseConsent = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'alice_legal',
        email: 'alice@example.com',
        password: 'Password123!',
        acceptLegal: false,
      },
    });
    assert.equal(falseConsent.status, 400);
    assert.equal(falseConsent.json?.error, 'legal_consent_required');

    // 3. Reserved legal route & system usernames blocked even when acceptLegal: true
    for (const reserved of ['terms', 'privacy', 'rules', 'legal', 'pages', 'ai']) {
      const r = await h.req('/api/auth/register', {
        method: 'POST',
        body: {
          username: reserved,
          email: `${reserved}@example.com`,
          password: 'Password123!',
          acceptLegal: true,
        },
      });
      assert.equal(r.status, 400, `Expected ${reserved} to be reserved`);
      assert.equal(r.json?.error, 'username_reserved');
    }

    // 4. Valid registration with acceptLegal: true persists consent audit columns
    const okReg = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'alice_legal',
        displayName: 'Alice',
        email: 'alice@example.com',
        password: 'Password123!',
        acceptLegal: true,
        legalVersion: LEGAL_POLICY_VERSION,
      },
    });
    assert.equal(okReg.status, 201);
    assert.equal(okReg.json?.authenticated, true);
    assert.equal(okReg.json?.user?.legalAcceptedVersion, LEGAL_POLICY_VERSION);
    assert.ok(okReg.json?.user?.legalAcceptedAt);
    assert.equal(okReg.json?.user?.currentLegalVersion, LEGAL_POLICY_VERSION);
    assert.equal(okReg.json?.user?.needsLegalReaccept, false);

    const dbUser = h.db
      .prepare('SELECT legal_accepted_version, legal_accepted_at, legal_accepted_ip FROM users WHERE username = ?')
      .get('alice_legal');
    assert.equal(dbUser.legal_accepted_version, LEGAL_POLICY_VERSION);
    assert.ok(dbUser.legal_accepted_at);
    assert.ok(typeof dbUser.legal_accepted_ip === 'string' && dbUser.legal_accepted_ip.length > 0);

    const auditRow = h.db
      .prepare("SELECT detail_json FROM audit_logs WHERE action = 'member.register' ORDER BY created_at DESC LIMIT 1")
      .get();
    assert.equal(JSON.parse(auditRow.detail_json).legalVersion, LEGAL_POLICY_VERSION);

    // 5. Simulate legacy user / policy version bump -> needsLegalReaccept becomes true, POST /api/auth/legal/accept clears it
    h.db.prepare('UPDATE users SET legal_accepted_version = NULL, legal_accepted_at = NULL WHERE username = ?').run(
      'alice_legal',
    );
    const meOutdated = await h.req('/api/auth/session', { cookie: okReg.cookie });
    assert.equal(meOutdated.status, 200);
    assert.equal(meOutdated.json?.user?.needsLegalReaccept, true);
    assert.equal(meOutdated.json?.user?.legalAcceptedVersion, null);

    const badReaccept = await h.req('/api/auth/legal/accept', {
      method: 'POST',
      cookie: okReg.cookie,
      body: { acceptLegal: false },
    });
    assert.equal(badReaccept.status, 400);
    assert.equal(badReaccept.json?.error, 'legal_consent_required');

    const okReaccept = await h.req('/api/auth/legal/accept', {
      method: 'POST',
      cookie: okReg.cookie,
      body: { acceptLegal: true, legalVersion: LEGAL_POLICY_VERSION },
    });
    assert.equal(okReaccept.status, 200);
    assert.equal(okReaccept.json?.ok, true);
    assert.equal(okReaccept.json?.legalVersion, LEGAL_POLICY_VERSION);
    assert.equal(okReaccept.json?.user?.needsLegalReaccept, false);
    assert.equal(okReaccept.json?.user?.legalAcceptedVersion, LEGAL_POLICY_VERSION);

    const acceptAudit = h.db
      .prepare("SELECT detail_json FROM audit_logs WHERE action = 'member.legal_accept' ORDER BY created_at DESC LIMIT 1")
      .get();
    assert.equal(JSON.parse(acceptAudit.detail_json).legalVersion, LEGAL_POLICY_VERSION);
  } finally {
    await h.cleanup();
  }
});

test('SSR legal routes, 301 legacy /pages/* aliases, multi-language titles, sitemap.xml and llms.txt', async () => {
  const h = await startHarness();
  try {
    // 1. Legacy aliases return 301 to canonical paths
    for (const [legacyPath, targetPath] of Object.entries(LEGAL_LEGACY_ALIASES)) {
      const r = await h.req(legacyPath);
      assert.equal(r.status, 301, `Expected 301 for ${legacyPath}`);
      assert.equal(r.headers.get('location'), targetPath);
    }

    // 2. Canonical SSR routes return 200 with negotiated language titles, canonical URL & JSON-LD
    const zhTerms = await h.req('/terms', { headers: { Cookie: 'wwwss_lang=zh' } });
    assert.equal(zhTerms.status, 200);
    assert.ok(zhTerms.text.includes('服务条款'));
    assert.ok(zhTerms.text.includes('<link rel="canonical" href="https://example.com/terms" />'));
    assert.ok(zhTerms.text.includes(`"version":"${LEGAL_POLICY_VERSION}"`));

    const enPrivacy = await h.req('/privacy', { headers: { Cookie: 'wwwss_lang=en' } });
    assert.equal(enPrivacy.status, 200);
    assert.ok(enPrivacy.text.includes('Privacy Policy'));
    assert.ok(enPrivacy.text.includes('<link rel="canonical" href="https://example.com/privacy" />'));

    const jaRules = await h.req('/rules', { headers: { Cookie: 'wwwss_lang=ja' } });
    assert.equal(jaRules.status, 200);
    assert.ok(jaRules.text.includes('コミュニティルール'));

    const dePrivacy = await h.req('/privacy', { headers: { Cookie: 'wwwss_lang=de' } });
    assert.equal(dePrivacy.status, 200);
    assert.ok(dePrivacy.text.includes('Datenschutzerklärung'));

    // 3. Bootstrap dynamically exposes configured siteUrl and empty umamiHost by default
    const boot = await h.req('/api/blog/bootstrap');
    assert.equal(boot.status, 200);
    assert.equal(boot.json?.settings?.siteUrl, 'https://example.com');
    assert.equal(boot.json?.settings?.analytics?.umamiHost, '');

    // 4. Sitemap and llms.txt include all 3 canonical legal routes
    const sitemap = await h.req('/sitemap.xml');
    assert.equal(sitemap.status, 200);
    const llms = await h.req('/llms.txt');
    assert.equal(llms.status, 200);
    for (const slug of LEGAL_SLUGS) {
      assert.ok(sitemap.text.includes(`https://example.com/${slug}`), `sitemap missing /${slug}`);
      assert.ok(llms.text.includes(`https://example.com/${slug}`), `llms.txt missing /${slug}`);
    }
  } finally {
    await h.cleanup();
  }
});
