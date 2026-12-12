import MarkdownIt from 'markdown-it';
import { gravatarAvatarUrl } from './http-utils.mjs';
import { classifyUidVanity } from './uid.mjs';

const SAFE_PROTOCOLS = /^(?:https?:|mailto:|\/(?!\/)|#)/i;
const CALLOUT_TYPES = new Set(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']);

/**
 * Matches the SPA-served frontend route filter in `server/app.mjs` so internal
 * links to SPA routes stay in-app while static assets/feeds/raw `.md` mirrors open natively.
 */
export function isSpaInternalPath(pathname) {
  const raw = String(pathname || '').trim();
  if (!raw.startsWith('/') || raw.startsWith('//')) return false;
  const clean = raw.split(/[?#]/)[0] || '/';
  if (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/api' ||
    clean.startsWith('/api/') ||
    clean.startsWith('/uploads/') ||
    clean.startsWith('/og/') ||
    clean.startsWith('/assets/')
  ) {
    return false;
  }
  if (clean.includes('.') && !clean.startsWith('/u/') && !clean.startsWith('/authors/')) {
    return false;
  }
  return true;
}

function normalizeHttpPort(url) {
  if (!url.port) return url.protocol === 'http:' ? '80' : '443';
  return url.port;
}

function isStandardHttpPort(port) {
  return port === '' || port === '80' || port === '443';
}

export function classifyMarkdownLink(href, siteUrl = process.env.SITE_URL || 'https://example.com') {
  const trimmed = String(href || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) return 'relative';
  try {
    const parsed = new URL(trimmed);
    const site = new URL(String(siteUrl || 'https://example.com'));
    const sameHost = parsed.hostname.toLowerCase() === site.hostname.toLowerCase();
    const samePort =
      normalizeHttpPort(parsed) === normalizeHttpPort(site) ||
      (isStandardHttpPort(parsed.port) && isStandardHttpPort(site.port));
    if (sameHost && samePort) {
      return isSpaInternalPath(parsed.pathname) ? 'internal-spa' : 'internal-file';
    }
  } catch {
    /* treat malformed absolute URLs as external */
  }
  return 'external';
}

function slugifyHeading(raw, counts) {
  const base =
    String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[`~!@#$%^&*()+=[\]{}\\|;:'",.<>/?]+/g, ' ')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80) || 'section';
  const prev = counts.get(base) ?? 0;
  counts.set(base, prev + 1);
  return prev === 0 ? base : `${base}-${prev + 1}`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseFenceMeta(rawInfo) {
  const info = String(rawInfo || '').trim();
  if (!info) return { lang: '', title: '', highlight: '' };

  let rest = info;
  const langMatch = /^([a-z0-9_+#.-]+)/i.exec(rest);
  const lang = langMatch ? langMatch[1].toLowerCase() : '';
  if (langMatch) rest = rest.slice(langMatch[0].length).trim();

  let title = '';
  const titleMatch = /\btitle=(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(rest);
  if (titleMatch) {
    title = (titleMatch[1] || titleMatch[2] || titleMatch[3] || '').trim().slice(0, 120);
    rest = `${rest.slice(0, titleMatch.index)} ${rest.slice(titleMatch.index + titleMatch[0].length)}`.trim();
  }

  let highlight = '';
  const hlMatch = /\{([0-9,\s-]+)\}/.exec(rest);
  if (hlMatch) {
    highlight = hlMatch[1].replace(/\s+/g, '');
    rest = `${rest.slice(0, hlMatch.index)} ${rest.slice(hlMatch.index + hlMatch[0].length)}`.trim();
  }

  // Optional bare filename token like `server/app.mjs`
  if (!title && rest) {
    const bareFile = /^([A-Za-z0-9_./-]+\.[A-Za-z0-9_-]{1,12})\b/.exec(rest);
    if (bareFile) title = bareFile[1].slice(0, 120);
  }

  return { lang, title, highlight };
}

function isMeaningfulCaption(alt) {
  const clean = String(alt || '').trim();
  if (clean.length < 2) return false;
  if (/^(?:img|image|photo|pic|screenshot|screen[_ -]?shot|wechatimg)?[-_\d\s]*\.(?:png|jpe?g|webp|gif|avif)$/i.test(clean)) {
    return false;
  }
  if (/^[a-f0-9-]{20,}$/i.test(clean)) return false;
  return true;
}

const MATH_SYMBOLS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ',
  nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ',
  chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  infty: '∞', sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇',
  pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷', ast: '∗',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
  approx: '≈', equiv: '≡', sim: '∼', propto: '∝',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔',
  Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', mapsto: '↦',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩',
  forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨',
  ldots: '…', dots: '…', cdots: '⋯', quad: ' ', qquad: ' ',
};

const MATH_FUNCS = new Set(['log', 'ln', 'lg', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'max', 'min', 'sup', 'inf', 'lim', 'exp', 'det', 'mod', 'arg', 'deg']);

function renderSimpleMathExpr(raw) {
  let out = escapeHtml(String(raw || '').trim());
  // Preserve escaped underscores & \text{...}/\mathrm{...}/\operatorname{...} using PUA delimiters (no _ or ^)
  const rmBlocks = [];
  out = out.replace(/\\_/g, '\uE001');
  out = out.replace(/\\(?:text|mathrm|operatorname)\{([^{}]+)\}/g, (_m, inner) => {
    const idx = rmBlocks.length;
    rmBlocks.push(inner.replace(/\uE001/g, '_'));
    return `\uE002${idx}\uE003`;
  });
  // Convert \frac{a}{b} & \sqrt{x} (supports 2 passes for simple nesting)
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      '<span class="md-math-frac"><span class="md-math-num">$1</span><span class="md-math-den">$2</span></span>',
    );
    out = out.replace(
      /\\sqrt\{([^{}]+)\}/g,
      '<span class="md-math-sqrt"><span class="md-math-rad-sign">√</span><span class="md-math-rad">$1</span></span>',
    );
  }
  // Superscripts & subscripts
  out = out.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>');
  out = out.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>');
  out = out.replace(/\^([A-Za-z0-9+\-*])/g, '<sup>$1</sup>');
  out = out.replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>');
  // Named LaTeX symbols & functions
  out = out.replace(/\\([A-Za-z]+)/g, (full, cmd) => {
    if (MATH_SYMBOLS[cmd]) return MATH_SYMBOLS[cmd];
    if (MATH_FUNCS.has(cmd)) return `<span class="md-math-fn">${cmd}</span>`;
    return full;
  });
  out = out.replace(/\\[,;:!]/g, ' ').replace(/\\([{}%$#&])/g, '$1');
  if (rmBlocks.length > 0) {
    out = out.replace(/\uE002(\d+)\uE003/g, (_m, idx) => `<span class="md-math-rm">${rmBlocks[Number(idx)] ?? ''}</span>`);
  }
  out = out.replace(/\uE001/g, '_');
  return out;
}

function preprocessMath(source) {
  const blocks = [];
  const inlines = [];
  const lines = String(source || '').split(/\r?\n/);
  const outLines = [];
  let inFence = false;
  let inDisplayMath = false;
  let mathBuf = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inDisplayMath && /^\s*(?:```|~~~)/.test(line)) {
      inFence = !inFence;
      outLines.push(line);
      continue;
    }
    if (inFence) {
      outLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!inDisplayMath && trimmed === '$$') {
      inDisplayMath = true;
      mathBuf = [];
      continue;
    }
    if (inDisplayMath) {
      if (trimmed === '$$') {
        const idx = blocks.length;
        blocks.push(mathBuf.join('\n').trim());
        outLines.push(`%%MATHBLK_${idx}%%`);
        inDisplayMath = false;
        mathBuf = [];
      } else {
        mathBuf.push(line);
      }
      continue;
    }

    // Single-line display math: $$ ... $$
    const singleDisplay = /^\$\$([^$]+)\$\$$/.exec(trimmed);
    if (singleDisplay && singleDisplay[1].trim()) {
      const idx = blocks.length;
      blocks.push(singleDisplay[1].trim());
      outLines.push(`%%MATHBLK_${idx}%%`);
      continue;
    }

    // Inline $...$ outside inline backticks, rejecting currency patterns like $100 ... $200
    const processed = line.replace(
      /(`[^`]*`)|(?<![\\$A-Za-z0-9])\$(?!\s)([^\n$]{1,240}?)(?<!\s)\$(?![0-9])/g,
      (full, inlineCode, expr) => {
        if (inlineCode) return inlineCode;
        if (!expr || /^\d[\d,.]*(?:\s|$)/.test(expr)) return full;
        if (!/[A-Za-z\\^_=+\-*/<>]/.test(expr)) return full;
        const idx = inlines.length;
        inlines.push(expr);
        return `%%MATHINL_${idx}%%`;
      },
    );
    outLines.push(processed);
  }

  if (inDisplayMath) {
    outLines.push('$$', ...mathBuf);
  }

  return { markdown: outLines.join('\n'), blocks, inlines };
}

function hydrateMathTokens(html, blocks, inlines) {
  let out = html;
  if (blocks.length > 0) {
    out = out.replace(/<p>%%MATHBLK_(\d+)%%<\/p>|%%MATHBLK_(\d+)%%/g, (_m, a, b) => {
      const idx = Number(a ?? b);
      const expr = blocks[idx] ?? '';
      return `<div class="md-math-block" role="math" aria-label="${escapeHtml(expr)}">${renderSimpleMathExpr(expr)}</div>`;
    });
  }
  if (inlines.length > 0) {
    out = out.replace(/%%MATHINL_(\d+)%%/g, (_m, a) => {
      const idx = Number(a);
      const expr = inlines[idx] ?? '';
      return `<span class="md-math-inline" role="math" aria-label="${escapeHtml(expr)}">${renderSimpleMathExpr(expr)}</span>`;
    });
  }
  return out;
}

function createBaseMarkdown(options = {}) {
  const md = new MarkdownIt({
    html: false,
    linkify: true,
    breaks: Boolean(options.breaks),
    typographer: false,
  });

  md.validateLink = (url) => {
    const trimmed = String(url || '').trim();
    if (!trimmed) return false;
    return SAFE_PROTOCOLS.test(trimmed);
  };

  // External links open safely in new tab; same-site SPA links stay in-app without target="_blank" or nofollow
  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts));
  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const href = tokens[idx].attrGet('href') || '';
    const linkKind = classifyMarkdownLink(href, env?.siteUrl);
    if (linkKind === 'external') {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer nofollow');
    } else if (linkKind === 'internal-file') {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
    }
    return defaultLinkOpen(tokens, idx, opts, env, self);
  };

  return md;
}

function isFirstPartyMediaUrl(src) {
  const trimmed = String(src || '').trim();
  return (
    (trimmed.startsWith('/uploads/') || trimmed.startsWith('/og/')) &&
    !trimmed.startsWith('//') &&
    !trimmed.includes('..')
  );
}

/**
 * Transforms GitHub-style callouts (> [!NOTE] ...), GFM task list items (- [x] ...),
 * collapsible :::details blocks, heading anchors/TOC, figure captions, and enhanced code fences.
 */
function enhanceArticleMarkdown(md, options = {}) {
  const firstPartyImagesOnly = Boolean(options.firstPartyImagesOnly);
  // Collapsible Swiss details & spoiler container: :::details 标题 ... ::: or :::spoiler 剧透标题 ... :::
  md.block.ruler.before('fence', 'wwwss_details', (state, startLine, endLine, silent) => {
    const startPos = state.bMarks[startLine] + state.tShift[startLine];
    const maxPos = state.eMarks[startLine];
    const firstLine = state.src.slice(startPos, maxPos).trim();
    const openMatch = /^:::(details|spoiler)(?:\s+(.*))?$/i.exec(firstLine);
    if (!openMatch) return false;
    if (silent) return true;

    let nextLine = startLine + 1;
    let foundClose = false;
    while (nextLine < endLine) {
      const pos = state.bMarks[nextLine] + state.tShift[nextLine];
      const max = state.eMarks[nextLine];
      if (state.src.slice(pos, max).trim() === ':::') {
        foundClose = true;
        break;
      }
      nextLine++;
    }
    if (!foundClose) return false;

    const kind = openMatch[1].toLowerCase();
    const summaryText = (openMatch[2] || (kind === 'spoiler' ? '剧透折叠 · 点击展开' : '展开详情')).trim();
    const oldParent = state.parentType;
    const oldLineMax = state.lineMax;
    state.parentType = 'container';
    state.lineMax = nextLine;

    const openTok = state.push('wwwss_details_open', 'details', 1);
    openTok.meta = { summary: summaryText, kind };
    openTok.map = [startLine, nextLine + 1];

    state.md.block.tokenize(state, startLine + 1, nextLine);

    state.push('wwwss_details_close', 'details', -1);

    state.parentType = oldParent;
    state.lineMax = oldLineMax;
    state.line = nextLine + 1;
    return true;
  });

  md.renderer.rules.wwwss_details_open = (tokens, idx) => {
    const meta = tokens[idx].meta || {};
    const summary = escapeHtml(meta.summary || '展开详情');
    const cls = meta.kind === 'spoiler' ? 'md-details md-spoiler' : 'md-details';
    return `<details class="${cls}"><summary>${summary}</summary><div class="md-details-body">`;
  };
  md.renderer.rules.wwwss_details_close = () => '</div></details>\n';

  // Inline spoiler syntax: ||hidden text|| (core ruler handles mid-sentence pipes safely)
  md.core.ruler.after('inline', 'wwwss_inline_spoiler', (state) => {
    const SPOILER_RE = /\|\|([^|\n]+?)\|\|/g;
    for (const blockToken of state.tokens) {
      if (blockToken.type !== 'inline' || !Array.isArray(blockToken.children)) continue;
      const nextChildren = [];
      let changed = false;
      for (const child of blockToken.children) {
        if (child.type !== 'text' || !child.content.includes('||')) {
          nextChildren.push(child);
          continue;
        }
        SPOILER_RE.lastIndex = 0;
        let lastIdx = 0;
        let match;
        let matchedHere = false;
        while ((match = SPOILER_RE.exec(child.content)) !== null) {
          matchedHere = true;
          changed = true;
          if (match.index > lastIdx) {
            const before = new state.Token('text', '', 0);
            before.content = child.content.slice(lastIdx, match.index);
            nextChildren.push(before);
          }
          const open = new state.Token('wwwss_spoiler_open', 'span', 1);
          open.attrSet('class', 'md-inline-spoiler');
          open.attrSet('tabindex', '0');
          open.attrSet('role', 'button');
          const inner = new state.Token('text', '', 0);
          inner.content = match[1];
          const close = new state.Token('wwwss_spoiler_close', 'span', -1);
          nextChildren.push(open, inner, close);
          lastIdx = match.index + match[0].length;
        }
        if (!matchedHere) {
          nextChildren.push(child);
        } else if (lastIdx < child.content.length) {
          const after = new state.Token('text', '', 0);
          after.content = child.content.slice(lastIdx);
          nextChildren.push(after);
        }
      }
      if (changed) blockToken.children = nextChildren;
    }
  });

  // Task list checkboxes inside list items
  md.core.ruler.after('inline', 'wwwss_task_lists', (state) => {
    const tokens = state.tokens;
    for (let i = 2; i < tokens.length; i++) {
      if (
        tokens[i].type === 'inline' &&
        tokens[i - 1].type === 'paragraph_open' &&
        tokens[i - 2].type === 'list_item_open'
      ) {
        const match = /^\[([ xX])\]\s+/.exec(tokens[i].content);
        if (match) {
          const checked = match[1].toLowerCase() === 'x';
          tokens[i].content = tokens[i].content.slice(match[0].length);
          if (tokens[i].children && tokens[i].children[0]?.type === 'text') {
            tokens[i].children[0].content = tokens[i].children[0].content.replace(/^\[([ xX])\]\s+/, '');
          }
          tokens[i - 2].attrJoin('class', 'md-task-item');
          const box = new state.Token('html_inline', '', 0);
          box.content = `<input class="md-task-box" type="checkbox" disabled${checked ? ' checked' : ''} aria-label="${checked ? 'Completed' : 'Incomplete'}" />`;
          tokens[i].children?.unshift(box);
        }
      }
    }
  });

  // GitHub-style callout blockquotes (> [!NOTE] ...)
  md.core.ruler.after('wwwss_task_lists', 'wwwss_callouts', (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length - 2; i++) {
      if (
        tokens[i].type === 'blockquote_open' &&
        tokens[i + 1].type === 'paragraph_open' &&
        tokens[i + 2].type === 'inline'
      ) {
        const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|\s+)?/i.exec(tokens[i + 2].content);
        if (match) {
          const kind = match[1].toUpperCase();
          if (!CALLOUT_TYPES.has(kind)) continue;
          tokens[i].attrJoin('class', `md-callout md-callout-${kind.toLowerCase()}`);
          tokens[i].attrSet('data-callout', kind);
          const firstChild = tokens[i + 2].children?.[0];
          if (firstChild && firstChild.type === 'text') {
            firstChild.content = firstChild.content.replace(
              /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i,
              '',
            );
            if (!firstChild.content && tokens[i + 2].children[1]?.type === 'softbreak') {
              tokens[i + 2].children.splice(0, 2);
            }
          }
          const badge = new state.Token('html_inline', '', 0);
          badge.content = `<span class="md-callout-label">${kind}</span>`;
          tokens[i + 2].children?.unshift(badge);
        }
      }
    }
  });

  // Deterministic heading anchors + TOC extraction into env.toc
  md.core.ruler.after('wwwss_callouts', 'wwwss_headings_toc', (state) => {
    const toc = [];
    const counts = new Map();
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length - 1; i++) {
      if (tokens[i].type === 'heading_open' && tokens[i + 1].type === 'inline') {
        const level = Number(tokens[i].tag.slice(1));
        const plain = tokens[i + 1].children
          ? tokens[i + 1].children
              .filter((c) => c.type === 'text' || c.type === 'code_inline')
              .map((c) => c.content)
              .join('')
          : tokens[i + 1].content;
        const id = slugifyHeading(plain, counts);
        tokens[i].attrSet('id', id);
        if (level >= 2 && level <= 4) {
          toc.push({ level, id, text: plain.trim() });
        }
      }
    }
    state.env.toc = toc;
  });

  // Standalone block images with descriptive alt -> Swiss architectural <figure class="md-figure"> + FIG.XX caption
  md.core.ruler.after('wwwss_headings_toc', 'wwwss_figures', (state) => {
    const tokens = state.tokens;
    let figIndex = 0;
    for (let i = 0; i < tokens.length - 2; i++) {
      if (
        tokens[i].type === 'paragraph_open' &&
        tokens[i + 1].type === 'inline' &&
        tokens[i + 2].type === 'paragraph_close' &&
        tokens[i + 1].children?.length === 1 &&
        tokens[i + 1].children[0].type === 'image'
      ) {
        const prevType = i > 0 ? tokens[i - 1].type : '';
        if (
          prevType === 'list_item_open' ||
          prevType === 'td_open' ||
          prevType === 'th_open' ||
          prevType === 'blockquote_open'
        ) {
          continue;
        }
        const imgTok = tokens[i + 1].children[0];
        if (firstPartyImagesOnly && !isFirstPartyMediaUrl(imgTok.attrGet('src'))) {
          continue;
        }
        const alt = (imgTok.children || [])
          .map((c) => c.content)
          .join('')
          .trim() || String(imgTok.content || '').trim();
        if (!isMeaningfulCaption(alt)) continue;
        figIndex += 1;
        const figCode = `FIG.${String(figIndex).padStart(2, '0')}`;
        tokens[i].tag = 'figure';
        tokens[i].attrJoin('class', 'md-figure');
        tokens[i + 2].tag = 'figure';
        const cap = new state.Token('html_inline', '', 0);
        cap.content = `<figcaption class="md-figcaption"><span class="md-fig-index">${figCode}</span><span class="md-fig-sep" aria-hidden="true">//</span><span class="md-fig-text">${escapeHtml(alt)}</span></figcaption>`;
        tokens[i + 1].children.push(cap);
      }
    }
  });

  // Wrap fenced code blocks with clean Swiss header markup (supports title="..." and {2,5-7} highlight ranges)
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const { lang, title, highlight } = parseFenceMeta(token.info);
    const code = escapeHtml(token.content);
    const lineCount = token.content.replace(/\r?\n$/, '').split(/\r?\n/).length;
    const label = lang ? lang.toUpperCase() : 'TEXT';
    const titleHtml = title ? `<span class="md-code-title">${escapeHtml(title)}</span>` : '';
    const titleAttr = title ? ` data-title="${escapeHtml(title)}"` : '';
    const hlAttr = highlight ? ` data-highlight="${escapeHtml(highlight)}"` : '';
    return `<div class="md-code-block" data-lang="${escapeHtml(lang)}"${titleAttr}${hlAttr} data-lines="${lineCount}"><div class="md-code-head"><div class="md-code-ident"><span class="md-code-lang">${escapeHtml(label)}</span>${titleHtml}</div></div><pre><code class="language-${escapeHtml(lang || 'plaintext')}">${code}</code></pre></div>`;
  };

  // Lazy-load images safely + inject width/height when known from media library to eliminate CLS
  if (firstPartyImagesOnly) {
    // Enforce first-party image policy: only /uploads/... and /og/... render as <img>; external URLs degrade to clickable links (preventing IP leaks)
    md.renderer.rules.image = (tokens, idx, _opts, env) => {
      const token = tokens[idx];
      const src = String(token.attrGet('src') || '').trim();
      const alt = escapeHtml(token.content || '');
      if (isFirstPartyMediaUrl(src)) {
        const dims = env?.mediaDims?.get?.(src);
        const dimAttrs =
          dims?.width && dims?.height
            ? ` width="${escapeHtml(String(dims.width))}" height="${escapeHtml(String(dims.height))}"`
            : '';
        return `<img src="${escapeHtml(src)}" alt="${alt}"${dimAttrs} loading="lazy" decoding="async" />`;
      }
      if (/^https?:\/\//i.test(src)) {
        const label = alt ? `[image: ${alt}]` : `[image: ${escapeHtml(src)}]`;
        return `<a href="${escapeHtml(src)}" target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
      }
      return alt ? `[image: ${alt}]` : '';
    };
  } else {
    const defaultImg =
      md.renderer.rules.image || ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts));
    md.renderer.rules.image = (tokens, idx, opts, env, self) => {
      tokens[idx].attrSet('loading', 'lazy');
      tokens[idx].attrSet('decoding', 'async');
      const src = tokens[idx].attrGet('src') || '';
      const dims = env?.mediaDims?.get?.(src);
      if (dims?.width && dims?.height) {
        if (!tokens[idx].attrGet('width')) tokens[idx].attrSet('width', String(dims.width));
        if (!tokens[idx].attrGet('height')) tokens[idx].attrSet('height', String(dims.height));
      }
      return defaultImg(tokens, idx, opts, env, self);
    };
  }

  return md;
}

/**
 * Lightweight footnotes support ([^id] references + [^id]: definitions at bottom).
 */
function preprocessFootnotes(source) {
  const defs = new Map();
  const lines = String(source || '').split(/\r?\n/);
  const bodyLines = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(?:```|~~~)/.test(line)) {
      inFence = !inFence;
      bodyLines.push(line);
      continue;
    }
    if (!inFence) {
      const defMatch = /^\[\^([a-zA-Z0-9_-]{1,32})\]:\s+(.+)$/.exec(line);
      if (defMatch) {
        defs.set(defMatch[1], defMatch[2].trim());
        continue;
      }
    }
    bodyLines.push(line);
  }
  if (!defs.size) return { markdown: source, footnotes: [] };
  const ordered = [];
  const seen = new Map();
  let fenceFlag = false;
  const processedLines = bodyLines.map((line) => {
    if (/^\s*(?:```|~~~)/.test(line)) {
      fenceFlag = !fenceFlag;
      return line;
    }
    if (fenceFlag) return line;
    return line.replace(/(`[^`]*`)|\[\^([a-zA-Z0-9_-]{1,32})\]/g, (full, inlineCode, id) => {
      if (inlineCode) return inlineCode;
      if (!defs.has(id)) return full;
      if (!seen.has(id)) {
        seen.set(id, ordered.length + 1);
        ordered.push({ id, index: ordered.length + 1, text: defs.get(id) });
      }
      const idx = seen.get(id);
      return `%%FNREF_${idx}_${id}%%`;
    });
  });
  return { markdown: processedLines.join('\n'), footnotes: ordered };
}

const articleMd = enhanceArticleMarkdown(createBaseMarkdown({ breaks: false }));

const commentMd = (() => {
  const md = createBaseMarkdown({ breaks: true });
  // Keep replies/comments safe (no raw HTML, no arbitrary external <img> IP leaks)
  // while supporting headings (demoted to h4-h6), GFM tables, horizontal rules, and task lists.
  md.disable(['image', 'html_block', 'html_inline']);

  // Demote headings inside replies/comments so they never hijack page h1-h3 outline
  md.core.ruler.after('block', 'wwwss_comment_heading_demote', (state) => {
    for (const tok of state.tokens) {
      if (tok.type === 'heading_open' || tok.type === 'heading_close') {
        const orig = Number(tok.tag.slice(1)) || 2;
        const mapped = orig <= 2 ? 4 : orig === 3 ? 5 : 6;
        tok.tag = `h${mapped}`;
        if (tok.type === 'heading_open') {
          const tier = orig <= 1 ? 'md-c-h1' : orig === 2 ? 'md-c-h2' : orig === 3 ? 'md-c-h3' : 'md-c-h4';
          tok.attrJoin('class', tier);
        }
      }
    }
  });

  // Support GFM task list checkboxes inside replies/comments
  md.core.ruler.after('inline', 'wwwss_comment_task_lists', (state) => {
    const tokens = state.tokens;
    for (let i = 2; i < tokens.length; i++) {
      if (
        tokens[i].type === 'inline' &&
        tokens[i - 1].type === 'paragraph_open' &&
        tokens[i - 2].type === 'list_item_open'
      ) {
        const match = /^\[([ xX])\]\s+/.exec(tokens[i].content);
        if (match) {
          const checked = match[1].toLowerCase() === 'x';
          tokens[i].content = tokens[i].content.slice(match[0].length);
          if (tokens[i].children && tokens[i].children[0]?.type === 'text') {
            tokens[i].children[0].content = tokens[i].children[0].content.replace(/^\[([ xX])\]\s+/, '');
          }
          tokens[i - 2].attrJoin('class', 'md-task-item');
          const box = new state.Token('html_inline', '', 0);
          box.content = `<input class="md-task-box" type="checkbox" disabled${checked ? ' checked' : ''} aria-label="${checked ? 'Completed' : 'Incomplete'}" />`;
          tokens[i].children?.unshift(box);
        }
      }
    }
  });

  return md;
})();

function renderRichCommentMarkdown(source, options = {}) {
  const { markdown, blocks, inlines } = preprocessMath(String(source || ''));
  const env = options.siteUrl ? { siteUrl: options.siteUrl } : {};
  const html = commentMd.render(markdown, env);
  return hydrateMathTokens(html, blocks, inlines);
}

const threadMd = (() => {
  const md = enhanceArticleMarkdown(createBaseMarkdown({ breaks: true }), {
    firstPartyImagesOnly: true,
  });
  md.disable(['html_block', 'html_inline']);
  return md;
})();

function renderEnhancedMarkdownWith(mdInstance, source, options = {}) {
  const { markdown: fnMd, footnotes } = preprocessFootnotes(source);
  const { markdown, blocks: mathBlocks, inlines: mathInlines } = preprocessMath(fnMd);
  const env = {
    toc: [],
    mediaDims: options.mediaDims || null,
    siteUrl: options.siteUrl || undefined,
  };
  let html = mdInstance.render(markdown, env);
  html = hydrateMathTokens(html, mathBlocks, mathInlines);
  if (footnotes.length > 0) {
    html = html.replace(/%%FNREF_(\d+)_([a-zA-Z0-9_-]+)%%/g, (_m, idx, id) => {
      const safeId = escapeHtml(id);
      return `<sup class="md-fn-ref" id="fnref-${safeId}" data-fn-id="${safeId}"><a href="#fn-${safeId}">[${idx}]</a></sup>`;
    });
    const fnEnv = options.siteUrl ? { siteUrl: options.siteUrl } : {};
    const items = footnotes
      .map((fn) => {
        const rendered = commentMd.renderInline(fn.text, fnEnv);
        const safeId = escapeHtml(fn.id);
        return `<li id="fn-${safeId}" data-fn-body="1"><span class="md-fn-content">${rendered}</span> <a class="md-fn-back" href="#fnref-${safeId}" aria-label="Back to reference">↩</a></li>`;
      })
      .join('');
    html += `<section class="md-footnotes" aria-label="Footnotes"><ol>${items}</ol></section>`;
  }
  return { html, toc: env.toc || [] };
}

export function renderThreadMarkdown(source, options = {}) {
  return renderEnhancedMarkdownWith(threadMd, String(source || ''), options).html;
}

export function renderReplyMarkdown(source, options = {}) {
  return renderRichCommentMarkdown(source, options);
}

export function renderArticleMarkdown(source, options = {}) {
  return renderEnhancedMarkdownWith(articleMd, source, options);
}

export function renderCommentMarkdown(source, options = {}) {
  return renderRichCommentMarkdown(source, options);
}

/* ── Live DB-Verified @mention Hydration for Rendered Markdown HTML ────────── */

const MENTION_SKIP_TAGS = new Set(['a', 'code', 'pre', 'kbd', 'svg', 'script', 'style', 'textarea']);
const MENTION_TEXT_RE = /(^|[^A-Za-z0-9._%+@-])@([a-z0-9][a-z0-9_-]{1,31})(?![A-Za-z0-9_-])/gi;
const MENTION_STAFF_ROLES = new Set(['admin', 'editor', 'moderator']);

function walkHtmlTextSegments(html, onText) {
  const segments = html.split(/(<[^>]+>)/g);
  const depths = Object.create(null);
  let skipCount = 0;

  return segments.map((seg) => {
    if (!seg) return '';
    if (seg.startsWith('<')) {
      const m = /^<\s*(\/?)\s*([a-z][a-z0-9-]*)\b/i.exec(seg);
      if (m) {
        const isClosing = Boolean(m[1]);
        const tag = m[2].toLowerCase();
        const isSelfClosing = !isClosing && /\/\s*>$/.test(seg);
        if (MENTION_SKIP_TAGS.has(tag) && !isSelfClosing) {
          const prev = depths[tag] || 0;
          if (isClosing) {
            if (prev > 0) {
              depths[tag] = prev - 1;
              if (depths[tag] === 0) skipCount = Math.max(0, skipCount - 1);
            }
          } else {
            if (prev === 0) skipCount += 1;
            depths[tag] = prev + 1;
          }
        }
      }
      return seg;
    }
    if (skipCount > 0 || !seg.includes('@')) return seg;
    return onText(seg);
  });
}

export function collectMentionHandlesFromHtml(html, outSet = new Set()) {
  if (!html || typeof html !== 'string' || !html.includes('@')) return outSet;
  walkHtmlTextSegments(html, (text) => {
    MENTION_TEXT_RE.lastIndex = 0;
    let m;
    while ((m = MENTION_TEXT_RE.exec(text)) !== null) {
      outSet.add(m[2].toLowerCase());
    }
    return text;
  });
  return outSet;
}

export function lookupMentionUsers(db, handles) {
  const map = new Map();
  if (!db) return map;
  const list = [...new Set(Array.from(handles || [], (h) => String(h || '').trim().toLowerCase()).filter(Boolean))].slice(
    0,
    120,
  );
  if (list.length === 0) return map;

  const placeholders = list.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT id, uid, username, display_name, email, avatar_url, role, COALESCE(is_ai, 0) AS is_ai
       FROM users
       WHERE status = 'active' AND LOWER(username) IN (${placeholders})`,
    )
    .all(...list);

  for (const row of rows) {
    const isAi = Boolean(row.is_ai);
    const isStaff = !isAi && MENTION_STAFF_ROLES.has(row.role);
    const uidMeta = !isAi && row.uid != null ? classifyUidVanity(db, row.uid) : { uid: null, isVanityUid: false, uidLabel: '' };
    const username = String(row.username || '').trim();
    if (!username) continue;
    const displayName = String(row.display_name || '').trim() || username;
    const avatarUrl = isAi ? '' : row.avatar_url || gravatarAvatarUrl(row.email || '') || '';
    const kind = isAi ? 'ai' : isStaff ? 'author' : 'member';
    map.set(username.toLowerCase(), {
      id: row.id,
      username,
      displayName,
      avatarUrl,
      role: isAi ? 'ai' : row.role || 'member',
      kind,
      uid: uidMeta.uid,
      isVanityUid: Boolean(uidMeta.isVanityUid),
      uidLabel: uidMeta.uidLabel || '',
      profileUrl: isAi
        ? '/u/ai'
        : isStaff
          ? `/authors/${encodeURIComponent(username)}`
          : `/u/${encodeURIComponent(username)}`,
    });
  }
  return map;
}

function renderMentionAnchor(user) {
  const label = user.displayName || user.username;
  const aria = label !== user.username ? `@${user.username} (${label})` : `@${user.username}`;
  const cls =
    user.kind === 'ai'
      ? 'md-mention md-mention-ai'
      : user.kind === 'author'
        ? 'md-mention md-mention-author'
        : 'md-mention md-mention-member';
  const attrs = [
    `href="${escapeHtml(user.profileUrl)}"`,
    `class="${cls}"`,
    `data-mention-handle="${escapeHtml(user.username)}"`,
    `data-mention-kind="${user.kind}"`,
    `data-mention-name="${escapeHtml(label)}"`,
    `data-mention-role="${escapeHtml(user.role)}"`,
    `data-mention-seed="${escapeHtml(user.id)}"`,
  ];
  if (user.uid != null) {
    attrs.push(`data-mention-uid="${escapeHtml(String(user.uid))}"`);
    if (user.isVanityUid) attrs.push('data-mention-vanity="1"');
    if (user.uidLabel) attrs.push(`data-mention-uid-label="${escapeHtml(user.uidLabel)}"`);
  }
  if (user.avatarUrl) {
    attrs.push(`data-mention-avatar="${escapeHtml(user.avatarUrl)}"`);
  }
  attrs.push(`aria-label="${escapeHtml(aria)}"`);
  return `<a ${attrs.join(' ')}><span class="md-mention-sigil" aria-hidden="true">@</span><span class="md-mention-label">${escapeHtml(label)}</span></a>`;
}

export function hydrateMentionsInHtml(db, html, preloadedUsers = null) {
  if (!html || typeof html !== 'string' || !html.includes('@')) return html;
  let userMap = preloadedUsers;
  if (!userMap) {
    const handles = collectMentionHandlesFromHtml(html);
    if (handles.size === 0) return html;
    userMap = lookupMentionUsers(db, handles);
  }
  if (!userMap || userMap.size === 0) return html;

  return walkHtmlTextSegments(html, (text) =>
    text.replace(MENTION_TEXT_RE, (full, prefix, rawHandle) => {
      const user = userMap.get(String(rawHandle || '').toLowerCase());
      if (!user) return full;
      return `${prefix}${renderMentionAnchor(user)}`;
    }),
  ).join('');
}

export function hydrateMentionsBatch(db, htmlList) {
  if (!Array.isArray(htmlList) || htmlList.length === 0) return [];
  const handles = new Set();
  for (const h of htmlList) {
    collectMentionHandlesFromHtml(h, handles);
  }
  if (handles.size === 0) return htmlList;
  const userMap = lookupMentionUsers(db, handles);
  if (userMap.size === 0) return htmlList;
  return htmlList.map((h) => hydrateMentionsInHtml(db, h, userMap));
}

export function computeReadingMetrics(markdown) {
  const stripped = String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_~\-|]/g, ' ');
  const cjkChars = (stripped.match(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g) || []).length;
  const latinWords = (stripped.replace(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  const wordCount = cjkChars + latinWords;
  const readingMinutes = Math.max(1, Math.ceil(cjkChars / 320 + latinWords / 220));
  return { wordCount, readingMinutes };
}

export function deriveExcerpt(markdown, maxLen = 180) {
  const cleaned = String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*:::details.*$/gim, ' ')
    .replace(/^\s*:::\s*$/gm, ' ')
    .replace(/^\s*#{1,6}\s+.*$/gm, ' ')
    .replace(/^\s*(?:[-*_]\s*){3,}$/gm, ' ')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/^\[\^[a-zA-Z0-9_-]+\]:.*$/gm, ' ')
    .replace(/\[\^[a-zA-Z0-9_-]+\]/g, '')
    .replace(/\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/gi, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[>\-*+\d.\s]+/gm, '')
    .replace(/[`*_~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const plain = cleaned;
  const chars = [...plain];
  if (chars.length <= maxLen) return plain;
  const sliced = chars.slice(0, maxLen).join('');
  // Prefer ending cleanly on sentence punctuation if within the last 45% of maxLen
  const sentenceIdx = Math.max(
    sliced.lastIndexOf('。'),
    sliced.lastIndexOf('！'),
    sliced.lastIndexOf('？'),
    sliced.lastIndexOf('. '),
    sliced.lastIndexOf('! '),
    sliced.lastIndexOf('? '),
  );
  if (sentenceIdx >= Math.floor(maxLen * 0.55)) {
    return sliced.slice(0, sentenceIdx + 1).trim();
  }
  return `${sliced.trim()}…`;
}

/* ── YAML Frontmatter Parse / Serialize (for Markdown Bulk Import/Export) ─── */

export function serializeFrontmatterPost(post) {
  const lines = ['---'];
  const yamlStr = (v) => JSON.stringify(String(v ?? ''));
  lines.push(`title: ${yamlStr(post.title)}`);
  lines.push(`slug: ${yamlStr(post.slug)}`);
  lines.push(`status: ${yamlStr(post.status)}`);
  lines.push(`lang: ${yamlStr(post.lang || 'zh')}`);
  if (post.categorySlug) lines.push(`category: ${yamlStr(post.categorySlug)}`);
  if (Array.isArray(post.tags) && post.tags.length) {
    lines.push(`tags: [${post.tags.map((t) => yamlStr(t)).join(', ')}]`);
  }
  if (post.excerpt) lines.push(`excerpt: ${yamlStr(post.excerpt)}`);
  if (post.coverUrl) lines.push(`cover: ${yamlStr(post.coverUrl)}`);
  if (post.pinned) lines.push('pinned: true');
  if (post.allowComments === false) lines.push('allowComments: false');
  if (post.publishedAt) lines.push(`publishedAt: ${yamlStr(post.publishedAt)}`);
  if (post.scheduledAt) lines.push(`scheduledAt: ${yamlStr(post.scheduledAt)}`);
  if (post.seoTitle) lines.push(`seoTitle: ${yamlStr(post.seoTitle)}`);
  if (post.seoDescription) lines.push(`seoDescription: ${yamlStr(post.seoDescription)}`);
  lines.push('---', '');
  return `${lines.join('\n')}${post.contentMd || ''}\n`;
}

export function parseFrontmatterMarkdown(raw) {
  const text = String(raw || '').replace(/^\uFEFF/, '');
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!match) {
    return { meta: {}, content: text.trim() };
  }
  const meta = {};
  const lines = match[1].split(/\r?\n/);
  let currentArrayKey = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('- ') && currentArrayKey) {
      meta[currentArrayKey].push(unquoteYaml(line.slice(2).trim()));
      continue;
    }
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = kv[1];
    const val = kv[2].trim();
    if (!val) {
      meta[key] = [];
      currentArrayKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      currentArrayKey = null;
      const inner = val.slice(1, -1).trim();
      meta[key] = inner ? inner.split(',').map((item) => unquoteYaml(item.trim())).filter(Boolean) : [];
    } else if (val === 'true' || val === 'false') {
      currentArrayKey = null;
      meta[key] = val === 'true';
    } else {
      currentArrayKey = null;
      meta[key] = unquoteYaml(val);
    }
  }
  return { meta, content: match[2].trim() };
}

function unquoteYaml(value) {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    if (value.startsWith('"')) {
      try {
        return JSON.parse(value);
      } catch {
        return value.slice(1, -1);
      }
    }
    return value.slice(1, -1);
  }
  return value;
}
