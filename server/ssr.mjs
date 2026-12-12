import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { verifyPostPreviewToken } from './auth.mjs';
import {
  queryArchive,
  queryAuthorProfile,
  queryBootstrap,
  queryPublicFriendLinks,
  queryPublicPageBySlug,
  queryPublicPostBySlug,
  queryPublicPosts,
  queryPublicPulseNotes,
  queryPublicSeriesBySlug,
  queryPublicSeriesList,
  queryVisitorProfile,
} from './queries.mjs';
import { buildAnalyticsInjectHtml } from './analytics.mjs';
import { buildWidgetSsrSnippet, getThreadWidgetDetail } from './circle-widgets.mjs';
import { detectRequestLanguage, getLangBcp47 } from './lang.mjs';
import {
  LEGAL_LEGACY_ALIASES,
  LEGAL_SLUGS,
  LEGAL_UPDATED_DATE,
  buildLegalSsrMeta,
  resolveLegalSlug,
} from './legal.mjs';
import { hydrateMentionsInHtml, renderArticleMarkdown, serializeFrontmatterPost } from './markdown.mjs';
import { evaluateRegInvite } from './routes/auth.mjs';
import { getPublicSiteSettings, getSiteSettings } from './settings.mjs';

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonScript(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function createSsrService({ db, distDir, siteUrl, encryptionSecret = '' }) {
  const baseUrl = String(siteUrl || 'https://example.com').replace(/\/+$/, '');
  const indexHtmlPath = resolve(distDir || 'dist', 'index.html');
  const zhShellPath = resolve(distDir || 'dist', 'ssr-shell-zh.html');
  let cachedMtime = 0;
  let cachedHtml = null;
  let cachedZhMtime = 0;
  let cachedZhShell = '';

  function loadTemplate() {
    if (!existsSync(indexHtmlPath)) {
      return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8" /><title>山色</title><meta name="description" content="山色（Shanse）" /><link rel="canonical" href="${baseUrl}/" /></head><body><div id="root"></div></body></html>`;
    }
    const stat = statSync(indexHtmlPath);
    if (!cachedHtml || stat.mtimeMs !== cachedMtime) {
      cachedHtml = readFileSync(indexHtmlPath, 'utf8');
      cachedMtime = stat.mtimeMs;
    }
    return cachedHtml;
  }

  function loadZhShell() {
    if (!existsSync(zhShellPath)) return '';
    const stat = statSync(zhShellPath);
    if (!cachedZhShell || stat.mtimeMs !== cachedZhMtime) {
      cachedZhShell = readFileSync(zhShellPath, 'utf8');
      cachedZhMtime = stat.mtimeMs;
    }
    return cachedZhShell;
  }

  /**
   * Resolve the ordered list of enabled built-in nav keys & custom labels from live site settings,
   * mirroring src/components/Navbar.tsx so pre-rendered SSR shells never flash disabled nav items.
   */
  function resolveEnabledBuiltinNavEntries(bootstrap) {
    const settings = bootstrap?.settings;
    if (!settings) return null;
    const friendLinksEnabled = settings.friendLinks?.enabled !== false;
    const economyEnabled = settings.economy?.enabled !== false;
    const arcadeEnabled = economyEnabled && settings.economy?.games?.enabled !== false;
    const mods = settings.navModules || {};

    const source =
      Array.isArray(settings.navItems) && settings.navItems.length > 0
        ? settings.navItems
        : [
            { kind: 'builtin', key: 'blog', label: '', enabled: true },
            { kind: 'builtin', key: 'circles', label: '', enabled: mods.circles !== false },
            { kind: 'builtin', key: 'shanshi', label: '', enabled: mods.shanshi !== false },
            { kind: 'builtin', key: 'arcade', label: '', enabled: mods.arcade !== false },
            { kind: 'builtin', key: 'notes', label: '', enabled: mods.notes !== false },
            { kind: 'builtin', key: 'archive', label: '', enabled: mods.archive !== false },
            { kind: 'builtin', key: 'links', label: '', enabled: friendLinksEnabled },
            { kind: 'builtin', key: 'guestbook', label: '', enabled: mods.guestbook !== false },
            { kind: 'builtin', key: 'domains', label: '', enabled: mods.domains !== false },
            { kind: 'builtin', key: 'observatory', label: '', enabled: mods.observatory !== false },
          ];

    const entries = [];
    for (const item of source) {
      if (!item || !item.enabled) continue;
      if (item.kind !== 'builtin') continue;
      if (item.key === 'links' && !friendLinksEnabled) continue;
      if (item.key === 'shanshi' && !economyEnabled) continue;
      if (item.key === 'arcade' && !arcadeEnabled) continue;
      entries.push({
        key: String(item.key || ''),
        customLabel: String(item.label || '').trim(),
      });
    }
    return entries;
  }

  function rewriteSsrNavContainer(shellHtml, navClassToken, entries, { maxItems = Infinity, isMobileTab = false } = {}) {
    const navRe = new RegExp(`(<nav\\b[^>]*class="[^"]*\\b${navClassToken}\\b[^"]*"[^>]*>)([\\s\\S]*?)(<\\/nav>)`);
    return shellHtml.replace(navRe, (fullMatch, openTag, inner, closeTag) => {
      const anchorRe = /<a\b[^>]*\bdata-nav-key="([^"]+)"[^>]*>[\s\S]*?<\/a>/g;
      const anchorByKey = new Map();
      let m;
      while ((m = anchorRe.exec(inner)) !== null) {
        if (!anchorByKey.has(m[1])) {
          anchorByKey.set(m[1], m[0]);
        }
      }
      if (anchorByKey.size === 0) return fullMatch;

      const kept = [];
      for (const entry of entries) {
        if (kept.length >= maxItems) break;
        let anchorHtml = anchorByKey.get(entry.key);
        if (!anchorHtml) continue;
        if (entry.customLabel) {
          const safeLabel = escapeAttr(entry.customLabel);
          if (isMobileTab) {
            anchorHtml = anchorHtml.replace(
              /(<span\b[^>]*class="[^"]*\bsw-mobile-label\b[^"]*"[^>]*>)[\s\S]*?(<\/span>)/,
              `$1${safeLabel}$2`,
            );
          } else {
            anchorHtml = anchorHtml.replace(/(<a\b[^>]*>)[\s\S]*?(<\/a>)/, `$1${safeLabel}$2`);
          }
        }
        kept.push(anchorHtml);
      }
      return `${openTag}${kept.join('')}${closeTag}`;
    });
  }

  function syncSsrShellNav(shellHtml, bootstrap) {
    const entries = resolveEnabledBuiltinNavEntries(bootstrap);
    if (!entries) return shellHtml;
    let out = rewriteSsrNavContainer(shellHtml, 'sw-top-nav', entries, { isMobileTab: false });
    out = rewriteSsrNavContainer(out, 'sw-mobile-bar', entries, { maxItems: 4, isMobileTab: true });
    return out;
  }

  /**
   * Eliminate FOUL (Flash of Untranslated Language) & Navigation Flash on initial paint:
   * - Match <html lang="..."> to the negotiated request language (Cookie -> Accept-Language).
   * - On homepage (/): serve pre-rendered ZH shell for Simplified Chinese visitors, EN shell for English
   *   visitors, dynamically filtered & reordered against live DB navItems so disabled built-in nav items
   *   never flash on first paint; serve empty root shell for other locales (preserving SEO meta, JSON-LD & <noscript>).
   * - On non-homepage routes (/posts/*, /circles, etc.): strip the homepage SSR shell so visitors never
   *   briefly see the homepage feed/navbar before their actual route mounts.
   */
  function prepareTemplateForRequest(rawTemplate, { reqLang = 'en', isHomepage = false, bootstrap = null } = {}) {
    let html = rawTemplate.replace(/<html\s+lang="[^"]*"/i, `<html lang="${getLangBcp47(reqLang)}"`);

    const ROOT_START = '<div id="root" data-ssr="1" data-ssr-lang="en"><!-- WWWSS_SSR_SHELL_START -->';
    const ROOT_END = '<!-- WWWSS_SSR_SHELL_END --></div>';
    const startIdx = html.indexOf(ROOT_START);
    const endIdx = startIdx >= 0 ? html.indexOf(ROOT_END, startIdx) : -1;

    if (startIdx >= 0 && endIdx > startIdx) {
      const before = html.slice(0, startIdx);
      const enShell = html.slice(startIdx + ROOT_START.length, endIdx);
      const after = html.slice(endIdx + ROOT_END.length);

      if (isHomepage && reqLang === 'en') {
        const syncedEn = bootstrap ? syncSsrShellNav(enShell, bootstrap) : enShell;
        return `${before}<div id="root" data-ssr="1" data-ssr-lang="en">${syncedEn}</div>${after}`;
      }

      if (isHomepage && reqLang === 'zh') {
        const zhShell = loadZhShell();
        if (zhShell) {
          const syncedZh = bootstrap ? syncSsrShellNav(zhShell, bootstrap) : zhShell;
          const swapped = `${before}<div id="root" data-ssr="1" data-ssr-lang="zh">${syncedZh}</div>${after}`;
          return swapped.replace(
            /<meta\s+name="wwwss-ssr-lang"\s+content="[^"]*"\s*\/?>/i,
            '<meta name="wwwss-ssr-lang" content="zh" />',
          );
        }
      }

      const stripped = `${before}<div id="root"></div>${after}`;
      return stripped.replace(
        /<meta\s+name="wwwss-ssr-lang"\s+content="[^"]*"\s*\/?>/i,
        '<meta name="wwwss-ssr-lang" content="" />',
      );
    }

    return html;
  }

  function absoluteUrl(pathOrUrl) {
    if (!pathOrUrl) return `${baseUrl}/og-image.png`;
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    return `${baseUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
  }

  function injectHead(template, { title, description, canonical, ogType = 'website', image, jsonLd, initialState, noscriptHtml = '', noindex = false }) {
    let html = template;
    const safeTitle = escapeAttr(title);
    const safeDesc = escapeAttr(description);
    const safeCanon = escapeAttr(canonical);
    const safeImg = escapeAttr(absoluteUrl(image));

    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`,
    );
    html = html.replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${safeCanon}" />`,
    );
    html = html.replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${escapeAttr(ogType)}" />`,
    );
    html = html.replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${safeCanon}" />`,
    );
    html = html.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    );
    html = html.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`,
    );
    html = html.replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />`,
    );
    html = html.replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`,
    );
    html = html.replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`,
    );
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImg}" />`,
    );

    const extraHead = [
      noindex ? '<meta name="robots" content="noindex, nofollow" />' : '',
      !html.includes('application/rss+xml')
        ? `<link rel="alternate" type="application/rss+xml" title="${escapeAttr(title)} RSS" href="${baseUrl}/rss.xml" />`
        : '',
      !html.includes('application/feed+json')
        ? `<link rel="alternate" type="application/feed+json" title="${escapeAttr(title)} JSON Feed" href="${baseUrl}/feed.json" />`
        : '',
      jsonLd ? `<script type="application/ld+json">${safeJsonScript(jsonLd)}</script>` : '',
      initialState ? `<script>window.__WWWSS_INITIAL__=${safeJsonScript(initialState)};</script>` : '',
    ]
      .filter(Boolean)
      .join('\n    ');

    if (jsonLd) {
      html = html.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i, '');
    }
    html = html.replace('</head>', `    ${extraHead}\n  </head>`);

    if (noscriptHtml) {
      html = html.replace('</body>', `<noscript><main style="max-width:740px;margin:24px auto;padding:16px">${noscriptHtml}</main></noscript></body>`);
    }

    const siteSettings = getSiteSettings(db);
    const defaultSkin = ['swiss', 'minimal', 'paper'].includes(siteSettings.defaultThemeSkin)
      ? siteSettings.defaultThemeSkin
      : 'swiss';
    html = html.replace(
      /<meta\s+name="wwwss-default-skin"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="wwwss-default-skin" content="${defaultSkin}" />`,
    );

    const analyticsHtml = buildAnalyticsInjectHtml(siteSettings.analytics);
    if (html.includes('<!-- WWWSS_ANALYTICS_SLOT -->')) {
      html = html.replace('<!-- WWWSS_ANALYTICS_SLOT -->', analyticsHtml);
    } else if (analyticsHtml) {
      html = html.replace('</body>', `    ${analyticsHtml}\n  </body>`);
    }

    return html;
  }

  function renderHtmlPage(pathname, searchParams = null, req = null) {
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    const reqLang = detectRequestLanguage(req, { fallback: 'en' });
    const settings = getPublicSiteSettings(db);
    const bootstrap = queryBootstrap(db, { siteUrl: baseUrl });
    const template = prepareTemplateForRequest(loadTemplate(), {
      reqLang,
      isHomepage: cleanPath === '/',
      bootstrap,
    });
    const siteName = settings.siteTitle || '山色';

    // 1. Article Detail: /posts/:slug (supports signed ?preview=<token> with noindex)
    const postMatch = /^\/posts\/([^/]+)$/.exec(cleanPath);
    if (postMatch) {
      const slug = decodeURIComponent(postMatch[1]);
      const previewToken = searchParams?.get?.('preview') || '';
      let includeDraft = false;
      if (previewToken && encryptionSecret) {
        const target = db.prepare('SELECT id FROM posts WHERE slug = ?').get(slug);
        if (target && verifyPostPreviewToken(previewToken, target.id, encryptionSecret)) {
          includeDraft = true;
        } else {
          return {
            status: 404,
            html: injectHead(template, {
              title: `404 · ${siteName}`,
              description: settings.siteDescription,
              canonical: `${baseUrl}${cleanPath}`,
              noindex: true,
              initialState: { route: cleanPath, bootstrap, notFound: true },
            }),
          };
        }
      }
      const post = queryPublicPostBySlug(db, slug, { includeDraft });
      if (!post) {
        return {
          status: 404,
          html: injectHead(template, {
            title: `404 · ${siteName}`,
            description: settings.siteDescription,
            canonical: `${baseUrl}${cleanPath}`,
            noindex: true,
            initialState: { route: cleanPath, bootstrap, notFound: true },
          }),
        };
      }
      const isPreview = includeDraft && post.status !== 'published';
      if (isPreview) post.isPreview = true;
      const postTitle = `${post.seoTitle || post.title} · ${siteName}`;
      const postDesc = post.seoDescription || post.excerpt || settings.siteDescription;
      const canonical = `${baseUrl}/posts/${encodeURIComponent(post.slug)}`;
      return {
        status: 200,
        html: injectHead(template, {
          title: postTitle,
          description: postDesc,
          canonical,
          ogType: 'article',
          image: post.coverUrl || '/og/post.png',
          noindex: isPreview,
          jsonLd: isPreview
            ? null
            : {
                '@context': 'https://schema.org',
                '@type': 'BlogPosting',
                headline: post.title,
                description: postDesc,
                image: absoluteUrl(post.coverUrl || '/og/post.png'),
                datePublished: post.publishedAt || post.createdAt,
                dateModified: post.updatedAt,
                inLanguage: post.lang,
                author: { '@type': 'Person', name: post.author?.displayName || siteName },
                publisher: { '@type': 'Organization', name: siteName, url: baseUrl },
                mainEntityOfPage: canonical,
              },
          initialState: { route: cleanPath, bootstrap, post },
          noscriptHtml: `<article><h1>${escapeAttr(post.title)}</h1>${post.contentHtml}</article>`,
        }),
      };
    }

    // 2. Homepage: /
    if (cleanPath === '/') {
      const feed = queryPublicPosts(db, { page: 1, limit: settings.postsPerPage || 10 });
      const listHtml = feed.posts
        .map(
          (p) =>
            `<li><a href="/posts/${encodeURIComponent(p.slug)}">${escapeAttr(p.title)}</a> — ${escapeAttr(p.excerpt)}</li>`,
        )
        .join('');
      return {
        status: 200,
        html: injectHead(template, {
          title: `${siteName} — ${settings.siteSubtitle || 'Blog'}`,
          description: settings.siteDescription,
          canonical: `${baseUrl}/`,
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Blog',
            name: siteName,
            url: `${baseUrl}/`,
            description: settings.siteDescription,
          },
          initialState: { route: '/', bootstrap, feed },
          noscriptHtml: `<h1>${escapeAttr(siteName)}</h1><p>${escapeAttr(settings.siteSubtitle)}</p><ul>${listHtml}</ul>`,
        }),
      };
    }

    // 3. Static sections (each with its own dedicated Swiss OG share image)
    const staticTitles = {
      '/archive': `Archive · ${siteName}`,
      '/links': `${settings.friendLinks?.pageTitle || 'Links'} · ${siteName}`,
      '/guestbook': `Guestbook · ${siteName}`,
      '/domains': `Domain Collection · ${siteName}`,
      '/observatory': `Visitor Observatory · ${siteName}`,
      '/unsubscribe': `Unsubscribe · ${siteName}`,
    };
    const staticImages = {
      '/archive': '/og/archive.png',
      '/links': '/og/links.png',
      '/guestbook': '/og/guestbook.png',
      '/domains': '/og/domains.png',
      '/observatory': '/og/observatory.png',
      '/unsubscribe': '/og-image.png',
    };
    if (staticTitles[cleanPath]) {
      const extra =
        cleanPath === '/archive'
          ? { archive: queryArchive(db) }
          : cleanPath === '/links'
            ? { linksData: queryPublicFriendLinks(db) }
            : {};
      const noscriptHtml =
        cleanPath === '/links' && extra.linksData
          ? `<section><h1>${escapeAttr(extra.linksData.settings.pageTitle)}</h1><ul>${extra.linksData.links
              .map((l) => `<li><a href="${escapeAttr(l.url)}">${escapeAttr(l.name)}</a> — ${escapeAttr(l.description)}</li>`)
              .join('')}</ul></section>`
          : '';
      return {
        status: 200,
        html: injectHead(template, {
          title: staticTitles[cleanPath],
          description:
            cleanPath === '/links' && settings.friendLinks?.pageSubtitle
              ? settings.friendLinks.pageSubtitle
              : settings.siteDescription,
          canonical: `${baseUrl}${cleanPath}`,
          image: staticImages[cleanPath] || '/og-image.png',
          initialState: { route: cleanPath, bootstrap, ...extra },
          noscriptHtml,
        }),
      };
    }

    // 3b. Pulse Micro-Notes Stream (/notes)
    if (cleanPath === '/notes') {
      const pulseFeed = queryPublicPulseNotes(db, { page: 1, limit: 20 });
      return {
        status: 200,
        html: injectHead(template, {
          title: `脉冲 · ${siteName}`,
          description: `日常折腾笔记、灵感脉冲与即时动态 · ${siteName}`,
          canonical: `${baseUrl}/notes`,
          image: '/og/post.png',
          initialState: { route: cleanPath, bootstrap, pulseFeed },
        }),
      };
    }

    // 3b-2. Legacy /shanshi/arcade & /shanshi?tab=arcade smooth 302 redirect -> /arcade(/:game)
    const VALID_ARCADE_GAMES = new Set(['quarry', 'codebreaker', 'mines', 'wheel', 'blackjack', 'hilo']);
    const reqTabParam = String(searchParams?.get('tab') || '').toLowerCase();
    const reqGameParam = String(searchParams?.get('game') || '').toLowerCase();
    if (cleanPath === '/shanshi/arcade' || ((cleanPath === '/shanshi' || cleanPath === '/market') && reqTabParam === 'arcade')) {
      const targetPath = VALID_ARCADE_GAMES.has(reqGameParam) ? `/arcade/${reqGameParam}` : '/arcade';
      return { status: 302, redirect: targetPath, html: '' };
    }

    // 3b-3. Shanshi Market (/shanshi, /shanshi/:tab, /market) — Pure Market 10-Language SEO Shell
    if (cleanPath === '/shanshi' || cleanPath.startsWith('/shanshi/') || cleanPath === '/market') {
      const MARKET_SEO = {
        zh: {
          title: `山石市集 · ${siteName}`,
          desc: '以山石兑换全站实用道具、瑞士工业头像标框、原创几何勋章与专属数字靓号，打造独特社区身份。',
        },
        'zh-TW': {
          title: `山石市集 · ${siteName}`,
          desc: '以山石兌換全站實用道具、瑞士工業頭像標框、原創幾何勳章與專屬數字靚號，打造獨特社群身分。',
        },
        en: {
          title: `Shanshi Market · ${siteName}`,
          desc: 'Exchange Shanshi for site-wide items, Swiss avatar frames, handcrafted geometric medals, and exclusive vanity UIDs.',
        },
        ja: {
          title: `山石市集 · ${siteName}`,
          desc: '山石で実用アイテム、スイス工業アバター枠、手描き幾何学勲章、限定良番 UID を交換できます。',
        },
        ko: {
          title: `산석 마켓 · ${siteName}`,
          desc: '산석으로 실용 아이템, 스위스 아바타 프레임, 오리지널 기하학 훈장, 희귀 UID를 교환하세요.',
        },
        ru: {
          title: `Маркет Shanshi · ${siteName}`,
          desc: 'Обменивайте Shanshi на полезные предметы, рамки аватара, авторские медали и редкие UID.',
        },
        fr: {
          title: `Marché Shanshi · ${siteName}`,
          desc: 'Échangez vos Shanshi contre des objets, cadres d’avatar suisses, médailles géométriques et UID rares.',
        },
        de: {
          title: `Shanshi-Markt · ${siteName}`,
          desc: 'Tausche Shanshi gegen nützliche Pässe, Schweizer Avatar-Rahmen, handgezeichnete Medaillen und Wunsch-UIDs.',
        },
        es: {
          title: `Mercado Shanshi · ${siteName}`,
          desc: 'Canjea Shanshi por objetos útiles, marcos de avatar suizos, medallas geométricas y UIDs exclusivos.',
        },
        pt: {
          title: `Mercado Shanshi · ${siteName}`,
          desc: 'Troque Shanshi por itens úteis, molduras de avatar suíças, medalhas geométricas e UIDs exclusivos.',
        },
      };
      const seo = MARKET_SEO[reqLang] || MARKET_SEO.en;
      return {
        status: 200,
        html: injectHead(template, {
          title: seo.title,
          description: seo.desc,
          canonical: `${baseUrl}/shanshi`,
          image: '/og-image.png',
          initialState: { route: cleanPath, bootstrap },
        }),
      };
    }

    // 3b-4. Shanshi Arcade (/arcade, /arcade/:game, /games, /games/:game) — Independent 10-Language SEO Shell
    if (
      cleanPath === '/arcade' ||
      cleanPath.startsWith('/arcade/') ||
      cleanPath === '/games' ||
      cleanPath.startsWith('/games/')
    ) {
      const ARCADE_SEO = {
        zh: {
          title: `山石游艺大厅 · ${siteName}`,
          desc: '全服务端可验证的 6 款瑞士精密游艺小游戏：采石盲盒、密码破译、山石探矿、幸运转盘、山色 21 点与高低推理。',
        },
        'zh-TW': {
          title: `山石遊藝大廳 · ${siteName}`,
          desc: '全伺服端可驗證的 6 款瑞士精密遊藝小遊戲：採石盲盒、密碼破譯、山石探礦、幸運轉盤、山色 21 點與高低推理。',
        },
        en: {
          title: `Shanshi Arcade · ${siteName}`,
          desc: 'Play 6 server-verified Swiss precision mini-games: Quarry Blind Box, Codebreaker, Mines, Fortune Wheel, Blackjack, and Hi-Lo.',
        },
        ja: {
          title: `山石遊芸ホール · ${siteName}`,
          desc: 'サーバー検証済みのスイス精密ミニゲーム 6 種：採石ボックス、暗号解読、山石採鉱、幸運ルーレット、ブラックジャック、ハイ＆ロー。',
        },
        ko: {
          title: `산석 아케이드 · ${siteName}`,
          desc: '서버 검증 6종 스위스 정밀 미니게임: 채석 박스, 암호 해독, 광산 탐사, 행운 룰렛, 블랙잭, 하이-로우.',
        },
        ru: {
          title: `Аркада Shanshi · ${siteName}`,
          desc: '6 серверно-проверяемых швейцарских мини-игр: Каменоломня, Дешифратор, Шахты, Колесо фортуны, Блэкджек и Выше-Ниже.',
        },
        fr: {
          title: `Arcade Shanshi · ${siteName}`,
          desc: 'Jouez à 6 mini-jeux suisses vérifiés côté serveur : Carrière, Décodeur, Mines, Roue, Blackjack et Plus/Moins.',
        },
        de: {
          title: `Shanshi-Arcade · ${siteName}`,
          desc: '6 servergeprüfte Schweizer Präzisions-Minispiele: Steinbruch, Codeknacker, Minenfeld, Glücksrad, Blackjack und Hi-Lo.',
        },
        es: {
          title: `Arcade Shanshi · ${siteName}`,
          desc: 'Juega 6 minijuegos suizos verificados en servidor: Cantera, Cifrado, Minas, Ruleta, Blackjack y Mayor/Menor.',
        },
        pt: {
          title: `Arcade Shanshi · ${siteName}`,
          desc: 'Jogue 6 minijogos suíços verificados no servidor: Pedreira, Decifrador, Minas, Roleta, Blackjack e Maior/Menor.',
        },
      };
      const seo = ARCADE_SEO[reqLang] || ARCADE_SEO.en;
      return {
        status: 200,
        html: injectHead(template, {
          title: seo.title,
          description: seo.desc,
          canonical: `${baseUrl}/arcade`,
          image: '/og-image.png',
          initialState: { route: cleanPath, bootstrap },
        }),
      };
    }

    // 3b-5. Legal & Governance Canonical Routes (/terms, /privacy, /rules) + 301 Legacy Aliases (/pages/*, /legal)
    if (LEGAL_LEGACY_ALIASES[cleanPath]) {
      return { status: 301, redirect: LEGAL_LEGACY_ALIASES[cleanPath] };
    }
    const legalSlug = resolveLegalSlug(cleanPath);
    if (legalSlug) {
      const meta = buildLegalSsrMeta({ slug: legalSlug, reqLang, siteName, baseUrl });
      return {
        status: 200,
        html: injectHead(template, {
          title: meta.title,
          description: meta.description,
          canonical: meta.canonical,
          image: '/og/about.png',
          jsonLd: meta.jsonLd,
          initialState: { route: cleanPath, bootstrap },
          noscriptHtml: meta.noscriptHtml,
        }),
      };
    }

    // 3c. Auth & Account SPA Shell routes (strictly noindex, zero cookie inspection)
    const authShellTitles = {
      '/login': `Sign In · ${siteName}`,
      '/register': `Register · ${siteName}`,
      '/me': `Account · ${siteName}`,
      '/notifications': `Notifications · ${siteName}`,
      '/verify-email': `Verify Email · ${siteName}`,
      '/reset-password': `Reset Password · ${siteName}`,
      '/oauth/complete': `Complete Registration · ${siteName}`,
    };
    if (authShellTitles[cleanPath]) {
      return {
        status: 200,
        html: injectHead(template, {
          title: authShellTitles[cleanPath],
          description: settings.siteDescription,
          canonical: `${baseUrl}${cleanPath}`,
          image: '/og/circles.png',
          noindex: true,
          initialState: { route: cleanPath, bootstrap },
        }),
      };
    }

    // 3c-2. Short Invite Link Route (/i/:code — dynamic inviter title, strictly noindex)
    const shortInviteMatch = /^\/i\/([^/]+)$/.exec(cleanPath);
    if (shortInviteMatch) {
      const code = decodeURIComponent(shortInviteMatch[1]);
      const evaluated = evaluateRegInvite(db, code, settings.circles || {});
      const inviterTitle =
        evaluated.valid && evaluated.inviter
          ? `受 ${evaluated.inviter.displayName}${evaluated.inviter.uid != null ? ` (UID ${evaluated.inviter.uid})` : ''} 邀请加入 · ${siteName}`
          : `专属邀请注册 · ${siteName}`;
      return {
        status: 200,
        html: injectHead(template, {
          title: inviterTitle,
          description: settings.siteDescription,
          canonical: `${baseUrl}/register`,
          image: '/og/circles.png',
          noindex: true,
          initialState: { route: cleanPath, bootstrap },
        }),
      };
    }

    // 3d. Forum Index, Tag View & Legacy Circles Directory (/forum, /forum/tag/:tag, /circles)
    const forumTagMatch = /^\/forum\/tag\/([^/]+)$/.exec(cleanPath);
    if (cleanPath === '/forum' || cleanPath === '/circles' || forumTagMatch) {
      const tagSlug = forumTagMatch ? decodeURIComponent(forumTagMatch[1]).trim() : '';
      const circleRows = db
        .prepare(
          `SELECT * FROM circles
           WHERE status = 'active' AND visibility IN ('public', 'restricted')
           ORDER BY sort_order ASC, COALESCE(last_activity_at, created_at) DESC, member_count DESC
           LIMIT 32`,
        )
        .all();
      const total = db
        .prepare("SELECT COUNT(*) AS c FROM circles WHERE status = 'active' AND visibility IN ('public', 'restricted')")
        .get().c;
      const hotThreads = db
        .prepare(
          `SELECT t.id, t.title, t.kind, t.reply_count, t.reaction_count, t.created_at,
                  c.slug AS circle_slug, c.name AS circle_name,
                  u.username AS author_username, u.display_name AS author_display_name
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           JOIN users u ON u.id = t.author_id
           WHERE c.status = 'active' AND c.visibility = 'public' AND t.status = 'published'
           ORDER BY t.global_pinned DESC, (t.reply_count * 2 + t.reaction_count) DESC, t.created_at DESC
           LIMIT 8`,
        )
        .all()
        .map((t) => ({
          id: t.id,
          title: t.title,
          kind: t.kind,
          replyCount: Number(t.reply_count || 0),
          reactionCount: Number(t.reaction_count || 0),
          circleSlug: t.circle_slug,
          circleName: t.circle_name,
          authorName: t.author_display_name || t.author_username,
          createdAt: t.created_at,
        }));
      const circlesDirectory = {
        circles: circleRows.map((row) => ({
          id: row.id,
          slug: row.slug,
          name: row.name,
          tagline: row.tagline,
          descriptionMd: row.description_md,
          rulesMd: row.rules_md,
          avatarUrl: row.avatar_url,
          bannerUrl: row.banner_url,
          visibility: row.visibility,
          joinMode: row.join_mode,
          status: row.status,
          sectionId: row.section_id || null,
          sortOrder: Number(row.sort_order || 0),
          accentColor: row.accent_color || '',
          iconKey: row.icon_key || 'hash',
          postPolicy: row.post_policy || 'all_members',
          allowMemberThreads: Boolean(row.allow_member_threads),
          allowNonMemberInteract:
            row.allow_non_member_interact === undefined ? true : Boolean(row.allow_non_member_interact),
          memberCount: Number(row.member_count || 0),
          watcherCount: Number(row.watcher_count ?? row.member_count ?? 0),
          threadCount: Number(row.thread_count || 0),
          lastActivityAt: row.last_activity_at,
          creatorId: row.creator_id,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          membership: null,
          hasPendingRequest: false,
        })),
        total,
        offset: 0,
        limit: 32,
        hotThreads,
        canCreate: false,
        creationPolicy: settings.circles?.creationPolicy || 'staff_only',
      };
      const listHtml = circleRows
        .map(
          (c) =>
            `<li><a href="/f/${encodeURIComponent(c.slug)}">${escapeAttr(c.name)}</a> — ${escapeAttr(c.tagline)}</li>`,
        )
        .join('');
      const canonical = tagSlug
        ? `${baseUrl}/forum/tag/${encodeURIComponent(tagSlug)}`
        : `${baseUrl}/forum`;
      const pageTitle = tagSlug ? `#${tagSlug} · 论坛 · ${siteName}` : `论坛 · Forum · ${siteName}`;
      const pageDesc = tagSlug
        ? `论坛标签 #${tagSlug} 跨板块讨论主题汇总 · ${siteName}`
        : `开放社区论坛、分板块主题讨论与成员共创空间 · ${siteName}`;
      return {
        status: 200,
        html: injectHead(template, {
          title: pageTitle,
          description: pageDesc,
          canonical,
          image: '/og/circles.png',
          initialState: { route: cleanPath, bootstrap, circlesDirectory },
          noscriptHtml: `<section><h1>${escapeAttr(pageTitle)}</h1><ul>${listHtml}</ul></section>`,
        }),
      };
    }

    // 3e. Forum Composer, Edit & Board Moderation Studio (/forum/new, /f/:slug/new, /f/:slug/mod, /t/:id/edit + legacy /c/...)
    if (cleanPath === '/forum/new') {
      return {
        status: 200,
        html: injectHead(template, {
          title: `发新帖 · 论坛 · ${siteName}`,
          description: settings.siteDescription,
          canonical: `${baseUrl}/forum/new`,
          image: '/og/circles.png',
          noindex: true,
          initialState: { route: cleanPath, bootstrap },
        }),
      };
    }

    const shortThreadEditMatch = /^\/t\/([^/]+)\/edit$/.exec(cleanPath);
    if (shortThreadEditMatch) {
      return {
        status: 200,
        html: injectHead(template, {
          title: `编辑主题 · 论坛 · ${siteName}`,
          description: settings.siteDescription,
          canonical: `${baseUrl}${cleanPath}`,
          image: '/og/circles.png',
          noindex: true,
          initialState: { route: cleanPath, bootstrap },
        }),
      };
    }

    const circleStudioMatch =
      /^\/(?:f|c)\/([^/]+)\/(mod|new)$/.exec(cleanPath) || /^\/c\/([^/]+)\/t\/([^/]+)\/edit$/.exec(cleanPath);
    if (circleStudioMatch) {
      const slug = decodeURIComponent(circleStudioMatch[1]).toLowerCase();
      const isModRoute = cleanPath.endsWith('/mod');
      const circle = db
        .prepare("SELECT slug, name, visibility, status FROM circles WHERE slug = ? AND status = 'active'")
        .get(slug);
      if (!circle || circle.visibility === 'private') {
        return {
          status: 404,
          html: injectHead(template, {
            title: `404 · ${siteName}`,
            description: settings.siteDescription,
            canonical: `${baseUrl}${cleanPath}`,
            image: '/og/circles.png',
            noindex: true,
            initialState: { route: cleanPath, bootstrap, notFound: true },
          }),
        };
      }
      return {
        status: 200,
        html: injectHead(template, {
          title: `${isModRoute ? '版务管理' : `发新帖 · ${circle.name}`} · ${siteName}`,
          description: settings.siteDescription,
          canonical: `${baseUrl}${cleanPath}`,
          image: '/og/circles.png',
          noindex: true,
          initialState: { route: cleanPath, bootstrap },
        }),
      };
    }

    // 3f. Forum Thread Detail (/t/:threadId + legacy /c/:slug/t/:threadId)
    const shortThreadMatch = /^\/t\/([^/]+)$/.exec(cleanPath);
    const circleThreadMatch = /^\/c\/([^/]+)\/t\/([^/]+)$/.exec(cleanPath);
    if (shortThreadMatch || circleThreadMatch) {
      const slug = circleThreadMatch ? decodeURIComponent(circleThreadMatch[1]).toLowerCase() : null;
      const threadId = decodeURIComponent(shortThreadMatch ? shortThreadMatch[1] : circleThreadMatch[2]);
      const row = slug
        ? db
            .prepare(
              `SELECT t.*, c.slug AS circle_slug, c.name AS circle_name, c.visibility AS circle_visibility, c.status AS circle_status,
                 c.tagline AS circle_tagline, c.description_md AS circle_desc, c.rules_md AS circle_rules,
                 c.avatar_url AS circle_avatar, c.banner_url AS circle_banner, c.join_mode AS circle_join_mode,
                 c.allow_member_threads AS circle_allow_member, c.allow_non_member_interact AS circle_allow_non_member_interact,
                 c.member_count AS circle_member_count, c.watcher_count AS circle_watcher_count,
                 c.thread_count AS circle_thread_count, c.last_activity_at AS circle_last_act,
                 c.creator_id AS circle_creator_id, c.created_at AS circle_created_at, c.updated_at AS circle_updated_at,
                 u.username AS author_username, u.display_name AS author_display_name,
                 u.avatar_url AS author_avatar_url, u.role AS author_role
               FROM circle_threads t
               JOIN circles c ON c.id = t.circle_id
               JOIN users u ON u.id = t.author_id
               WHERE t.id = ? AND c.slug = ? AND c.status = 'active' AND c.visibility = 'public' AND t.status = 'published'`,
            )
            .get(threadId, slug)
        : db
            .prepare(
              `SELECT t.*, c.slug AS circle_slug, c.name AS circle_name, c.visibility AS circle_visibility, c.status AS circle_status,
                 c.tagline AS circle_tagline, c.description_md AS circle_desc, c.rules_md AS circle_rules,
                 c.avatar_url AS circle_avatar, c.banner_url AS circle_banner, c.join_mode AS circle_join_mode,
                 c.allow_member_threads AS circle_allow_member, c.allow_non_member_interact AS circle_allow_non_member_interact,
                 c.member_count AS circle_member_count, c.watcher_count AS circle_watcher_count,
                 c.thread_count AS circle_thread_count, c.last_activity_at AS circle_last_act,
                 c.creator_id AS circle_creator_id, c.created_at AS circle_created_at, c.updated_at AS circle_updated_at,
                 u.username AS author_username, u.display_name AS author_display_name,
                 u.avatar_url AS author_avatar_url, u.role AS author_role
               FROM circle_threads t
               JOIN circles c ON c.id = t.circle_id
               JOIN users u ON u.id = t.author_id
               WHERE t.id = ? AND c.status = 'active' AND c.visibility = 'public' AND t.status = 'published'`,
            )
            .get(threadId);
      if (!row) {
        return {
          status: 404,
          html: injectHead(template, {
            title: `404 · ${siteName}`,
            description: settings.siteDescription,
            canonical: `${baseUrl}${cleanPath}`,
            image: '/og/circles.png',
            noindex: true,
            initialState: { route: cleanPath, bootstrap, notFound: true },
          }),
        };
      }
      const authorKind = ['admin', 'editor', 'moderator'].includes(row.author_role) ? 'staff' : 'member';
      const ssrWidgetDetail = getThreadWidgetDetail(db, row, null, { isMod: false });
      const ssrWidgetSnippet = buildWidgetSsrSnippet(db, row);
      const circleThread = {
        thread: {
          id: row.id,
          circleId: row.circle_id,
          circleSlug: row.circle_slug,
          circleName: row.circle_name,
          kind: row.kind,
          title: row.title,
          contentMd: row.content_md,
          contentHtml: hydrateMentionsInHtml(db, row.content_html),
          images: (() => {
            try {
              const p = JSON.parse(row.images_json || '[]');
              return Array.isArray(p) ? p : [];
            } catch {
              return [];
            }
          })(),
          tags: (() => {
            try {
              const p = JSON.parse(row.tags_json || '[]');
              return Array.isArray(p) ? p : [];
            } catch {
              return [];
            }
          })(),
          status: row.status,
          pinned: Boolean(row.pinned),
          globalPinned: Boolean(row.global_pinned),
          locked: Boolean(row.locked),
          featured: Boolean(row.featured || row.is_essence),
          isEssence: Boolean(row.is_essence || row.featured),
          lastFloorNum: Math.max(1, Number(row.last_floor_num || 1)),
          acceptedReplyId: row.accepted_reply_id || null,
          replyCount: Number(row.reply_count || 0),
          reactionCount: Number(row.reaction_count || 0),
          viewCount: Number(row.view_count || 0),
          reactions: { insight: 0, spoton: 0, useful: 0, cheers: 0 },
          myReactions: [],
          lastReplyAt: row.last_reply_at || null,
          lastReplyUser: null,
          author: {
            id: row.author_id,
            username: row.author_username,
            displayName: row.author_display_name || row.author_username,
            avatarUrl: row.author_avatar_url || '',
            role: row.author_role,
            kind: authorKind,
            profileUrl:
              authorKind === 'staff'
                ? `/authors/${encodeURIComponent(row.author_username)}`
                : `/u/${encodeURIComponent(row.author_username)}`,
          },
          ...ssrWidgetDetail,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
        circle: {
          id: row.circle_id,
          slug: row.circle_slug,
          name: row.circle_name,
          tagline: row.circle_tagline,
          descriptionMd: row.circle_desc,
          rulesMd: row.circle_rules,
          avatarUrl: row.circle_avatar,
          bannerUrl: row.circle_banner,
          visibility: row.circle_visibility,
          joinMode: row.circle_join_mode,
          status: row.circle_status,
          allowMemberThreads: Boolean(row.circle_allow_member),
          allowNonMemberInteract:
            row.circle_allow_non_member_interact === undefined
              ? true
              : Boolean(row.circle_allow_non_member_interact),
          memberCount: Number(row.circle_member_count || 0),
          watcherCount: Number(row.circle_watcher_count ?? row.circle_member_count ?? 0),
          threadCount: Number(row.circle_thread_count || 0),
          lastActivityAt: row.circle_last_act,
          creatorId: row.circle_creator_id,
          createdAt: row.circle_created_at,
          updatedAt: row.circle_updated_at,
          membership: null,
          hasPendingRequest: false,
        },
      };
      const canonical = `${baseUrl}/t/${encodeURIComponent(row.id)}`;
      const excerpt = String(row.content_md || '').replace(/\s+/g, ' ').slice(0, 160);
      const description =
        [ssrWidgetSnippet, excerpt].filter(Boolean).join(' ').slice(0, 160) ||
        row.circle_tagline ||
        settings.siteDescription;
      return {
        status: 200,
        html: injectHead(template, {
          title: `${row.title} · ${row.circle_name} · ${siteName}`,
          description,
          canonical,
          ogType: 'article',
          image: row.circle_banner || '/og/circles.png',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'DiscussionForumPosting',
            headline: row.title,
            text: description,
            datePublished: row.created_at,
            dateModified: row.updated_at,
            author: { '@type': 'Person', name: row.author_display_name || row.author_username },
            interactionStatistic: {
              '@type': 'InteractionCounter',
              interactionType: 'https://schema.org/CommentAction',
              userInteractionCount: Number(row.reply_count || 0),
            },
            url: canonical,
          },
          initialState: { route: cleanPath, bootstrap, circleThread },
          noscriptHtml: `<article><h1>${escapeAttr(row.title)}</h1>${ssrWidgetSnippet ? `<p>${escapeAttr(ssrWidgetSnippet)}</p>` : ''}<div>${row.content_html}</div></article>`,
        }),
      };
    }

    // 3g. Forum Board Detail (/f/:slug + legacy /c/:slug) — public full SSR, restricted metadata-only noindex, private 404 noindex
    const circleDetailMatch = /^\/(?:f|c)\/([^/]+)$/.exec(cleanPath);
    if (circleDetailMatch) {
      const slug = decodeURIComponent(circleDetailMatch[1]).toLowerCase();
      const circle = db.prepare("SELECT * FROM circles WHERE slug = ? AND status = 'active'").get(slug);
      if (!circle || circle.visibility === 'private') {
        return {
          status: 404,
          html: injectHead(template, {
            title: `404 · ${siteName}`,
            description: settings.siteDescription,
            canonical: `${baseUrl}${cleanPath}`,
            image: '/og/circles.png',
            noindex: true,
            initialState: { route: cleanPath, bootstrap, notFound: true },
          }),
        };
      }
      const circleObj = {
        id: circle.id,
        slug: circle.slug,
        name: circle.name,
        tagline: circle.tagline,
        descriptionMd: circle.description_md,
        rulesMd: circle.rules_md,
        avatarUrl: circle.avatar_url,
        bannerUrl: circle.banner_url,
        visibility: circle.visibility,
        joinMode: circle.join_mode,
        status: circle.status,
        sectionId: circle.section_id || null,
        accentColor: circle.accent_color || '',
        postPolicy: circle.post_policy || 'all_members',
        allowMemberThreads: Boolean(circle.allow_member_threads),
        allowNonMemberInteract:
          circle.allow_non_member_interact === undefined ? true : Boolean(circle.allow_non_member_interact),
        memberCount: Number(circle.member_count || 0),
        watcherCount: Number(circle.watcher_count ?? circle.member_count ?? 0),
        threadCount: Number(circle.thread_count || 0),
        lastActivityAt: circle.last_activity_at,
        creatorId: circle.creator_id,
        createdAt: circle.created_at,
        updatedAt: circle.updated_at,
        membership: null,
        hasPendingRequest: false,
      };
      const boardCanonical = `${baseUrl}/f/${encodeURIComponent(circle.slug)}`;
      if (circle.visibility === 'restricted') {
        return {
          status: 200,
          html: injectHead(template, {
            title: `${circle.name} · 论坛 · ${siteName}`,
            description: circle.tagline || settings.siteDescription,
            canonical: boardCanonical,
            image: circle.banner_url || '/og/circles.png',
            noindex: true,
            initialState: {
              route: cleanPath,
              bootstrap,
              circleDetail: {
                circle: circleObj,
                moderators: [],
                canRead: false,
                canPost: false,
                canModerate: false,
                canManageSettings: false,
              },
            },
          }),
        };
      }
      // Public board: inject full metadata + first page of public threads
      const threadRows = db
        .prepare(
          `SELECT t.*, u.username AS author_username, u.display_name AS author_display_name,
             u.avatar_url AS author_avatar_url, u.role AS author_role
           FROM circle_threads t
           JOIN circles c ON c.id = t.circle_id
           JOIN users u ON u.id = t.author_id
           WHERE (t.circle_id = ? OR (t.global_pinned = 1 AND c.status = 'active' AND c.visibility = 'public'))
             AND t.status = 'published'
           ORDER BY t.global_pinned DESC, COALESCE(t.global_pinned_at, '') DESC, t.pinned DESC, COALESCE(t.last_reply_at, t.created_at) DESC
           LIMIT 20`,
        )
        .all(circle.id);
      const listHtml = threadRows
        .map(
          (t) =>
            `<li><a href="/t/${encodeURIComponent(t.id)}">${escapeAttr(t.title)}</a></li>`,
        )
        .join('');
      return {
        status: 200,
        html: injectHead(template, {
          title: `${circle.name} · 论坛 · ${siteName}`,
          description: circle.tagline || settings.siteDescription,
          canonical: boardCanonical,
          image: circle.banner_url || '/og/circles.png',
          initialState: {
            route: cleanPath,
            bootstrap,
            circleDetail: {
              circle: circleObj,
              moderators: [],
              canRead: true,
              canPost: false,
              canModerate: false,
              canManageSettings: false,
            },
          },
          noscriptHtml: `<section><h1>${escapeAttr(circle.name)}</h1><p>${escapeAttr(circle.tagline)}</p><ul>${listHtml}</ul></section>`,
        }),
      };
    }

    // 4a. Author & Visitor Identity Pass Pages (/authors/:username & /u/:name)
    const authorMatch = /^\/authors\/([^/]+)$/.exec(cleanPath);
    if (authorMatch) {
      const username = decodeURIComponent(authorMatch[1]);
      const userProfile = queryAuthorProfile(db, username);
      if (!userProfile) {
        return {
          status: 404,
          html: injectHead(template, {
            title: `404 · ${siteName}`,
            description: settings.siteDescription,
            canonical: `${baseUrl}${cleanPath}`,
            noindex: true,
            initialState: { route: cleanPath, bootstrap, notFound: true },
          }),
        };
      }
      const disp = userProfile.author.displayName;
      const uidPart = userProfile.author.uid != null ? ` · UID ${userProfile.author.uid}` : '';
      return {
        status: 200,
        html: injectHead(template, {
          title: `${disp} (@${userProfile.author.username}${uidPart}) · 数字名片 · ${siteName}`,
          description: userProfile.author.bio || settings.siteDescription,
          canonical: `${baseUrl}/authors/${encodeURIComponent(userProfile.author.username)}`,
          image: '/og/profile.png',
          initialState: { route: cleanPath, bootstrap, userProfile },
        }),
      };
    }

    const visitorMatch = /^\/u\/([^/]+)$/.exec(cleanPath);
    if (visitorMatch) {
      const name = decodeURIComponent(visitorMatch[1]);
      const scope = searchParams?.get?.('scope') === 'visitor' ? 'visitor' : 'auto';
      const userProfile = queryVisitorProfile(db, name, { scope });
      if (!userProfile) {
        return {
          status: 404,
          html: injectHead(template, {
            title: `404 · ${siteName}`,
            description: settings.siteDescription,
            canonical: `${baseUrl}${cleanPath}`,
            noindex: true,
            initialState: { route: cleanPath, bootstrap, notFound: true },
          }),
        };
      }
      const disp =
        userProfile.kind === 'ai'
          ? userProfile.ai.displayName
          : userProfile.kind === 'author'
            ? userProfile.author.displayName
            : userProfile.kind === 'member'
              ? userProfile.member.displayName
              : userProfile.visitor.displayName;
      const resolvedUid =
        userProfile.kind === 'author'
          ? userProfile.author.uid
          : userProfile.kind === 'member'
            ? userProfile.member.uid
            : null;
      const uidTag = resolvedUid != null ? ` (UID ${resolvedUid})` : '';
      const desc =
        userProfile.kind === 'ai'
          ? userProfile.ai.bio || `${disp} (@ai) · ${siteName}`
          : userProfile.kind === 'author'
            ? userProfile.author.bio || settings.siteDescription
            : userProfile.kind === 'member'
              ? userProfile.member.bio || `${disp} (@${userProfile.member.username}${uidTag}) · ${siteName}`
              : `${disp} 在 ${siteName} 的公开互动名片与足迹档案`;
      const pageTitle =
        userProfile.kind === 'ai'
          ? `${disp} (@ai) · AI 智能馆员档案 · ${siteName}`
          : `${disp}${uidTag} · 数字身份名片 · ${siteName}`;
      return {
        status: 200,
        html: injectHead(template, {
          title: pageTitle,
          description: desc,
          canonical: `${baseUrl}${userProfile.profileUrl}`,
          image: '/og/profile.png',
          initialState: { route: cleanPath, bootstrap, userProfile },
        }),
      };
    }

    // 4b-0. Series Directory Page (/series)
    if (cleanPath === '/series') {
      const seriesList = queryPublicSeriesList(db);
      const listHtml = seriesList.series
        .map(
          (s) =>
            `<li><a href="/series/${encodeURIComponent(s.slug)}">${escapeAttr(s.title)}</a> (${s.stats.postCount}) — ${escapeAttr(s.description)}</li>`,
        )
        .join('');
      return {
        status: 200,
        html: injectHead(template, {
          title: `专栏连载 · ${siteName}`,
          description: `系统性工程专题与长文连载合集 · ${siteName}`,
          canonical: `${baseUrl}/series`,
          image: '/og/archive.png',
          initialState: { route: cleanPath, bootstrap, seriesList },
          noscriptHtml: `<section><h1>Series · ${escapeAttr(siteName)}</h1><ul>${listHtml}</ul></section>`,
        }),
      };
    }

    // 4b. Series Collection Page (/series/:slug)
    const seriesMatch = /^\/series\/([^/]+)$/.exec(cleanPath);
    if (seriesMatch) {
      const slug = decodeURIComponent(seriesMatch[1]);
      const seriesDetail = queryPublicSeriesBySlug(db, slug);
      if (!seriesDetail) {
        return {
          status: 404,
          html: injectHead(template, {
            title: `404 · ${siteName}`,
            description: settings.siteDescription,
            canonical: `${baseUrl}${cleanPath}`,
            noindex: true,
            initialState: { route: cleanPath, bootstrap, notFound: true },
          }),
        };
      }
      return {
        status: 200,
        html: injectHead(template, {
          title: `${seriesDetail.title} · 专栏连载 · ${siteName}`,
          description: seriesDetail.description || settings.siteDescription,
          canonical: `${baseUrl}/series/${encodeURIComponent(seriesDetail.slug)}`,
          image: seriesDetail.coverUrl || '/og/archive.png',
          initialState: { route: cleanPath, bootstrap, seriesDetail },
        }),
      };
    }

    // 4c. Category / Tag listings
    const taxMatch = /^\/(categories|tags)\/([^/]+)$/.exec(cleanPath);
    if (taxMatch) {
      const [, kind, rawSlug] = taxMatch;
      const slug = decodeURIComponent(rawSlug);
      const filter = kind === 'categories' ? { category: slug } : { tag: slug };
      const feed = queryPublicPosts(db, { page: 1, limit: settings.postsPerPage || 10, ...filter });
      const resolvedLabel =
        kind === 'categories'
          ? bootstrap.taxonomy.categories.find((c) => c.slug === slug)?.name || slug
          : `#${bootstrap.taxonomy.tags.find((t) => t.slug === slug)?.name || slug}`;
      return {
        status: 200,
        html: injectHead(template, {
          title: `${resolvedLabel} · ${siteName}`,
          description: settings.siteDescription,
          canonical: `${baseUrl}${cleanPath}`,
          initialState: { route: cleanPath, bootstrap, feed },
        }),
      };
    }

    // 5. Custom standalone page: /p/:slug or top-level /:slug
    const pageSlug = cleanPath.startsWith('/p/') ? decodeURIComponent(cleanPath.slice(3)) : decodeURIComponent(cleanPath.slice(1));
    if (pageSlug && !pageSlug.includes('/')) {
      const page = queryPublicPageBySlug(db, pageSlug);
      if (page) {
        return {
          status: 200,
          html: injectHead(template, {
            title: `${page.title} · ${siteName}`,
            description: page.seoDescription || settings.siteDescription,
            canonical: `${baseUrl}/${encodeURIComponent(page.slug)}`,
            image: '/og/about.png',
            initialState: { route: cleanPath, bootstrap, page },
            noscriptHtml: `<article><h1>${escapeAttr(page.title)}</h1>${page.contentHtml}</article>`,
          }),
        };
      }
    }

    // 404 fallback
    return {
      status: 404,
      html: injectHead(template, {
        title: `404 · ${siteName}`,
        description: settings.siteDescription,
        canonical: `${baseUrl}${cleanPath}`,
        noindex: true,
        initialState: { route: cleanPath, bootstrap, notFound: true },
      }),
    };
  }

  function renderRssXml() {
    const settings = getPublicSiteSettings(db);
    const posts = db
      .prepare(
        `SELECT p.*, u.display_name AS author_name, c.name AS category_name
         FROM posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published' AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
         ORDER BY COALESCE(p.published_at, p.created_at) DESC
         LIMIT 30`,
      )
      .all();

    const items = posts
      .map((post) => {
        const link = `${baseUrl}/posts/${encodeURIComponent(post.slug)}`;
        const pubDate = new Date(post.published_at || post.created_at).toUTCString();
        const { html } = renderArticleMarkdown(post.content_md);
        const safeCdata = html.replace(/]]>/g, ']]]]><![CDATA[>');
        return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <dc:creator>${escapeXml(post.author_name || settings.defaultAuthorName)}</dc:creator>
      ${post.category_name ? `<category>${escapeXml(post.category_name)}</category>` : ''}
      <description>${escapeXml(post.excerpt || post.title)}</description>
      <content:encoded><![CDATA[${safeCdata}]]></content:encoded>
    </item>`;
      })
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(settings.siteTitle || '山色')}</title>
    <link>${escapeXml(`${baseUrl}/`)}</link>
    <description>${escapeXml(settings.siteDescription || settings.siteSubtitle || '山色')}</description>
    <atom:link href="${escapeXml(`${baseUrl}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${items}
  </channel>
</rss>`;
  }

  function renderSitemapXml() {
    const urls = [
      { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/forum`, changefreq: 'daily', priority: '0.85' },
      { loc: `${baseUrl}/notes`, changefreq: 'daily', priority: '0.8' },
      { loc: `${baseUrl}/archive`, changefreq: 'weekly', priority: '0.7' },
      { loc: `${baseUrl}/series`, changefreq: 'weekly', priority: '0.75' },
      { loc: `${baseUrl}/links`, changefreq: 'weekly', priority: '0.7' },
      { loc: `${baseUrl}/guestbook`, changefreq: 'daily', priority: '0.6' },
      { loc: `${baseUrl}/domains`, changefreq: 'monthly', priority: '0.6' },
      { loc: `${baseUrl}/observatory`, changefreq: 'daily', priority: '0.6' },
      ...LEGAL_SLUGS.map((slug) => ({
        loc: `${baseUrl}/${slug}`,
        lastmod: `${LEGAL_UPDATED_DATE}T00:00:00.000Z`,
        changefreq: 'monthly',
        priority: '0.5',
      })),
    ];

    const posts = db
      .prepare("SELECT slug, updated_at, published_at FROM posts WHERE status = 'published' ORDER BY published_at DESC")
      .all();
    for (const p of posts) {
      urls.push({
        loc: `${baseUrl}/posts/${encodeURIComponent(p.slug)}`,
        lastmod: p.updated_at || p.published_at,
        changefreq: 'weekly',
        priority: '0.9',
      });
    }

    const pages = db
      .prepare("SELECT slug, updated_at FROM pages WHERE status = 'published' ORDER BY nav_order ASC")
      .all();
    for (const pg of pages) {
      urls.push({
        loc: `${baseUrl}/${encodeURIComponent(pg.slug)}`,
        lastmod: pg.updated_at,
        changefreq: 'monthly',
        priority: '0.7',
      });
    }

    const cats = db
      .prepare(
        `SELECT DISTINCT c.slug FROM categories c
         JOIN posts p ON p.category_id = c.id AND p.status = 'published'`,
      )
      .all();
    for (const c of cats) {
      urls.push({ loc: `${baseUrl}/categories/${encodeURIComponent(c.slug)}`, changefreq: 'weekly', priority: '0.5' });
    }

    const tags = db
      .prepare(
        `SELECT DISTINCT t.slug FROM tags t
         JOIN post_tags pt ON pt.tag_id = t.id
         JOIN posts p ON p.id = pt.post_id AND p.status = 'published'`,
      )
      .all();
    for (const t of tags) {
      urls.push({ loc: `${baseUrl}/tags/${encodeURIComponent(t.slug)}`, changefreq: 'weekly', priority: '0.5' });
    }

    const authors = db
      .prepare(
        `SELECT DISTINCT u.username, u.updated_at FROM users u
         JOIN posts p ON p.author_id = u.id AND p.status = 'published'
         WHERE u.status = 'active'`,
      )
      .all();
    for (const a of authors) {
      urls.push({
        loc: `${baseUrl}/authors/${encodeURIComponent(a.username)}`,
        lastmod: a.updated_at,
        changefreq: 'weekly',
        priority: '0.6',
      });
    }

    const seriesList = db
      .prepare("SELECT slug, updated_at FROM series WHERE status = 'published' ORDER BY sort_order ASC")
      .all();
    for (const s of seriesList) {
      urls.push({
        loc: `${baseUrl}/series/${encodeURIComponent(s.slug)}`,
        lastmod: s.updated_at,
        changefreq: 'weekly',
        priority: '0.7',
      });
    }

    const publicCircles = db
      .prepare("SELECT slug, updated_at, last_activity_at FROM circles WHERE status = 'active' AND visibility = 'public' ORDER BY sort_order ASC, member_count DESC")
      .all();
    for (const c of publicCircles) {
      urls.push({
        loc: `${baseUrl}/f/${encodeURIComponent(c.slug)}`,
        lastmod: c.last_activity_at || c.updated_at,
        changefreq: 'daily',
        priority: '0.75',
      });
    }

    const publicThreads = db
      .prepare(
        `SELECT t.id, t.updated_at, t.last_reply_at, c.slug AS circle_slug
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         WHERE c.status = 'active' AND c.visibility = 'public' AND t.status = 'published'
         ORDER BY COALESCE(t.last_reply_at, t.created_at) DESC
         LIMIT 500`,
      )
      .all();
    for (const t of publicThreads) {
      urls.push({
        loc: `${baseUrl}/t/${encodeURIComponent(t.id)}`,
        lastmod: t.last_reply_at || t.updated_at,
        changefreq: 'weekly',
        priority: '0.65',
      });
    }

    const publicForumTags = db
      .prepare(
        `SELECT tt.tag, MAX(tt.created_at) AS last_at
         FROM circle_thread_tags tt
         JOIN circle_threads t ON t.id = tt.thread_id
         JOIN circles c ON c.id = t.circle_id
         WHERE c.status = 'active' AND c.visibility = 'public' AND t.status = 'published'
         GROUP BY tt.tag
         ORDER BY COUNT(*) DESC
         LIMIT 60`,
      )
      .all();
    for (const ft of publicForumTags) {
      urls.push({
        loc: `${baseUrl}/forum/tag/${encodeURIComponent(ft.tag)}`,
        lastmod: ft.last_at,
        changefreq: 'weekly',
        priority: '0.55',
      });
    }

    const body = urls
      .map(
        (u) =>
          `  <url><loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `<lastmod>${escapeXml(u.lastmod)}</lastmod>` : ''}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
      )
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`;
  }

  function renderJsonFeed() {
    const settings = getPublicSiteSettings(db);
    const siteName = settings.siteTitle || '山色';
    const posts = db
      .prepare(
        `SELECT p.*, u.username AS author_username, u.display_name AS author_name, c.name AS category_name
         FROM posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published' AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
         ORDER BY COALESCE(p.published_at, p.created_at) DESC
         LIMIT 30`,
      )
      .all();

    const items = posts.map((post) => {
      const url = `${baseUrl}/posts/${encodeURIComponent(post.slug)}`;
      const { html } = renderArticleMarkdown(post.content_md);
      const tags = db
        .prepare(
          `SELECT t.name FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.name ASC`,
        )
        .all(post.id)
        .map((t) => t.name);
      return {
        id: url,
        url,
        title: post.title,
        summary: post.excerpt || post.title,
        content_html: html,
        image: post.cover_url ? absoluteUrl(post.cover_url) : undefined,
        date_published: post.published_at || post.created_at,
        date_modified: post.updated_at || post.published_at || post.created_at,
        language: post.lang || 'zh',
        authors: [
          {
            name: post.author_name || settings.defaultAuthorName,
            url: `${baseUrl}/authors/${encodeURIComponent(post.author_username || 'admin')}`,
          },
        ],
        tags: post.category_name ? [post.category_name, ...tags] : tags,
      };
    });

    return JSON.stringify(
      {
        version: 'https://jsonfeed.org/version/1.1',
        title: siteName,
        home_page_url: `${baseUrl}/`,
        feed_url: `${baseUrl}/feed.json`,
        description: settings.siteDescription || settings.siteSubtitle || siteName,
        icon: `${baseUrl}/logo.svg`,
        favicon: `${baseUrl}/logo.svg`,
        language: 'zh-CN',
        items,
      },
      null,
      2,
    );
  }

  function renderLlmsTxt() {
    const settings = getPublicSiteSettings(db);
    const siteName = settings.siteTitle || '山色';
    const posts = db
      .prepare(
        `SELECT p.slug, p.title, p.excerpt, p.published_at, p.created_at, c.name AS category_name
         FROM posts p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published' AND (p.access_password_hash IS NULL OR p.access_password_hash = '')
         ORDER BY COALESCE(p.published_at, p.created_at) DESC
         LIMIT 100`,
      )
      .all();
    const pages = db
      .prepare("SELECT slug, title, seo_description FROM pages WHERE status = 'published' ORDER BY nav_order ASC")
      .all();

    const lines = [
      `# ${siteName}`,
      '',
      `> ${settings.siteDescription || settings.siteSubtitle || 'Swiss Industrial personal engineering publication.'}`,
      '',
      `- Homepage: ${baseUrl}/`,
      `- Series Directory: ${baseUrl}/series`,
      `- RSS 2.0 Feed: ${baseUrl}/rss.xml`,
      `- Forum RSS 2.0 Feed: ${baseUrl}/forum/rss.xml (per board: ${baseUrl}/f/<slug>/rss.xml)`,
      `- Thread Pure Markdown Mirror: ${baseUrl}/t/<id>.md`,
      `- JSON Feed 1.1: ${baseUrl}/feed.json`,
      `- Blogroll OPML 2.0: ${baseUrl}/links.opml`,
      `- Sitemap: ${baseUrl}/sitemap.xml`,
      `- Terms of Service: ${baseUrl}/terms`,
      `- Privacy Policy: ${baseUrl}/privacy`,
      `- Community Rules: ${baseUrl}/rules`,
      '',
      '## Published Articles (Markdown Available)',
      '',
    ];

    for (const p of posts) {
      const mdUrl = `${baseUrl}/posts/${encodeURIComponent(p.slug)}.md`;
      const cat = p.category_name ? `[${p.category_name}] ` : '';
      const summary = (p.excerpt || '').replace(/\s+/g, ' ').trim();
      lines.push(`- [${p.title}](${mdUrl}): ${cat}${summary}`);
    }

    if (pages.length > 0) {
      lines.push('', '## Standalone Pages', '');
      for (const pg of pages) {
        lines.push(`- [${pg.title}](${baseUrl}/${encodeURIComponent(pg.slug)}): ${pg.seo_description || pg.title}`);
      }
    }

    return `${lines.join('\n')}\n`;
  }

  function renderPostMarkdown(rawSlug) {
    const slug = String(rawSlug || '').trim();
    if (!slug) return null;
    const row = db
      .prepare(
        `SELECT p.*, c.slug AS category_slug
         FROM posts p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.slug = ? AND p.status = 'published' AND (p.access_password_hash IS NULL OR p.access_password_hash = '')`,
      )
      .get(slug);
    if (!row) return null;
    const tags = db
      .prepare(
        `SELECT t.name FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.name ASC`,
      )
      .all(row.id)
      .map((t) => t.name);
    return serializeFrontmatterPost(row, tags, row.category_slug || '');
  }

  function renderFriendLinksOpml() {
    const settings = getPublicSiteSettings(db);
    const siteName = settings.siteTitle || '山色';
    const rows = db
      .prepare(
        `SELECT name, url, description, category, rss_url
         FROM friend_links
         WHERE status = 'approved' AND rss_url IS NOT NULL AND trim(rss_url) != ''
         ORDER BY category ASC, sort_order ASC, created_at ASC`,
      )
      .all();

    const grouped = new Map();
    for (const row of rows) {
      const cat = String(row.category || '').trim() || 'Independent Blogs';
      let bucket = grouped.get(cat);
      if (!bucket) {
        bucket = [];
        grouped.set(cat, bucket);
      }
      bucket.push(row);
    }

    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<opml version="2.0">',
      '  <head>',
      `    <title>${escapeXml(`${siteName} — Blogroll`)}</title>`,
      `    <dateCreated>${new Date().toUTCString()}</dateCreated>`,
      '    <docs>http://opml.org/spec2.opml</docs>',
      '  </head>',
      '  <body>',
    ];

    for (const [cat, items] of grouped.entries()) {
      const safeCat = escapeXml(cat);
      lines.push(`    <outline text="${safeCat}" title="${safeCat}">`);
      for (const item of items) {
        const name = escapeXml(item.name || item.url);
        const desc = escapeXml(item.description || '');
        const xmlUrl = escapeXml(item.rss_url);
        const htmlUrl = escapeXml(item.url);
        lines.push(
          `      <outline type="rss" text="${name}" title="${name}" description="${desc}" xmlUrl="${xmlUrl}" htmlUrl="${htmlUrl}" />`,
        );
      }
      lines.push('    </outline>');
    }

    lines.push('  </body>', '</opml>');
    return `${lines.join('\n')}\n`;
  }

  function renderForumRssXml(boardSlug = '') {
    const settings = getPublicSiteSettings(db);
    const cleanSlug = String(boardSlug || '').trim().toLowerCase();
    let board = null;
    if (cleanSlug) {
      board = db
        .prepare("SELECT id, slug, name, tagline, description_md FROM circles WHERE slug = ? AND status = 'active' AND visibility = 'public'")
        .get(cleanSlug);
      if (!board) return null;
    }

    const rows = board
      ? db
          .prepare(
            `SELECT t.id, t.title, t.kind, t.content_md, t.created_at, t.updated_at,
                    c.slug AS board_slug, c.name AS board_name,
                    u.display_name AS author_name, u.username AS author_username
             FROM circle_threads t
             JOIN circles c ON c.id = t.circle_id
             JOIN users u ON u.id = t.author_id
             WHERE t.circle_id = ? AND t.status = 'published'
             ORDER BY t.created_at DESC
             LIMIT 40`,
          )
          .all(board.id)
      : db
          .prepare(
            `SELECT t.id, t.title, t.kind, t.content_md, t.created_at, t.updated_at,
                    c.slug AS board_slug, c.name AS board_name,
                    u.display_name AS author_name, u.username AS author_username
             FROM circle_threads t
             JOIN circles c ON c.id = t.circle_id
             JOIN users u ON u.id = t.author_id
             WHERE t.status = 'published' AND c.status = 'active' AND c.visibility = 'public'
             ORDER BY t.created_at DESC
             LIMIT 40`,
          )
          .all();

    const siteTitle = settings.siteTitle || '山色';
    const channelTitle = board ? `${board.name} · ${siteTitle} 论坛` : `${siteTitle} · 社区论坛`;
    const channelLink = board ? `${baseUrl}/f/${encodeURIComponent(board.slug)}` : `${baseUrl}/forum`;
    const selfLink = board ? `${baseUrl}/f/${encodeURIComponent(board.slug)}/rss.xml` : `${baseUrl}/forum/rss.xml`;
    const channelDesc = board
      ? board.tagline || board.description_md || board.name
      : settings.siteDescription || settings.siteSubtitle || siteTitle;

    const items = rows
      .map((th) => {
        const link = `${baseUrl}/t/${encodeURIComponent(th.id)}`;
        const pubDate = new Date(th.created_at).toUTCString();
        // Strictly render public content_md only (never locked_content_md)
        const { html } = renderArticleMarkdown(th.content_md || '');
        const safeCdata = html.replace(/]]>/g, ']]]]><![CDATA[>');
        const excerpt = String(th.content_md || '').replace(/[#>*_`~\[\]()!-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
        return `    <item>
      <title>${escapeXml(th.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <dc:creator>${escapeXml(th.author_name || th.author_username || 'Member')}</dc:creator>
      <category>${escapeXml(th.board_name)}</category>
      <description>${escapeXml(excerpt || th.title)}</description>
      <content:encoded><![CDATA[${safeCdata}]]></content:encoded>
    </item>`;
      })
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(channelTitle)}</title>
    <link>${escapeXml(channelLink)}</link>
    <description>${escapeXml(String(channelDesc).slice(0, 280))}</description>
    <atom:link href="${escapeXml(selfLink)}" rel="self" type="application/rss+xml" />
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${items}
  </channel>
</rss>`;
  }

  function renderThreadMarkdown(threadId) {
    const cleanId = String(threadId || '').trim();
    if (!cleanId || cleanId.length > 64) return null;
    const th = db
      .prepare(
        `SELECT t.id, t.title, t.kind, t.content_md, t.tags_json, t.created_at, t.updated_at,
                t.reply_count, t.view_count,
                c.slug AS board_slug, c.name AS board_name,
                u.display_name AS author_name, u.username AS author_username
         FROM circle_threads t
         JOIN circles c ON c.id = t.circle_id
         JOIN users u ON u.id = t.author_id
         WHERE t.id = ? AND t.status = 'published' AND c.status = 'active' AND c.visibility = 'public'`,
      )
      .get(cleanId);
    if (!th) return null;

    let tags = [];
    try {
      const parsed = JSON.parse(th.tags_json || '[]');
      if (Array.isArray(parsed)) tags = parsed.map((x) => String(x || '').trim()).filter(Boolean);
    } catch {
      /* ignore */
    }

    const replies = db
      .prepare(
        `SELECT r.floor_num, r.body_md, r.created_at, u.display_name, u.username
         FROM circle_replies r
         JOIN users u ON u.id = r.author_id
         WHERE r.thread_id = ? AND r.status = 'published' AND r.parent_id IS NULL
         ORDER BY COALESCE(r.floor_num, 0) ASC, r.created_at ASC
         LIMIT 50`,
      )
      .all(th.id);

    const canonicalUrl = `${baseUrl}/t/${encodeURIComponent(th.id)}`;
    const yamlQuote = (v) => JSON.stringify(String(v ?? ''));
    const frontmatter = [
      '---',
      `title: ${yamlQuote(th.title)}`,
      `id: ${yamlQuote(th.id)}`,
      `board: ${yamlQuote(`${th.board_name} (/f/${th.board_slug})`)}`,
      `kind: ${yamlQuote(th.kind || 'discussion')}`,
      `author: ${yamlQuote(th.author_name || th.author_username || 'Member')}`,
      `created_at: ${yamlQuote(th.created_at)}`,
      `updated_at: ${yamlQuote(th.updated_at || th.created_at)}`,
      ...(tags.length > 0 ? [`tags: [${tags.map(yamlQuote).join(', ')}]`] : []),
      `canonical_url: ${yamlQuote(canonicalUrl)}`,
      '---',
      '',
      `# ${th.title}`,
      '',
      // Strictly omit locked_content_md so paid secrets never leak into public .md mirror
      String(th.content_md || '').trim(),
    ];

    if (replies.length > 0) {
      frontmatter.push('', '---', '', `## Replies (${replies.length})`, '');
      for (const r of replies) {
        const floorLabel = r.floor_num && r.floor_num > 0 ? `#${r.floor_num}` : '-';
        const who = r.display_name || r.username || 'Member';
        frontmatter.push(`### ${floorLabel} · ${who} (${String(r.created_at || '').slice(0, 16).replace('T', ' ')})`, '', String(r.body_md || '').trim(), '');
      }
    }

    return `${frontmatter.join('\n')}\n`;
  }

  return {
    renderHtmlPage,
    renderRssXml,
    renderForumRssXml,
    renderThreadMarkdown,
    renderSitemapXml,
    renderJsonFeed,
    renderLlmsTxt,
    renderPostMarkdown,
    renderFriendLinksOpml,
  };
}
