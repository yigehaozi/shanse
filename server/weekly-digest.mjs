import { getBizDate, getIsoWeekday, getIsoWeekKey, shiftBizDate } from './economy-config.mjs';
import { writeAuditLog } from './http-utils.mjs';
import { getRawSetting, getSiteSettings, setRawSetting } from './settings.mjs';

export const DEFAULT_WEEKLY_DIGEST_CONFIG = {
  enabled: false,
  dayOfWeek: 1, // ISO weekday: 1 = Monday .. 7 = Sunday
  hour: 9, // Local hour 0..23 in timezone
  timezone: 'Asia/Shanghai',
  subjectPrefix: '山色周刊',
  maxPosts: 5,
  maxThreads: 6,
  lastSentWeek: '',
  lastSentAt: '',
  lastSentCount: 0,
  lastSentSubject: '',
};

const SETTING_KEY = 'weeklyDigest';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripMarkdownPreview(md, maxLen = 140) {
  const clean = String(md ?? '')
    .replace(/:::spoiler(?:\[[^\]]*\])?[\s\S]*?:::/g, '[剧透内容已折叠]')
    .replace(/\|\|[^|]+\|\|/g, '[已隐藏]')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function normalizeWeeklyDigestConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const dayRaw = Math.round(Number(src.dayOfWeek));
  const hourRaw = Math.round(Number(src.hour));
  const maxPostsRaw = Math.round(Number(src.maxPosts));
  const maxThreadsRaw = Math.round(Number(src.maxThreads));
  const prefix = String(src.subjectPrefix ?? DEFAULT_WEEKLY_DIGEST_CONFIG.subjectPrefix)
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 48);

  return {
    enabled: Boolean(src.enabled),
    dayOfWeek: Number.isFinite(dayRaw) && dayRaw >= 1 && dayRaw <= 7 ? dayRaw : DEFAULT_WEEKLY_DIGEST_CONFIG.dayOfWeek,
    hour: Number.isFinite(hourRaw) && hourRaw >= 0 && hourRaw <= 23 ? hourRaw : DEFAULT_WEEKLY_DIGEST_CONFIG.hour,
    timezone: 'Asia/Shanghai',
    subjectPrefix: prefix || DEFAULT_WEEKLY_DIGEST_CONFIG.subjectPrefix,
    maxPosts: Number.isFinite(maxPostsRaw) ? Math.min(15, Math.max(1, maxPostsRaw)) : DEFAULT_WEEKLY_DIGEST_CONFIG.maxPosts,
    maxThreads: Number.isFinite(maxThreadsRaw) ? Math.min(20, Math.max(1, maxThreadsRaw)) : DEFAULT_WEEKLY_DIGEST_CONFIG.maxThreads,
    lastSentWeek: typeof src.lastSentWeek === 'string' ? src.lastSentWeek.slice(0, 16) : '',
    lastSentAt: typeof src.lastSentAt === 'string' ? src.lastSentAt.slice(0, 40) : '',
    lastSentCount: Math.max(0, Math.round(Number(src.lastSentCount || 0)) || 0),
    lastSentSubject: typeof src.lastSentSubject === 'string' ? src.lastSentSubject.slice(0, 160) : '',
  };
}

export function getWeeklyDigestConfig(db) {
  return normalizeWeeklyDigestConfig(getRawSetting(db, SETTING_KEY, DEFAULT_WEEKLY_DIGEST_CONFIG));
}

export function saveWeeklyDigestConfig(db, patch = {}) {
  const current = getWeeklyDigestConfig(db);
  const merged = normalizeWeeklyDigestConfig({ ...current, ...patch });
  setRawSetting(db, SETTING_KEY, merged, false);
  return merged;
}

export function getLocalHourInTimezone(dateInput = new Date(), timezone = 'Asia/Shanghai') {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Asia/Shanghai',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(d);
    const h = Number(parts.find((p) => p.type === 'hour')?.value);
    if (Number.isFinite(h)) return h % 24;
  } catch {
    /* fallback below */
  }
  return d.getUTCHours();
}

export function compileWeeklyDigest(db, siteUrl, cfgOverride = null, nowDate = new Date()) {
  const cfg = cfgOverride ? normalizeWeeklyDigestConfig(cfgOverride) : getWeeklyDigestConfig(db);
  const settings = getSiteSettings(db);
  const siteTitle = settings.siteTitle || '山色';
  const baseUrl = String(siteUrl || 'https://example.com').replace(/\/+$/, '');
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const cutoffIso = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const bizDate = getBizDate(now, cfg.timezone);
  const weekKey = getIsoWeekKey(bizDate);
  const periodStart = shiftBizDate(bizDate, -6);
  const periodLabel = `${periodStart} ~ ${bizDate}`;

  const postRows = db
    .prepare(
      `SELECT p.id, p.slug, p.title, p.excerpt, p.content_md, p.published_at,
              p.view_count, p.reading_minutes, c.name AS category_name
       FROM posts p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.status = 'published'
         AND COALESCE(p.access_password_hash, '') = ''
         AND COALESCE(p.published_at, p.created_at) >= ?
       ORDER BY p.pinned DESC, p.view_count DESC, p.published_at DESC
       LIMIT ?`,
    )
    .all(cutoffIso, cfg.maxPosts);

  const threadRows = db
    .prepare(
      `SELECT t.id, t.title, t.content_md, t.featured, t.reply_count, t.reaction_count,
              t.view_count, t.created_at, c.name AS circle_name, c.slug AS circle_slug,
              u.display_name AS author_name, u.username AS author_username
       FROM circle_threads t
       JOIN circles c ON c.id = t.circle_id
       JOIN users u ON u.id = t.author_id
       WHERE t.status = 'published'
         AND c.status = 'active'
         AND c.visibility = 'public'
         AND t.created_at >= ?
       ORDER BY t.featured DESC, (t.reply_count * 3 + t.reaction_count * 2 + t.view_count / 20) DESC, t.created_at DESC
       LIMIT ?`,
    )
    .all(cutoffIso, cfg.maxThreads);

  const posts = postRows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: (row.excerpt || '').trim() || stripMarkdownPreview(row.content_md, 140),
    categoryName: row.category_name || '',
    url: `${baseUrl}/posts/${encodeURIComponent(row.slug)}`,
    publishedAt: row.published_at,
    viewCount: Number(row.view_count || 0),
    readingMinutes: Number(row.reading_minutes || 1),
  }));

  const threads = threadRows.map((row) => ({
    id: row.id,
    title: row.title,
    excerpt: stripMarkdownPreview(row.content_md, 130),
    circleName: row.circle_name,
    circleSlug: row.circle_slug,
    authorName: row.author_name || row.author_username || '匿名',
    url: `${baseUrl}/t/${encodeURIComponent(row.id)}`,
    featured: Boolean(row.featured),
    replyCount: Number(row.reply_count || 0),
    reactionCount: Number(row.reaction_count || 0),
    viewCount: Number(row.view_count || 0),
    createdAt: row.created_at,
  }));

  const subject = `[${siteTitle}] ${cfg.subjectPrefix} · ${weekKey}（${posts.length} 篇长文 · ${threads.length} 条热议）`;

  const postHtmlBlocks = posts.length
    ? `<h2 style="margin:20px 0 10px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;font-family:ui-monospace,Menlo,monospace;color:#71716A;border-bottom:1px solid #D8D8D0;padding-bottom:6px;">本周精选长文 (${posts.length})</h2>
       ${posts
         .map(
           (p, i) => `<div style="margin:0 0 14px;padding:12px 14px;background:#F5F5F0;border-left:3px solid #FF4D00;">
             <div style="font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#71716A;margin-bottom:4px;">0${i + 1}${p.categoryName ? ` · ${escapeHtml(p.categoryName)}` : ''} · 约 ${p.readingMinutes} 分钟</div>
             <a href="${escapeHtml(p.url)}" style="display:block;font-size:15px;font-weight:700;color:#101010;text-decoration:none;margin-bottom:6px;">${escapeHtml(p.title)}</a>
             ${p.excerpt ? `<p style="margin:0;font-size:13px;line-height:1.6;color:#33332E;">${escapeHtml(p.excerpt)}</p>` : ''}
           </div>`,
         )
         .join('')}`
    : '';

  const threadHtmlBlocks = threads.length
    ? `<h2 style="margin:22px 0 10px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;font-family:ui-monospace,Menlo,monospace;color:#71716A;border-bottom:1px solid #D8D8D0;padding-bottom:6px;">社区热门讨论 (${threads.length})</h2>
       ${threads
         .map(
           (t) => `<div style="margin:0 0 12px;padding:11px 14px;border:1px solid #D8D8D0;background:#FFFFFF;">
             <div style="font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#71716A;margin-bottom:4px;">${t.featured ? '[精选] ' : ''}${escapeHtml(t.circleName)} · @${escapeHtml(t.authorName)} · ${t.replyCount} 回复</div>
             <a href="${escapeHtml(t.url)}" style="display:block;font-size:14px;font-weight:700;color:#101010;text-decoration:none;margin-bottom:4px;">${escapeHtml(t.title)}</a>
             ${t.excerpt ? `<p style="margin:0;font-size:12.5px;line-height:1.55;color:#4A4A44;">${escapeHtml(t.excerpt)}</p>` : ''}
           </div>`,
         )
         .join('')}`
    : '';

  const htmlTemplate = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#F0F0EA;color:#101010;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#FCFCFA;border:2px solid #101010;">
    <tr>
      <td style="padding:18px 24px;border-bottom:1px solid #D8D8D0;background:#101010;color:#FCFCFA;font-family:ui-monospace,Menlo,monospace;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">
        <span style="display:inline-block;width:8px;height:8px;background:#FF4D00;margin-right:10px;vertical-align:middle;"></span>${escapeHtml(siteTitle)} // WEEKLY DIGEST · ${escapeHtml(weekKey)}
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <h1 style="margin:0 0 6px;font-size:20px;line-height:1.35;color:#101010;">${escapeHtml(cfg.subjectPrefix)} · ${escapeHtml(weekKey)}</h1>
        <p style="margin:0 0 18px;font-size:13px;color:#71716A;font-family:ui-monospace,Menlo,monospace;">统计周期：${escapeHtml(periodLabel)} · 自动精选汇总</p>
        ${postHtmlBlocks}
        ${threadHtmlBlocks}
        <div style="margin-top:22px;">
          <a href="${escapeHtml(baseUrl)}" style="display:inline-block;padding:10px 18px;background:#FF4D00;color:#101010;border:1.5px solid #101010;font-family:ui-monospace,Menlo,monospace;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;">前往 ${escapeHtml(siteTitle)} 浏览全部内容 →</a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;border-top:1px solid #D8D8D0;font-size:12px;color:#71716A;">
        您收到本自动周刊是因为已确认订阅 ${escapeHtml(siteTitle)} 邮件通讯。随时可点击 <a href="{{UNSUB_URL}}" style="color:#101010;">一键退订</a>。
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `${subject}`,
    `统计周期：${periodLabel}`,
    '',
  ];
  if (posts.length) {
    textLines.push(`== 本周精选长文 (${posts.length}) ==`);
    for (const p of posts) {
      textLines.push(`- ${p.title}\n  ${p.excerpt}\n  ${p.url}`);
    }
    textLines.push('');
  }
  if (threads.length) {
    textLines.push(`== 社区热门讨论 (${threads.length}) ==`);
    for (const t of threads) {
      textLines.push(`- [${t.circleName}] ${t.title} (${t.replyCount} 回复)\n  ${t.url}`);
    }
    textLines.push('');
  }
  textLines.push(`浏览完整站点：${baseUrl}`);
  textLines.push('一键退订：{{UNSUB_URL}}');

  return {
    weekKey,
    periodLabel,
    subject,
    posts,
    threads,
    totalItems: posts.length + threads.length,
    htmlTemplate,
    textTemplate: textLines.join('\n'),
  };
}

export function runAutoWeeklyDigestIfDue(db, notify, { siteUrl = '', nowDate = new Date(), force = false } = {}) {
  const cfg = getWeeklyDigestConfig(db);
  if (!force && !cfg.enabled) {
    return { ran: false, reason: 'disabled' };
  }
  if (!notify?.enqueueWeeklyDigestBatch) {
    return { ran: false, reason: 'no_notify' };
  }

  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const nowIso = now.toISOString();
  const bizDate = getBizDate(now, cfg.timezone);
  const weekKey = getIsoWeekKey(bizDate);
  const weekday = getIsoWeekday(bizDate);
  const localHour = getLocalHourInTimezone(now, cfg.timezone);

  if (!force) {
    if (cfg.lastSentWeek === weekKey) {
      return { ran: false, reason: 'already_sent_this_week', weekKey };
    }
    if (weekday !== cfg.dayOfWeek || localHour < cfg.hour) {
      return { ran: false, reason: 'not_due', weekKey, weekday, localHour };
    }
  }

  const compiled = compileWeeklyDigest(db, siteUrl, cfg, now);
  if (compiled.totalItems === 0) {
    return { ran: false, reason: 'empty_content', weekKey };
  }

  const subscribers = db
    .prepare("SELECT * FROM subscribers WHERE status = 'active' ORDER BY created_at ASC")
    .all();
  if (!subscribers.length) {
    return { ran: false, reason: 'no_subscribers', weekKey };
  }

  const queued = notify.enqueueWeeklyDigestBatch({ compiled, subscribers });
  if (queued <= 0) {
    return { ran: false, reason: 'smtp_disabled', weekKey };
  }

  saveWeeklyDigestConfig(db, {
    lastSentWeek: weekKey,
    lastSentAt: nowIso,
    lastSentCount: queued,
    lastSentSubject: compiled.subject,
  });

  writeAuditLog(db, {
    user: null,
    action: 'newsletter.weekly_auto_sent',
    targetType: 'subscriber',
    targetId: weekKey,
    detail: {
      queued,
      posts: compiled.posts.length,
      threads: compiled.threads.length,
      subject: compiled.subject,
    },
  });

  return {
    ran: true,
    weekKey,
    queued,
    postsCount: compiled.posts.length,
    threadsCount: compiled.threads.length,
    subject: compiled.subject,
  };
}
