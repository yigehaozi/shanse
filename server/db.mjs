import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_AUTO_START_UID,
  DEFAULT_UID_RESERVATIONS,
  DEFAULT_UID_RULES,
  allocateNextUid,
  invalidateUidCache,
} from './uid.mjs';
import { DEFAULT_THREAD_TYPES_CONFIG } from './circle-widgets.mjs';
import {
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_ECONOMY_LEVELS,
  getBizDate,
  isLegacyDefault7Levels,
} from './economy-config.mjs';
import { DEFAULT_POW_CAPTCHA_SETTINGS } from './pow.mjs';
import { AI_HANDLE, AI_USER_ID, DEFAULT_AI_SETTINGS } from './ai-config.mjs';
import { DEFAULT_OAUTH_SETTINGS } from './oauth.mjs';

export const DEFAULT_SITE_SETTINGS = {
  siteTitle: '山色',
  siteSubtitle: '山色有无中 · 独立写作、社区论坛与全球足迹',
  siteDescription:
    '山色（Shanse）—— 山色有无中，独立写作、开放论坛、多主题设计系统、数字藏品展厅与全球访客观测台。',
  announcement: '',
  defaultAuthorName: 'Shanse Admin',
  defaultAuthorBio: '独立站长与开源构建者，关注工程架构、视觉秩序与长久运行的自托管站点。',
  contactEmail: '',
  contactWechat: '',
  commentModeration: 'pre_moderated', // 'pre_moderated' | 'auto_publish'
  guestbookModeration: 'pre_moderated', // 'pre_moderated' | 'auto_publish'
  postsPerPage: 10,
  newsletterEnabled: true,
  defaultThemeSkin: 'swiss', // 'swiss' | 'minimal' | 'paper'
  navModules: {
    circles: true,
    shanshi: true,
    arcade: true,
    notes: true,
    archive: true,
    guestbook: true,
    domains: true,
    observatory: true,
  },
  navItems: [
    { id: 'blog', kind: 'builtin', key: 'blog', to: '/', label: '', enabled: true, external: false },
    { id: 'circles', kind: 'builtin', key: 'circles', to: '/forum', label: '', enabled: true, external: false },
    { id: 'shanshi', kind: 'builtin', key: 'shanshi', to: '/shanshi', label: '', enabled: true, external: false },
    { id: 'arcade', kind: 'builtin', key: 'arcade', to: '/arcade', label: '', enabled: true, external: false },
    { id: 'notes', kind: 'builtin', key: 'notes', to: '/notes', label: '', enabled: true, external: false },
    { id: 'archive', kind: 'builtin', key: 'archive', to: '/archive', label: '', enabled: true, external: false },
    { id: 'links', kind: 'builtin', key: 'links', to: '/links', label: '', enabled: true, external: false },
    { id: 'guestbook', kind: 'builtin', key: 'guestbook', to: '/guestbook', label: '', enabled: true, external: false },
    { id: 'domains', kind: 'builtin', key: 'domains', to: '/domains', label: '', enabled: true, external: false },
    { id: 'observatory', kind: 'builtin', key: 'observatory', to: '/observatory', label: '', enabled: true, external: false },
    { id: 'page-about', kind: 'page', key: 'about', to: '/about', label: '', enabled: true, external: false },
  ],
  friendLinks: {
    enabled: true,
    allowApplications: true,
    pageTitle: '友情链接',
    pageSubtitle: '彼此独立、保持更新、值得长期订阅的数字邻里与独立博客。',
    guidelinesMd: [
      '### 交换与申请须知',
      '',
      '- 请确保站点使用稳定的 **HTTPS** 独立域名，内容以原创文章、设计作品或独立项目为主；',
      '- 提交前建议先将本站添加到您的友情链接页面，便于站长快速核验通过；',
      '- Logo 推荐使用正方形透明 PNG / SVG（建议 `≥ 128×128`），未填写时会自动生成几何首字母徽章；',
      '- 暂不收录纯采集搬运、商业推广、无法访问或含违法违规信息的站点。',
    ].join('\n'),
    mySiteInfo: {
      name: '山色',
      url: 'https://example.com',
      logoUrl: 'https://example.com/logo.svg',
      description: '山色有无中 · 独立写作、社区论坛与全球足迹',
      rssUrl: 'https://example.com/rss.xml',
    },
    categories: ['工具服务', '社区论坛', '工程与架构', '设计与视觉', '独立创作者', '数字邻里'],
  },
  smtp: {
    enabled: false,
    host: '',
    port: 465,
    secure: true,
    user: '',
    fromName: '山色',
    fromEmail: '',
    notifyAdminEmail: '',
    notifyOnComment: true,
    notifyOnGuestbook: true,
    notifyVisitorReply: true,
  },
  webhook: {
    enabled: false,
    preset: 'generic', // 'generic' | 'telegram' | 'feishu' | 'wecom'
    telegramChatId: '',
    notifyOnComment: true,
    notifyOnGuestbook: true,
  },
  analytics: {
    enabled: false,
    provider: 'umami', // 'umami' | 'custom' | 'none'
    scriptUrl: '',
    websiteId: '',
    recorderEnabled: false,
    recorderUrl: '',
    domains: '',
    customHeadHtml: '',
    respectAdminIgnore: false,
    statsMode: 'static_json', // 'static_json' | 'umami_api'
    umamiApiBase: '',
    umamiApiWebsiteId: '',
    syncIntervalSeconds: 60,
  },
  circles: {
    enabled: true,
    registrationMode: 'open', // legacy derived summary: 'open' | 'invite_only' | 'member_invite' | 'approval' | 'closed'
    registrationModes: ['open', 'member_invite'], // multi-select composable channels: 'open' | 'approval' | 'invite_only' | 'member_invite' ([] = closed)
    requireEmailVerification: false,
    creationPolicy: 'staff_only', // 'staff_only' | 'verified_quota' | 'approval'
    defaultCircleQuota: 1,
    defaultMemberInviteQuota: 5,
    memberInviteExpireDays: 7,
    memberInviteMaxUsesPerLink: 10,
    memberInviteMaxActiveLinks: 20,
    wordFilterAction: 'block', // 'block' | 'review'
    maxUploadBytes: 3 * 1024 * 1024,
    dailyUploadQuotaCount: 20,
    dailyUploadQuotaBytes: 30 * 1024 * 1024,
    threadTypes: DEFAULT_THREAD_TYPES_CONFIG,
  },
  uidPolicy: {
    autoStartNumber: DEFAULT_AUTO_START_UID,
  },
  geoAccess: {
    enabled: false,
    mode: 'off', // 'block' | 'shadow' | 'off'
    blockedCountries: [],
    exemptCountries: ['HK', 'MO', 'TW'],
    exemptAdminRoutes: true,
    bypassStaff: true,
    fallbackLookupEnabled: true,
    offlineAutoSync: true,
    offlineSyncIntervalDays: 7,
    allowlistIps: [],
    customNoticeZh: '',
    customNoticeEn: '',
    contactEmail: '',
  },
  powCaptcha: DEFAULT_POW_CAPTCHA_SETTINGS,
  economy: DEFAULT_ECONOMY_CONFIG,
  ai: DEFAULT_AI_SETTINGS,
  oauth: DEFAULT_OAUTH_SETTINGS,
};

export const DEFAULT_ABOUT_SEO_DESCRIPTION =
  "关于山色（Shanse）—— 「山色有无中」品牌命名与「叠峰双 S」几何徽标拆解、三套视觉主题 × 浅深六态设计系统、开放社区与自托管全栈架构全览。";

export const DEFAULT_ABOUT_PAGE_MD = `## 关于山色（Shanse）

欢迎来到 **山色（Shanse）** —— 一套自托管的独立写作出版 CMS、开放社区论坛与个人数字空间。

比起在算法信息流里追逐转瞬即逝的热点，我们更愿意维护一块完全自主可控的数字自留地——打磨每一根 \`1px\` 建筑细线、每一处排版节奏与每一行前后端代码，把写下的长文、社区讨论、数字藏品以及来自世界各地的访客足迹长久留存。

- **项目名称**：山色（\`Shanse\`）
- **站点定位**：独立写作出版、开放社区论坛、三套视觉主题实验室、数字藏品展厅与全球访客观测站
- **长期信条**：少即是多，克制胜过堆砌；内容与数据完全自主可控，面向十年而非一时流行

> [!TIP]
> 站长可在管理后台 \`/admin/\` →「独立页面」中自由编辑本页内容，并在「站点设置」中配置个人简介、联系方式、统计接入与默认外观主题。

---

## 命名意境与「叠峰双 S」几何徽标

**「山色」**（\`Shanse\`）取意唐代诗人王维《汉江临眺》中的名句——**「江流天地外，山色有无中」**，既呼应数字空间中「空灵澄澈、克制留白」的东方意境，亦自然化形出双字母 **\`S · S\`（Shan · Se）** 的结构对称。

徽标基于 \`36×36\` 精密正方形网格纯矢量绘制（可在 [\`/logo.svg\`](/logo.svg) 查看原图）：两道 45° 平行斜脊勾勒远近相叠的**「山」**势与隐藏双 **「S」** 韵律；左下 34% 淡墨余麓呼应「有无中」的微茫远峦；右上点缀一颗朱砂落款方印，将东方留白收敛进严谨的网格秩序之中。

---

## 三套视觉主题 × 浅深双色（6 态外观）

全站采用正交双属性视觉架构（\`data-skin\` × \`data-theme\`），原生支持 **瑞士工业（Swiss）**、**极简现代（Minimal）** 与 **暖纸书卷（Paper）** 三套独立主题，并与浅色 / 深色 / 跟随系统自由组合为 6 套完整外观：

- **瑞士工业（Swiss）**：\`0px\` 硬朗直角、纸墨高反差、建筑细线分隔与朱砂橙 \`#FF4D00\` 信号色；
- **极简现代（Minimal）**：清透柔灰底面、克制靛蓝主色、现代同心圆角与轻盈弥散浮卡；
- **暖纸书卷（Paper）**：护眼暖宣纸与深咖炭底、松墨绿点缀与舒朗长文阅读行距。

---

## 站点空间与模块

- **独立写作（\`/\` & \`/archive\`）**：Markdown / 可视化双模写作、专栏连载、脉冲短动态、全站 \`⌘K\` 检索与多维归档；
- **开放论坛（\`/forum\`）**：扁平板块导航、六类结构化话题、楼层时间轴、图片灯箱、\`@ai\` 智能馆员与实时通知；
- **虚拟经济与游艺（\`/shanshi\` & \`/arcade\`）**：山石积分体系、30 级成长境界、徽章勋章与市集装扮、6 款轻量趣味街机；
- **互动与展厅（\`/links\` · \`/guestbook\` · \`/domains\` · \`/observatory\`）**：邻里友链与 RSS 阅读室、访客留言墙、3D 几何雕塑域名展厅、COBE 3D 全球访客观测站；
- **管理控制台（\`/admin/\`）**：RBAC 权限、Passkeys / OAuth / 2FA 安全、Markdown ZIP 导入导出、SQLite WAL 热备份与完整审计日志。

---

## 技术栈与工程原则

| 层面 | 核心选型 | 设计考量 |
| :--- | :--- | :--- |
| 前端框架 | \`React 18\` + \`TypeScript 5\` + \`Vite 6\` | 严格类型约束、按需分包懒加载与构建期 SSR 首屏预渲染 |
| 样式与图标 | 原生 CSS 令牌（\`@layer\`）+ 100% 自绘矢量 SVG | 零重型 UI 框架与第三方图标库依赖，首屏轻量锐利 |
| 3D 与可视化 | \`COBE v2\` + \`d3-geo\` + \`world-atlas\` | 离屏自动暂停渲染，无 WebGL 环境优雅降级 |
| 后端与存储 | Node.js 22 原生 \`node:http\` + \`node:sqlite\` | 单文件 SQLite WAL + FTS5，低内存常驻、在线热备迁移零阻力 |
| 国际化 | 原生 10 语种界面与合规中心 | 覆盖简中、繁中、英、日、韩、俄、法、德、西、葡语 |
| 安全与隐私 | 零广告、零默认第三方追踪、防 XSS 净化 | Markdown 禁用原生 HTML、媒体魔数校验与零追踪 PoW 人机验证 |

> [!NOTE]
> 提示：在站内任意页面按下 \`⌘K\`（Windows / Linux 为 \`Ctrl+K\`）即可呼出全局快捷检索面板。`;

function hasColumn(db, table, column) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((col) => col.name === column);
}

export function openDatabase(config = {}) {
  const opts = typeof config === 'string' ? { dbPath: config } : (config || {});
  const rawPath =
    opts.dbPath ?? (opts.dataDir ? join(opts.dataDir, 'guestbook.sqlite') : 'data/guestbook.sqlite');
  const dbPath = rawPath === ':memory:' ? ':memory:' : resolve(rawPath);
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    chmodSync(dbPath, 0o600);
  }

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  runMigrations(db);
  seedBootstrapData(db, opts);

  return { db, dbPath };
}

function runMigrations(db) {
  // Base legacy tables (preserved verbatim for 100% backward compatibility)
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      seed TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'published', 'rejected')),
      created_at TEXT NOT NULL,
      published_at TEXT
    );
    CREATE INDEX IF NOT EXISTS messages_status_time ON messages(status, published_at DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS submissions (
      request_id TEXT PRIMARY KEY,
      payload_hash TEXT NOT NULL,
      message_id TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS words (
      id TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      normalized TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );
  `);

  const applied = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((row) => row.version),
  );

  // Migration 1: Full Blog, Comments, Media, RBAC Users, Sessions upgrade, Settings, Notifications, Audit
  if (!applied.has(1)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      // Upgrade sessions table in place without dropping existing rows
      if (!hasColumn(db, 'sessions', 'id')) db.exec("ALTER TABLE sessions ADD COLUMN id TEXT DEFAULT ''");
      if (!hasColumn(db, 'sessions', 'user_id')) db.exec('ALTER TABLE sessions ADD COLUMN user_id TEXT');
      if (!hasColumn(db, 'sessions', 'ip')) db.exec("ALTER TABLE sessions ADD COLUMN ip TEXT NOT NULL DEFAULT ''");
      if (!hasColumn(db, 'sessions', 'user_agent')) {
        db.exec("ALTER TABLE sessions ADD COLUMN user_agent TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'sessions', 'created_at')) {
        db.exec("ALTER TABLE sessions ADD COLUMN created_at TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'sessions', 'last_seen_at')) {
        db.exec("ALTER TABLE sessions ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT ''");
      }

      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          display_name TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          bio TEXT NOT NULL DEFAULT '',
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin', 'editor', 'moderator')),
          status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'disabled')),
          totp_secret_enc TEXT NOT NULL DEFAULT '',
          totp_enabled INTEGER NOT NULL DEFAULT 0 CHECK(totp_enabled IN (0, 1)),
          recovery_codes_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          last_login_at TEXT
        );

        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tags (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS posts (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          excerpt TEXT NOT NULL DEFAULT '',
          content_md TEXT NOT NULL,
          cover_url TEXT NOT NULL DEFAULT '',
          lang TEXT NOT NULL DEFAULT 'zh',
          status TEXT NOT NULL CHECK(status IN ('draft', 'scheduled', 'published', 'archived')),
          pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
          allow_comments INTEGER NOT NULL DEFAULT 1 CHECK(allow_comments IN (0, 1)),
          author_id TEXT NOT NULL REFERENCES users(id),
          category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
          word_count INTEGER NOT NULL DEFAULT 0,
          reading_minutes INTEGER NOT NULL DEFAULT 1,
          view_count INTEGER NOT NULL DEFAULT 0,
          like_count INTEGER NOT NULL DEFAULT 0,
          seo_title TEXT NOT NULL DEFAULT '',
          seo_description TEXT NOT NULL DEFAULT '',
          published_at TEXT,
          scheduled_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS posts_public_idx ON posts(status, pinned DESC, published_at DESC, created_at DESC);
        CREATE INDEX IF NOT EXISTS posts_category_idx ON posts(category_id);
        CREATE INDEX IF NOT EXISTS posts_author_idx ON posts(author_id);
        CREATE INDEX IF NOT EXISTS posts_scheduled_idx ON posts(status, scheduled_at);

        CREATE TABLE IF NOT EXISTS post_tags (
          post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
          PRIMARY KEY (post_id, tag_id)
        );
        CREATE INDEX IF NOT EXISTS post_tags_tag_idx ON post_tags(tag_id);

        CREATE TABLE IF NOT EXISTS post_revisions (
          id TEXT PRIMARY KEY,
          post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          editor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          title TEXT NOT NULL,
          excerpt TEXT NOT NULL DEFAULT '',
          content_md TEXT NOT NULL,
          cover_url TEXT NOT NULL DEFAULT '',
          summary TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS post_revisions_post_idx ON post_revisions(post_id, created_at DESC);

        CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
          title,
          excerpt,
          content_md,
          slug,
          content='posts',
          content_rowid='rowid',
          tokenize='unicode61'
        );

        CREATE TRIGGER IF NOT EXISTS posts_fts_ai AFTER INSERT ON posts BEGIN
          INSERT INTO posts_fts(rowid, title, excerpt, content_md, slug)
          VALUES (new.rowid, new.title, new.excerpt, new.content_md, new.slug);
        END;

        CREATE TRIGGER IF NOT EXISTS posts_fts_ad AFTER DELETE ON posts BEGIN
          INSERT INTO posts_fts(posts_fts, rowid, title, excerpt, content_md, slug)
          VALUES ('delete', old.rowid, old.title, old.excerpt, old.content_md, old.slug);
        END;

        CREATE TRIGGER IF NOT EXISTS posts_fts_au AFTER UPDATE ON posts BEGIN
          INSERT INTO posts_fts(posts_fts, rowid, title, excerpt, content_md, slug)
          VALUES ('delete', old.rowid, old.title, old.excerpt, old.content_md, old.slug);
          INSERT INTO posts_fts(rowid, title, excerpt, content_md, slug)
          VALUES (new.rowid, new.title, new.excerpt, new.content_md, new.slug);
        END;

        CREATE TABLE IF NOT EXISTS post_likes (
          post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          visitor_hash TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (post_id, visitor_hash)
        );

        CREATE TABLE IF NOT EXISTS pages (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          content_md TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('draft', 'published')),
          show_in_nav INTEGER NOT NULL DEFAULT 0 CHECK(show_in_nav IN (0, 1)),
          nav_order INTEGER NOT NULL DEFAULT 0,
          allow_comments INTEGER NOT NULL DEFAULT 0 CHECK(allow_comments IN (0, 1)),
          author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          seo_description TEXT NOT NULL DEFAULT '',
          published_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS comments (
          id TEXT PRIMARY KEY,
          post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE,
          reply_to_id TEXT REFERENCES comments(id) ON DELETE SET NULL,
          reply_to_name TEXT NOT NULL DEFAULT '',
          author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          is_admin_reply INTEGER NOT NULL DEFAULT 0 CHECK(is_admin_reply IN (0, 1)),
          name TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          website TEXT NOT NULL DEFAULT '',
          body TEXT NOT NULL,
          seed TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('pending', 'published', 'rejected')),
          notify_replies INTEGER NOT NULL DEFAULT 0 CHECK(notify_replies IN (0, 1)),
          unsubscribed INTEGER NOT NULL DEFAULT 0 CHECK(unsubscribed IN (0, 1)),
          created_at TEXT NOT NULL,
          published_at TEXT
        );
        CREATE INDEX IF NOT EXISTS comments_post_status_idx ON comments(post_id, status, created_at ASC);
        CREATE INDEX IF NOT EXISTS comments_status_time_idx ON comments(status, created_at DESC);

        CREATE TABLE IF NOT EXISTS comment_submissions (
          request_id TEXT PRIMARY KEY,
          payload_hash TEXT NOT NULL,
          comment_id TEXT NOT NULL UNIQUE
        );

        CREATE TABLE IF NOT EXISTS media (
          id TEXT PRIMARY KEY,
          filename TEXT NOT NULL,
          storage_key TEXT NOT NULL UNIQUE,
          url TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          width INTEGER,
          height INTEGER,
          alt TEXT NOT NULL DEFAULT '',
          uploader_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS media_time_idx ON media(created_at DESC);

        CREATE TABLE IF NOT EXISTS site_settings (
          key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          is_secret INTEGER NOT NULL DEFAULT 0 CHECK(is_secret IN (0, 1)),
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notification_jobs (
          id TEXT PRIMARY KEY,
          channel TEXT NOT NULL CHECK(channel IN ('email', 'webhook')),
          event_type TEXT NOT NULL,
          recipient TEXT NOT NULL,
          subject TEXT NOT NULL DEFAULT '',
          payload_json TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('queued', 'sending', 'sent', 'failed')),
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 4,
          last_error TEXT NOT NULL DEFAULT '',
          next_retry_at INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          sent_at TEXT
        );
        CREATE INDEX IF NOT EXISTS notification_jobs_due_idx ON notification_jobs(status, next_retry_at);

        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          username TEXT NOT NULL,
          action TEXT NOT NULL,
          target_type TEXT NOT NULL,
          target_id TEXT NOT NULL DEFAULT '',
          detail_json TEXT NOT NULL DEFAULT '{}',
          ip TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS audit_logs_time_idx ON audit_logs(created_at DESC);
      `);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        1,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 2: Dedicated Friend Links Directory & Self-Service Application Queue
  if (!applied.has(2)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS friend_links (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          url TEXT NOT NULL,
          logo_url TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT '',
          rss_url TEXT NOT NULL DEFAULT '',
          contact_email TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')),
          sort_order INTEGER NOT NULL DEFAULT 0,
          featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0, 1)),
          ip_hash TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          approved_at TEXT
        );
        CREATE INDEX IF NOT EXISTS friend_links_public_idx
          ON friend_links(status, featured DESC, sort_order ASC, created_at DESC);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        2,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 3: Multi-Announcement Management System (with schedule window & levels)
  if (!applied.has(3)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS announcements (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL DEFAULT '',
          content TEXT NOT NULL,
          link_url TEXT NOT NULL DEFAULT '',
          link_label TEXT NOT NULL DEFAULT '',
          level TEXT NOT NULL DEFAULT 'accent' CHECK(level IN ('accent', 'info', 'warning')),
          pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
          enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
          dismissible INTEGER NOT NULL DEFAULT 1 CHECK(dismissible IN (0, 1)),
          starts_at TEXT,
          ends_at TEXT,
          sort_order INTEGER NOT NULL DEFAULT 10,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS announcements_active_idx
          ON announcements(enabled, pinned DESC, sort_order ASC, created_at DESC);
      `);
      // Migrate legacy single-line announcement setting if present
      const legacy = db.prepare("SELECT value_json FROM site_settings WHERE key = 'announcement'").get();
      if (legacy?.value_json) {
        try {
          const parsed = JSON.parse(legacy.value_json);
          if (typeof parsed === 'string' && parsed.trim()) {
            const now = new Date().toISOString();
            db.prepare(
              `INSERT INTO announcements (
                id, title, content, link_url, link_label, level, pinned, enabled, dismissible,
                starts_at, ends_at, sort_order, created_at, updated_at
              ) VALUES (?, ?, ?, '', '', 'accent', 1, 1, 1, NULL, NULL, 1, ?, ?)`,
            ).run(randomUUID(), '公告', parsed.trim(), now, now);
          }
        } catch {
          /* ignore malformed legacy announcement */
        }
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        3,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 4: Article Series / Collections & Friend Links Health Telemetry
  if (!applied.has(4)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS series (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          cover_url TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft', 'published')),
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS series_sort_idx ON series(status, sort_order ASC, created_at DESC);
      `);

      if (!hasColumn(db, 'posts', 'series_id')) {
        db.exec('ALTER TABLE posts ADD COLUMN series_id TEXT REFERENCES series(id) ON DELETE SET NULL');
      }
      if (!hasColumn(db, 'posts', 'series_order')) {
        db.exec('ALTER TABLE posts ADD COLUMN series_order INTEGER NOT NULL DEFAULT 0');
      }
      db.exec('CREATE INDEX IF NOT EXISTS posts_series_idx ON posts(series_id, series_order ASC, published_at ASC)');

      if (!hasColumn(db, 'friend_links', 'health_status')) {
        db.exec("ALTER TABLE friend_links ADD COLUMN health_status TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'friend_links', 'health_code')) {
        db.exec('ALTER TABLE friend_links ADD COLUMN health_code INTEGER');
      }
      if (!hasColumn(db, 'friend_links', 'health_latency_ms')) {
        db.exec('ALTER TABLE friend_links ADD COLUMN health_latency_ms INTEGER');
      }
      if (!hasColumn(db, 'friend_links', 'health_checked_at')) {
        db.exec('ALTER TABLE friend_links ADD COLUMN health_checked_at TEXT');
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        4,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 5: Pulse Micro-Notes, Dynamic Domains + Inquiries, Blogroll Feed Cache, Newsletter, Protected Posts & Reactions
  if (!applied.has(5)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS pulse_notes (
          id TEXT PRIMARY KEY,
          content_md TEXT NOT NULL,
          images_json TEXT NOT NULL DEFAULT '[]',
          tags_json TEXT NOT NULL DEFAULT '[]',
          pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
          like_count INTEGER NOT NULL DEFAULT 0,
          author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft', 'published')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS pulse_notes_feed_idx
          ON pulse_notes(status, pinned DESC, created_at DESC);

        CREATE TABLE IF NOT EXISTS pulse_likes (
          note_id TEXT NOT NULL REFERENCES pulse_notes(id) ON DELETE CASCADE,
          visitor_hash TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (note_id, visitor_hash)
        );

        CREATE TABLE IF NOT EXISTS domains (
          id TEXT PRIMARY KEY,
          domain TEXT NOT NULL UNIQUE,
          stem TEXT NOT NULL,
          tld TEXT NOT NULL,
          href TEXT NOT NULL,
          sigil TEXT NOT NULL DEFAULT 'torus-link',
          tier_status TEXT NOT NULL DEFAULT 'vault' CHECK(tier_status IN ('active', 'vault', 'inquire')),
          tag_zh TEXT NOT NULL DEFAULT '',
          tag_en TEXT NOT NULL DEFAULT '',
          note_zh TEXT NOT NULL DEFAULT '',
          note_en TEXT NOT NULL DEFAULT '',
          i18n_json TEXT NOT NULL DEFAULT '{}',
          registry_info TEXT NOT NULL DEFAULT '',
          allow_inquiry INTEGER NOT NULL DEFAULT 1 CHECK(allow_inquiry IN (0, 1)),
          price_hint TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 10,
          enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS domains_sort_idx ON domains(enabled, sort_order ASC, created_at ASC);

        CREATE TABLE IF NOT EXISTS domain_inquiries (
          id TEXT PRIMARY KEY,
          domain_id TEXT REFERENCES domains(id) ON DELETE SET NULL,
          domain_name TEXT NOT NULL,
          buyer_name TEXT NOT NULL,
          buyer_email TEXT NOT NULL,
          budget TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'contacted', 'archived')),
          ip_hash TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS domain_inquiries_time_idx ON domain_inquiries(status, created_at DESC);

        CREATE TABLE IF NOT EXISTS friend_feed_items (
          id TEXT PRIMARY KEY,
          link_id TEXT NOT NULL REFERENCES friend_links(id) ON DELETE CASCADE,
          guid TEXT NOT NULL,
          title TEXT NOT NULL,
          url TEXT NOT NULL,
          summary TEXT NOT NULL DEFAULT '',
          published_at TEXT NOT NULL,
          fetched_at TEXT NOT NULL,
          UNIQUE(link_id, guid)
        );
        CREATE INDEX IF NOT EXISTS friend_feed_pub_idx ON friend_feed_items(published_at DESC);

        CREATE TABLE IF NOT EXISTS subscribers (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'active', 'unsubscribed')),
          created_at TEXT NOT NULL,
          confirmed_at TEXT,
          unsubscribed_at TEXT
        );
        CREATE INDEX IF NOT EXISTS subscribers_status_idx ON subscribers(status, created_at DESC);

        CREATE TABLE IF NOT EXISTS post_reactions (
          post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          kind TEXT NOT NULL CHECK(kind IN ('insight', 'spoton', 'useful', 'cheers')),
          visitor_hash TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (post_id, kind, visitor_hash)
        );
        CREATE INDEX IF NOT EXISTS post_reactions_post_idx ON post_reactions(post_id, kind);
      `);

      if (!hasColumn(db, 'posts', 'access_password_hash')) {
        db.exec("ALTER TABLE posts ADD COLUMN access_password_hash TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'posts', 'password_hint')) {
        db.exec("ALTER TABLE posts ADD COLUMN password_hint TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'posts', 'newsletter_sent_at')) {
        db.exec('ALTER TABLE posts ADD COLUMN newsletter_sent_at TEXT');
      }

      // Non-destructively insert 'notes' into customized navItems if upgrading an existing DB
      const existingNav = db.prepare("SELECT value_json FROM site_settings WHERE key = 'navItems'").get();
      if (existingNav?.value_json) {
        try {
          const arr = JSON.parse(existingNav.value_json);
          if (Array.isArray(arr) && arr.length > 0 && !arr.some((i) => i && i.key === 'notes')) {
            const blogIdx = arr.findIndex((i) => i && i.key === 'blog');
            const notesItem = {
              id: 'notes',
              kind: 'builtin',
              key: 'notes',
              to: '/notes',
              label: '',
              enabled: true,
              external: false,
            };
            arr.splice(blogIdx >= 0 ? blogIdx + 1 : 0, 0, notesItem);
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'navItems'").run(
              JSON.stringify(arr),
              new Date().toISOString(),
            );
          }
        } catch {
          /* ignore */
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        5,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 6: Community Circles (Forum), Member Auth & Dual-Scope Sessions, Notifications & Governance
  if (!applied.has(6)) {
    db.exec('PRAGMA foreign_keys = OFF');
    try {
      db.exec('BEGIN IMMEDIATE');

      // 1. Rebuild users table preserving all 15 columns + adding member role/statuses, email_verified_at, circle_quota, token_version
      db.exec(`
        CREATE TABLE users_m6 (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          display_name TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          bio TEXT NOT NULL DEFAULT '',
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin', 'editor', 'moderator', 'member')),
          status TEXT NOT NULL DEFAULT 'active'
            CHECK(status IN ('active', 'disabled', 'pending_verification', 'pending_approval', 'suspended')),
          totp_secret_enc TEXT NOT NULL DEFAULT '',
          totp_enabled INTEGER NOT NULL DEFAULT 0 CHECK(totp_enabled IN (0, 1)),
          recovery_codes_json TEXT NOT NULL DEFAULT '[]',
          email_verified_at TEXT,
          circle_quota INTEGER NOT NULL DEFAULT 1,
          token_version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          last_login_at TEXT
        );

        INSERT INTO users_m6 (
          id, username, display_name, email, avatar_url, bio, password_hash,
          role, status, totp_secret_enc, totp_enabled, recovery_codes_json,
          email_verified_at, circle_quota, token_version, created_at, updated_at, last_login_at
        )
        SELECT
          id, username, display_name, email, avatar_url, bio, password_hash,
          role, status, totp_secret_enc, totp_enabled, recovery_codes_json,
          CASE WHEN email != '' THEN created_at ELSE NULL END,
          CASE WHEN role = 'admin' THEN 999 ELSE 3 END,
          1,
          created_at, updated_at, last_login_at
        FROM users;

        DROP TABLE users;
        ALTER TABLE users_m6 RENAME TO users;

        CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users(LOWER(username));
        CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users(LOWER(email)) WHERE email != '';
        CREATE INDEX IF NOT EXISTS users_role_status_idx ON users(role, status, created_at DESC);
      `);

      // 2. Extend sessions table with scope ('admin' | 'member') and token_version
      if (!hasColumn(db, 'sessions', 'scope')) {
        db.exec("ALTER TABLE sessions ADD COLUMN scope TEXT NOT NULL DEFAULT 'admin' CHECK(scope IN ('admin', 'member'))");
      }
      if (!hasColumn(db, 'sessions', 'token_version')) {
        db.exec('ALTER TABLE sessions ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1');
      }
      db.exec(`
        CREATE INDEX IF NOT EXISTS sessions_user_scope_idx ON sessions(user_id, scope);
        CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at);
      `);

      // 3. Community Auth Invites, Email Tokens, Lockouts & Circles Core Tables
      db.exec(`
        CREATE TABLE IF NOT EXISTS auth_reg_invites (
          id TEXT PRIMARY KEY,
          code_hash TEXT NOT NULL UNIQUE,
          code_prefix TEXT NOT NULL,
          code_enc TEXT NOT NULL DEFAULT '',
          created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          max_uses INTEGER NOT NULL DEFAULT 1,
          uses_count INTEGER NOT NULL DEFAULT 0,
          expires_at TEXT,
          revoked_at TEXT,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS auth_reg_invites_time_idx ON auth_reg_invites(created_at DESC);

        CREATE TABLE IF NOT EXISTS auth_email_tokens (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          purpose TEXT NOT NULL CHECK(purpose IN ('verify_email', 'reset_password', 'change_email')),
          target_email TEXT NOT NULL DEFAULT '',
          token_hash TEXT NOT NULL UNIQUE,
          expires_at INTEGER NOT NULL,
          used_at TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS auth_email_tokens_user_idx ON auth_email_tokens(user_id, purpose, expires_at);

        CREATE TABLE IF NOT EXISTS auth_lockouts (
          key TEXT PRIMARY KEY,
          fail_count INTEGER NOT NULL DEFAULT 0,
          window_start_at INTEGER NOT NULL,
          locked_until INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS auth_lockouts_until_idx ON auth_lockouts(locked_until);

        CREATE TABLE IF NOT EXISTS circles (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          tagline TEXT NOT NULL DEFAULT '',
          description_md TEXT NOT NULL DEFAULT '',
          rules_md TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          banner_url TEXT NOT NULL DEFAULT '',
          visibility TEXT NOT NULL DEFAULT 'public'
            CHECK(visibility IN ('public', 'restricted', 'private')),
          join_mode TEXT NOT NULL DEFAULT 'open'
            CHECK(join_mode IN ('open', 'approval', 'invite_only')),
          status TEXT NOT NULL DEFAULT 'active'
            CHECK(status IN ('active', 'pending_approval', 'archived')),
          allow_member_threads INTEGER NOT NULL DEFAULT 1 CHECK(allow_member_threads IN (0, 1)),
          allow_non_member_interact INTEGER NOT NULL DEFAULT 1 CHECK(allow_non_member_interact IN (0, 1)),
          member_count INTEGER NOT NULL DEFAULT 0,
          thread_count INTEGER NOT NULL DEFAULT 0,
          last_activity_at TEXT,
          creator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS circles_directory_idx
          ON circles(status, visibility, member_count DESC, last_activity_at DESC);

        CREATE TABLE IF NOT EXISTS circle_members (
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('owner', 'moderator', 'member')),
          status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'muted', 'banned')),
          muted_until TEXT,
          ban_reason TEXT NOT NULL DEFAULT '',
          invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          joined_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (circle_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS circle_members_user_idx ON circle_members(user_id, status, joined_at DESC);
        CREATE INDEX IF NOT EXISTS circle_members_circle_role_idx ON circle_members(circle_id, status, role, joined_at ASC);

        CREATE TABLE IF NOT EXISTS circle_join_requests (
          id TEXT PRIMARY KEY,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          message TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'cancelled')),
          reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          review_note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          reviewed_at TEXT
        );
        CREATE UNIQUE INDEX IF NOT EXISTS circle_join_pending_uniq
          ON circle_join_requests(circle_id, user_id) WHERE status = 'pending';
        CREATE INDEX IF NOT EXISTS circle_join_queue_idx
          ON circle_join_requests(circle_id, status, created_at DESC);

        CREATE TABLE IF NOT EXISTS circle_invites (
          id TEXT PRIMARY KEY,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          code_hash TEXT NOT NULL UNIQUE,
          code_prefix TEXT NOT NULL,
          code_enc TEXT NOT NULL DEFAULT '',
          created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          max_uses INTEGER NOT NULL DEFAULT 10,
          uses_count INTEGER NOT NULL DEFAULT 0,
          expires_at TEXT,
          revoked_at TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS circle_invites_circle_idx ON circle_invites(circle_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS circle_threads (
          id TEXT PRIMARY KEY,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL DEFAULT 'discussion'
            CHECK(kind IN ('discussion', 'question', 'showcase', 'announcement')),
          title TEXT NOT NULL,
          content_md TEXT NOT NULL,
          content_html TEXT NOT NULL,
          images_json TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'published'
            CHECK(status IN ('published', 'pending_review', 'hidden', 'deleted')),
          pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
          locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0, 1)),
          featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0, 1)),
          accepted_reply_id TEXT,
          reply_count INTEGER NOT NULL DEFAULT 0,
          reaction_count INTEGER NOT NULL DEFAULT 0,
          view_count INTEGER NOT NULL DEFAULT 0,
          last_reply_at TEXT,
          last_reply_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS circle_threads_feed_idx
          ON circle_threads(circle_id, status, pinned DESC, last_reply_at DESC, created_at DESC);
        CREATE INDEX IF NOT EXISTS circle_threads_author_idx
          ON circle_threads(author_id, status, created_at DESC);
        CREATE INDEX IF NOT EXISTS circle_threads_kind_idx
          ON circle_threads(circle_id, kind, status, created_at DESC);

        CREATE VIRTUAL TABLE IF NOT EXISTS circle_threads_fts USING fts5(
          title, content_md, content='circle_threads', content_rowid='rowid', tokenize='unicode61'
        );
        CREATE TRIGGER IF NOT EXISTS circle_threads_fts_ai AFTER INSERT ON circle_threads BEGIN
          INSERT INTO circle_threads_fts(rowid, title, content_md) VALUES (new.rowid, new.title, new.content_md);
        END;
        CREATE TRIGGER IF NOT EXISTS circle_threads_fts_ad AFTER DELETE ON circle_threads BEGIN
          INSERT INTO circle_threads_fts(circle_threads_fts, rowid, title, content_md)
          VALUES ('delete', old.rowid, old.title, old.content_md);
        END;
        CREATE TRIGGER IF NOT EXISTS circle_threads_fts_au AFTER UPDATE ON circle_threads BEGIN
          INSERT INTO circle_threads_fts(circle_threads_fts, rowid, title, content_md)
          VALUES ('delete', old.rowid, old.title, old.content_md);
          INSERT INTO circle_threads_fts(rowid, title, content_md) VALUES (new.rowid, new.title, new.content_md);
        END;

        CREATE TABLE IF NOT EXISTS circle_replies (
          id TEXT PRIMARY KEY,
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          parent_id TEXT REFERENCES circle_replies(id) ON DELETE CASCADE,
          reply_to_id TEXT REFERENCES circle_replies(id) ON DELETE SET NULL,
          reply_to_name TEXT NOT NULL DEFAULT '',
          body_md TEXT NOT NULL,
          body_html TEXT NOT NULL,
          images_json TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'published'
            CHECK(status IN ('published', 'pending_review', 'hidden', 'deleted')),
          reaction_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS circle_replies_thread_idx
          ON circle_replies(thread_id, status, parent_id, created_at ASC);
        CREATE INDEX IF NOT EXISTS circle_replies_author_idx ON circle_replies(author_id, status, created_at DESC);
        CREATE INDEX IF NOT EXISTS circle_replies_circle_idx ON circle_replies(circle_id, status, created_at DESC);

        CREATE TABLE IF NOT EXISTS circle_reactions (
          target_type TEXT NOT NULL CHECK(target_type IN ('thread', 'reply')),
          target_id TEXT NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL CHECK(kind IN ('insight', 'spoton', 'useful', 'cheers')),
          created_at TEXT NOT NULL,
          PRIMARY KEY (target_type, target_id, user_id, kind)
        );
        CREATE INDEX IF NOT EXISTS circle_reactions_target_idx ON circle_reactions(target_type, target_id, kind);

        CREATE TABLE IF NOT EXISTS circle_attachments (
          media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          target_type TEXT NOT NULL CHECK(target_type IN ('thread', 'reply', 'circle_avatar', 'circle_banner')),
          target_id TEXT NOT NULL,
          uploader_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (media_id, target_type, target_id)
        );
        CREATE INDEX IF NOT EXISTS circle_attachments_target_idx ON circle_attachments(target_type, target_id);
        CREATE INDEX IF NOT EXISTS circle_attachments_uploader_idx ON circle_attachments(uploader_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS circle_reports (
          id TEXT PRIMARY KEY,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          target_type TEXT NOT NULL CHECK(target_type IN ('thread', 'reply', 'member')),
          target_id TEXT NOT NULL,
          reason TEXT NOT NULL CHECK(reason IN ('spam', 'harassment', 'offtopic', 'nsfw', 'impersonation', 'other')),
          detail TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved', 'dismissed')),
          handled_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          resolution_note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          handled_at TEXT
        );
        CREATE INDEX IF NOT EXISTS circle_reports_queue_idx ON circle_reports(circle_id, status, created_at DESC);
        CREATE INDEX IF NOT EXISTS circle_reports_global_idx ON circle_reports(status, created_at DESC);

        CREATE TABLE IF NOT EXISTS circle_mod_logs (
          id TEXT PRIMARY KEY,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          action TEXT NOT NULL,
          target_type TEXT NOT NULL,
          target_id TEXT NOT NULL,
          reason TEXT NOT NULL DEFAULT '',
          meta_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS circle_mod_logs_circle_idx ON circle_mod_logs(circle_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS user_notifications (
          id TEXT PRIMARY KEY,
          recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          type TEXT NOT NULL CHECK(type IN (
            'thread_reply', 'reply_reply', 'mention', 'thread_accepted',
            'join_approved', 'join_rejected', 'new_join_request',
            'circle_role_changed', 'circle_muted', 'circle_banned',
            'new_report', 'report_resolved'
          )),
          circle_id TEXT REFERENCES circles(id) ON DELETE CASCADE,
          thread_id TEXT REFERENCES circle_threads(id) ON DELETE CASCADE,
          reply_id TEXT REFERENCES circle_replies(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          excerpt TEXT NOT NULL DEFAULT '',
          link_url TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
          created_at TEXT NOT NULL,
          read_at TEXT
        );
        CREATE INDEX IF NOT EXISTS user_notifications_inbox_idx
          ON user_notifications(recipient_id, is_read, created_at DESC);

        CREATE TABLE IF NOT EXISTS user_notification_prefs (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          inapp_replies INTEGER NOT NULL DEFAULT 1 CHECK(inapp_replies IN (0, 1)),
          inapp_mentions INTEGER NOT NULL DEFAULT 1 CHECK(inapp_mentions IN (0, 1)),
          inapp_governance INTEGER NOT NULL DEFAULT 1 CHECK(inapp_governance IN (0, 1)),
          email_replies INTEGER NOT NULL DEFAULT 1 CHECK(email_replies IN (0, 1)),
          email_mentions INTEGER NOT NULL DEFAULT 0 CHECK(email_mentions IN (0, 1)),
          email_governance INTEGER NOT NULL DEFAULT 1 CHECK(email_governance IN (0, 1)),
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS circle_submissions (
          request_id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          action TEXT NOT NULL CHECK(action IN ('thread', 'reply')),
          payload_hash TEXT NOT NULL,
          target_id TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS circle_submissions_time_idx ON circle_submissions(created_at);
      `);

      // 4. Non-destructively insert 'circles' into customized navItems if upgrading an existing DB
      const existingNav = db.prepare("SELECT value_json FROM site_settings WHERE key = 'navItems'").get();
      if (existingNav?.value_json) {
        try {
          const arr = JSON.parse(existingNav.value_json);
          if (Array.isArray(arr) && arr.length > 0 && !arr.some((i) => i && i.key === 'circles')) {
            const blogIdx = arr.findIndex((i) => i && i.key === 'blog');
            const circlesItem = {
              id: 'circles',
              kind: 'builtin',
              key: 'circles',
              to: '/circles',
              label: '',
              enabled: true,
              external: false,
            };
            arr.splice(blogIdx >= 0 ? blogIdx + 1 : 0, 0, circlesItem);
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'navItems'").run(
              JSON.stringify(arr),
              new Date().toISOString(),
            );
          }
        } catch {
          /* ignore */
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        6,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }

    const fkErrors = db.prepare('PRAGMA foreign_key_check').all();
    if (fkErrors.length > 0) {
      throw new Error(`M6 foreign_key_check failed: ${JSON.stringify(fkErrors)}`);
    }
  }

  // Idempotent column upgrades for existing M6 databases (encrypted full invite code view)
  if (!hasColumn(db, 'auth_reg_invites', 'code_enc')) {
    db.exec("ALTER TABLE auth_reg_invites ADD COLUMN code_enc TEXT NOT NULL DEFAULT ''");
  }
  if (!hasColumn(db, 'circle_invites', 'code_enc')) {
    db.exec("ALTER TABLE circle_invites ADD COLUMN code_enc TEXT NOT NULL DEFAULT ''");
  }

  // Migration 7: Auto-Incrementing Numeric User IDs (UID) & Two-Tier Vanity Reservation Engine
  if (!applied.has(7)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const now = new Date().toISOString();

      if (!hasColumn(db, 'users', 'uid')) {
        db.exec('ALTER TABLE users ADD COLUMN uid INTEGER');
      }
      db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_uid_uniq ON users(uid) WHERE uid IS NOT NULL');

      db.exec(`
        CREATE TABLE IF NOT EXISTS uid_sequence (
          id INTEGER PRIMARY KEY CHECK(id = 1),
          next_uid INTEGER NOT NULL CHECK(next_uid >= 1),
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS uid_reservations (
          id TEXT PRIMARY KEY,
          action TEXT NOT NULL DEFAULT 'reserve' CHECK(action IN ('reserve', 'release')),
          kind TEXT NOT NULL CHECK(kind IN ('exact', 'range')),
          uid_start INTEGER NOT NULL CHECK(uid_start >= 1),
          uid_end INTEGER NOT NULL CHECK(uid_end >= uid_start),
          label TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
          created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS uid_reservations_lookup_idx
          ON uid_reservations(enabled, action, uid_start, uid_end);

        CREATE TABLE IF NOT EXISTS uid_rules (
          id TEXT PRIMARY KEY,
          rule_key TEXT UNIQUE,
          name TEXT NOT NULL,
          kind TEXT NOT NULL CHECK(kind IN ('builtin', 'template')),
          pattern TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          tier_label TEXT NOT NULL DEFAULT '靓号',
          enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
          is_system INTEGER NOT NULL DEFAULT 0 CHECK(is_system IN (0, 1)),
          sort_order INTEGER NOT NULL DEFAULT 100,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS uid_rules_order_idx ON uid_rules(enabled, sort_order ASC, created_at ASC);
      `);

      // Seed default sequence cursor starting at DEFAULT_AUTO_START_UID (1000)
      db.prepare('INSERT OR IGNORE INTO uid_sequence (id, next_uid, updated_at) VALUES (1, ?, ?)').run(
        DEFAULT_AUTO_START_UID,
        now,
      );

      // Seed 11 built-in vanity pattern rules
      const insertRule = db.prepare(
        `INSERT OR IGNORE INTO uid_rules (
          id, rule_key, name, kind, pattern, description, tier_label, enabled, is_system, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      );
      for (const r of DEFAULT_UID_RULES) {
        insertRule.run(
          randomUUID(),
          r.ruleKey,
          r.name,
          r.kind,
          r.pattern,
          r.description,
          r.tierLabel,
          r.enabled,
          r.sortOrder,
          now,
          now,
        );
      }

      // Seed default fixed/range vanity reservations when table is empty
      const resCount = db.prepare('SELECT COUNT(*) AS c FROM uid_reservations').get().c;
      if (resCount === 0) {
        const insertRes = db.prepare(
          `INSERT INTO uid_reservations (
            id, action, kind, uid_start, uid_end, label, note, enabled, created_by, created_at, updated_at
          ) VALUES (?, 'reserve', ?, ?, ?, ?, ?, 1, NULL, ?, ?)`,
        );
        for (const item of DEFAULT_UID_RESERVATIONS) {
          insertRes.run(
            randomUUID(),
            item.kind,
            item.uidStart,
            item.uidEnd,
            item.label,
            item.note,
            now,
            now,
          );
        }
      }

      invalidateUidCache(db);

      // Backfill existing users safely:
      // 1) Earliest admin gets #1; remaining staff get 2, 3, ... in chronological order
      const staffWithoutUid = db
        .prepare(
          `SELECT id, role FROM users
           WHERE uid IS NULL AND role IN ('admin', 'editor', 'moderator')
           ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at ASC, id ASC`,
        )
        .all();
      let nextStaffUid = 1;
      const checkUidStmt = db.prepare('SELECT 1 FROM users WHERE uid = ? LIMIT 1');
      const setUidStmt = db.prepare('UPDATE users SET uid = ? WHERE id = ?');
      for (const u of staffWithoutUid) {
        while (checkUidStmt.get(nextStaffUid)) nextStaffUid++;
        setUidStmt.run(nextStaffUid, u.id);
        nextStaffUid++;
      }

      // 2) Existing regular members receive auto-allocated non-vanity UIDs starting from autoStartNumber (1000+)
      const membersWithoutUid = db
        .prepare("SELECT id FROM users WHERE uid IS NULL AND role = 'member' ORDER BY created_at ASC, id ASC")
        .all();
      for (const m of membersWithoutUid) {
        const allocated = allocateNextUid(db);
        setUidStmt.run(allocated, m.id);
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(7, now);
      db.exec('COMMIT');
      invalidateUidCache(db);
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 8: Member Self-Service Registration Invites, Quota Overrides & Referral Attribution
  if (!applied.has(8)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasColumn(db, 'users', 'invite_quota')) {
        db.exec('ALTER TABLE users ADD COLUMN invite_quota INTEGER');
      }
      if (!hasColumn(db, 'users', 'invited_by')) {
        db.exec('ALTER TABLE users ADD COLUMN invited_by TEXT REFERENCES users(id) ON DELETE SET NULL');
      }
      if (!hasColumn(db, 'users', 'invite_id')) {
        db.exec('ALTER TABLE users ADD COLUMN invite_id TEXT REFERENCES auth_reg_invites(id) ON DELETE SET NULL');
      }
      db.exec('CREATE INDEX IF NOT EXISTS users_invited_by_idx ON users(invited_by, created_at DESC)');

      if (!hasColumn(db, 'auth_reg_invites', 'issuer_scope')) {
        db.exec(
          "ALTER TABLE auth_reg_invites ADD COLUMN issuer_scope TEXT NOT NULL DEFAULT 'admin' CHECK(issuer_scope IN ('admin', 'member'))",
        );
      }
      db.exec(
        'CREATE INDEX IF NOT EXISTS auth_reg_invites_creator_idx ON auth_reg_invites(created_by, issuer_scope, created_at DESC)',
      );

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(8, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 9: Per-Member Invite Expiry Cap Override (NULL = inherit global, 0 = never expires, 1..365 = custom days)
  if (!applied.has(9)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasColumn(db, 'users', 'invite_expire_days')) {
        db.exec('ALTER TABLE users ADD COLUMN invite_expire_days INTEGER');
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(9, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 10: Regional Access Control (Geo 403), Misjudgment Appeals & GeoIP Enrichment Cache
  if (!applied.has(10)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS geo_appeals (
          id TEXT PRIMARY KEY,
          ticket_no TEXT NOT NULL UNIQUE,
          ip TEXT NOT NULL,
          country_code TEXT NOT NULL DEFAULT '',
          country_name TEXT NOT NULL DEFAULT '',
          region_name TEXT NOT NULL DEFAULT '',
          city TEXT NOT NULL DEFAULT '',
          isp TEXT NOT NULL DEFAULT '',
          asn TEXT NOT NULL DEFAULT '',
          cf_ray TEXT NOT NULL DEFAULT '',
          detection_source TEXT NOT NULL DEFAULT '',
          request_path TEXT NOT NULL DEFAULT '/',
          user_agent TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'false_positive'
            CHECK(category IN ('false_positive', 'proxy_exit', 'whitelist_request', 'other')),
          email TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK(status IN ('pending', 'whitelisted', 'resolved', 'rejected')),
          admin_note TEXT NOT NULL DEFAULT '',
          whitelisted_entry TEXT NOT NULL DEFAULT '',
          handled_by TEXT,
          handled_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS geo_appeals_status_idx ON geo_appeals(status, created_at DESC);
        CREATE INDEX IF NOT EXISTS geo_appeals_ip_idx ON geo_appeals(ip, created_at DESC);

        CREATE TABLE IF NOT EXISTS geo_ip_cache (
          ip TEXT PRIMARY KEY,
          country_code TEXT NOT NULL DEFAULT '',
          country_name TEXT NOT NULL DEFAULT '',
          region_name TEXT NOT NULL DEFAULT '',
          city TEXT NOT NULL DEFAULT '',
          isp TEXT NOT NULL DEFAULT '',
          asn TEXT NOT NULL DEFAULT '',
          org TEXT NOT NULL DEFAULT '',
          timezone TEXT NOT NULL DEFAULT '',
          provider TEXT NOT NULL DEFAULT '',
          fetched_at TEXT NOT NULL,
          expires_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS geo_ip_cache_exp_idx ON geo_ip_cache(expires_at);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(10, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 11: Structured Circle Thread Types (poll, resource, event, debate) & Interactive Tables
  if (!applied.has(11)) {
    const now = new Date().toISOString();
    const hasMetaJson = hasColumn(db, 'circle_threads', 'meta_json');
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        DROP TRIGGER IF EXISTS circle_threads_fts_ai;
        DROP TRIGGER IF EXISTS circle_threads_fts_ad;
        DROP TRIGGER IF EXISTS circle_threads_fts_au;

        CREATE TABLE circle_threads_new (
          id TEXT PRIMARY KEY,
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL DEFAULT 'discussion'
            CHECK(kind IN ('discussion', 'question', 'showcase', 'announcement', 'poll', 'resource', 'event', 'debate')),
          title TEXT NOT NULL,
          content_md TEXT NOT NULL,
          content_html TEXT NOT NULL,
          images_json TEXT NOT NULL DEFAULT '[]',
          meta_json TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'published'
            CHECK(status IN ('published', 'pending_review', 'hidden', 'deleted')),
          pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
          locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0, 1)),
          featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0, 1)),
          accepted_reply_id TEXT,
          reply_count INTEGER NOT NULL DEFAULT 0,
          reaction_count INTEGER NOT NULL DEFAULT 0,
          view_count INTEGER NOT NULL DEFAULT 0,
          last_reply_at TEXT,
          last_reply_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        INSERT INTO circle_threads_new (
          rowid, id, circle_id, author_id, kind, title, content_md, content_html,
          images_json, meta_json, status, pinned, locked, featured, accepted_reply_id,
          reply_count, reaction_count, view_count, last_reply_at, last_reply_user_id,
          created_at, updated_at
        )
        SELECT
          rowid, id, circle_id, author_id, kind, title, content_md, content_html,
          images_json, ${hasMetaJson ? "COALESCE(meta_json, '{}')" : "'{}'"}, status, pinned, locked, featured, accepted_reply_id,
          reply_count, reaction_count, view_count, last_reply_at, last_reply_user_id,
          created_at, updated_at
        FROM circle_threads;

        DROP TABLE circle_threads;
        ALTER TABLE circle_threads_new RENAME TO circle_threads;

        CREATE INDEX IF NOT EXISTS circle_threads_feed_idx
          ON circle_threads(circle_id, status, pinned DESC, last_reply_at DESC, created_at DESC);
        CREATE INDEX IF NOT EXISTS circle_threads_author_idx
          ON circle_threads(author_id, status, created_at DESC);
        CREATE INDEX IF NOT EXISTS circle_threads_kind_idx
          ON circle_threads(circle_id, kind, status, created_at DESC);

        CREATE TRIGGER IF NOT EXISTS circle_threads_fts_ai AFTER INSERT ON circle_threads BEGIN
          INSERT INTO circle_threads_fts(rowid, title, content_md) VALUES (new.rowid, new.title, new.content_md);
        END;
        CREATE TRIGGER IF NOT EXISTS circle_threads_fts_ad AFTER DELETE ON circle_threads BEGIN
          INSERT INTO circle_threads_fts(circle_threads_fts, rowid, title, content_md)
          VALUES ('delete', old.rowid, old.title, old.content_md);
        END;
        CREATE TRIGGER IF NOT EXISTS circle_threads_fts_au AFTER UPDATE ON circle_threads BEGIN
          INSERT INTO circle_threads_fts(circle_threads_fts, rowid, title, content_md)
          VALUES ('delete', old.rowid, old.title, old.content_md);
          INSERT INTO circle_threads_fts(rowid, title, content_md) VALUES (new.rowid, new.title, new.content_md);
        END;
        INSERT INTO circle_threads_fts(circle_threads_fts) VALUES('rebuild');

        CREATE TABLE IF NOT EXISTS circle_poll_options (
          id TEXT PRIMARY KEY,
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          label TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS circle_poll_options_thread_idx
          ON circle_poll_options(thread_id, sort_order ASC);

        CREATE TABLE IF NOT EXISTS circle_poll_votes (
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          option_id TEXT NOT NULL REFERENCES circle_poll_options(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          PRIMARY KEY (thread_id, option_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS circle_poll_votes_user_idx
          ON circle_poll_votes(thread_id, user_id);

        CREATE TABLE IF NOT EXISTS circle_event_rsvps (
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status TEXT NOT NULL CHECK(status IN ('going', 'interested')),
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (thread_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS circle_event_rsvps_status_idx
          ON circle_event_rsvps(thread_id, status, updated_at DESC);

        CREATE TABLE IF NOT EXISTS circle_debate_stances (
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          side TEXT NOT NULL CHECK(side IN ('pro', 'con', 'neutral')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (thread_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS circle_debate_stances_side_idx
          ON circle_debate_stances(thread_id, side);
      `);

      const fkErrors = db.prepare('PRAGMA foreign_key_check').all();
      if (fkErrors.length > 0) {
        throw new Error(`M11 foreign_key_check failed: ${JSON.stringify(fkErrors)}`);
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(11, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }

  // Migration 12: Shanshi (山石 · SS) Community Currency, Ledger, Check-ins, Resource Unlocks & Economy Notifications
  if (!applied.has(12)) {
    const now = new Date().toISOString();
    const bizDate = getBizDate(now, DEFAULT_ECONOMY_CONFIG.timezone);
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    try {
      // 1. Extend users with coin ledger snapshots, check-in state, custom seal & username cooldown
      if (!hasColumn(db, 'users', 'coin_balance')) {
        db.exec('ALTER TABLE users ADD COLUMN coin_balance INTEGER NOT NULL DEFAULT 0 CHECK(coin_balance >= 0)');
      }
      if (!hasColumn(db, 'users', 'coin_earned_total')) {
        db.exec('ALTER TABLE users ADD COLUMN coin_earned_total INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'users', 'coin_spent_total')) {
        db.exec('ALTER TABLE users ADD COLUMN coin_spent_total INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'users', 'coin_level')) {
        db.exec('ALTER TABLE users ADD COLUMN coin_level INTEGER NOT NULL DEFAULT 1');
      }
      if (!hasColumn(db, 'users', 'checkin_streak')) {
        db.exec('ALTER TABLE users ADD COLUMN checkin_streak INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'users', 'last_checkin_date')) {
        db.exec("ALTER TABLE users ADD COLUMN last_checkin_date TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'custom_seal')) {
        db.exec("ALTER TABLE users ADD COLUMN custom_seal TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'custom_seal_enabled')) {
        db.exec('ALTER TABLE users ADD COLUMN custom_seal_enabled INTEGER NOT NULL DEFAULT 1 CHECK(custom_seal_enabled IN (0, 1))');
      }
      if (!hasColumn(db, 'users', 'last_username_change_at')) {
        db.exec("ALTER TABLE users ADD COLUMN last_username_change_at TEXT NOT NULL DEFAULT ''");
      }

      // 2. Track authenticated member author on guestbook messages for rewards & clawbacks
      if (!hasColumn(db, 'messages', 'author_user_id')) {
        db.exec('ALTER TABLE messages ADD COLUMN author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL');
      }
      db.exec('CREATE INDEX IF NOT EXISTS messages_author_user_idx ON messages(author_user_id, created_at DESC)');

      // 3. Extend circle_threads for Q&A bounty, 24h highlight card, bump timestamp & paid resource unlock
      if (!hasColumn(db, 'circle_threads', 'bounty_amount')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN bounty_amount INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'circle_threads', 'bounty_status')) {
        db.exec(
          "ALTER TABLE circle_threads ADD COLUMN bounty_status TEXT NOT NULL DEFAULT 'none' CHECK(bounty_status IN ('none', 'open', 'awarded', 'refunded'))",
        );
      }
      if (!hasColumn(db, 'circle_threads', 'bounty_winner_id')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN bounty_winner_id TEXT REFERENCES users(id) ON DELETE SET NULL');
      }
      if (!hasColumn(db, 'circle_threads', 'highlighted_until')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN highlighted_until TEXT');
      }
      if (!hasColumn(db, 'circle_threads', 'last_bumped_at')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN last_bumped_at TEXT');
      }
      if (!hasColumn(db, 'circle_threads', 'unlock_price')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN unlock_price INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'circle_threads', 'locked_content_md')) {
        db.exec("ALTER TABLE circle_threads ADD COLUMN locked_content_md TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'circle_threads', 'locked_content_html')) {
        db.exec("ALTER TABLE circle_threads ADD COLUMN locked_content_html TEXT NOT NULL DEFAULT ''");
      }

      // 4. Extend user_notification_prefs with granular economy notification controls & cooldown tracking
      if (!hasColumn(db, 'user_notification_prefs', 'inapp_economy')) {
        db.exec('ALTER TABLE user_notification_prefs ADD COLUMN inapp_economy INTEGER NOT NULL DEFAULT 1 CHECK(inapp_economy IN (0, 1))');
      }
      if (!hasColumn(db, 'user_notification_prefs', 'email_economy_events')) {
        db.exec(
          'ALTER TABLE user_notification_prefs ADD COLUMN email_economy_events INTEGER NOT NULL DEFAULT 1 CHECK(email_economy_events IN (0, 1))',
        );
      }
      if (!hasColumn(db, 'user_notification_prefs', 'email_economy_digest')) {
        db.exec(
          'ALTER TABLE user_notification_prefs ADD COLUMN email_economy_digest INTEGER NOT NULL DEFAULT 0 CHECK(email_economy_digest IN (0, 1))',
        );
      }
      if (!hasColumn(db, 'user_notification_prefs', 'last_economy_email_at')) {
        db.exec("ALTER TABLE user_notification_prefs ADD COLUMN last_economy_email_at TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'user_notification_prefs', 'last_economy_digest_week')) {
        db.exec("ALTER TABLE user_notification_prefs ADD COLUMN last_economy_digest_week TEXT NOT NULL DEFAULT ''");
      }

      // 5. Rebuild user_notifications to expand type CHECK constraint with 5 economy notification types
      db.exec(`
        CREATE TABLE user_notifications_new (
          id TEXT PRIMARY KEY,
          recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          type TEXT NOT NULL CHECK(type IN (
            'thread_reply', 'reply_reply', 'mention', 'thread_accepted',
            'join_approved', 'join_rejected', 'new_join_request',
            'circle_role_changed', 'circle_muted', 'circle_banned',
            'new_report', 'report_resolved',
            'coin_tip', 'coin_bounty', 'coin_unlock', 'coin_milestone', 'coin_admin_adjust'
          )),
          circle_id TEXT REFERENCES circles(id) ON DELETE CASCADE,
          thread_id TEXT REFERENCES circle_threads(id) ON DELETE CASCADE,
          reply_id TEXT REFERENCES circle_replies(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          excerpt TEXT NOT NULL DEFAULT '',
          link_url TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
          created_at TEXT NOT NULL,
          read_at TEXT
        );

        INSERT INTO user_notifications_new (
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        )
        SELECT
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        FROM user_notifications;

        DROP TABLE user_notifications;
        ALTER TABLE user_notifications_new RENAME TO user_notifications;

        CREATE INDEX IF NOT EXISTS user_notifications_inbox_idx
          ON user_notifications(recipient_id, is_read, created_at DESC);
        CREATE INDEX IF NOT EXISTS user_notifications_type_idx
          ON user_notifications(recipient_id, type, created_at DESC);
      `);

      // 6. Create coin_ledger, coin_checkins & coin_unlocks
      db.exec(`
        CREATE TABLE IF NOT EXISTS coin_ledger (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          delta INTEGER NOT NULL,
          balance_after INTEGER NOT NULL CHECK(balance_after >= 0),
          kind TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'other',
          counts_toward_daily_cap INTEGER NOT NULL DEFAULT 0 CHECK(counts_toward_daily_cap IN (0, 1)),
          biz_date TEXT NOT NULL,
          ref_type TEXT NOT NULL DEFAULT '',
          ref_id TEXT NOT NULL DEFAULT '',
          counterparty_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          note TEXT NOT NULL DEFAULT '',
          meta_json TEXT NOT NULL DEFAULT '{}',
          idempotency_key TEXT UNIQUE,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS coin_ledger_user_time_idx
          ON coin_ledger(user_id, created_at DESC, id DESC);
        CREATE INDEX IF NOT EXISTS coin_ledger_user_biz_kind_idx
          ON coin_ledger(user_id, biz_date, kind);
        CREATE INDEX IF NOT EXISTS coin_ledger_ref_idx
          ON coin_ledger(ref_type, ref_id, kind);
        CREATE INDEX IF NOT EXISTS coin_ledger_kind_time_idx
          ON coin_ledger(kind, created_at DESC);
        CREATE INDEX IF NOT EXISTS coin_ledger_time_idx
          ON coin_ledger(created_at DESC);

        CREATE TABLE IF NOT EXISTS coin_checkins (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          checkin_date TEXT NOT NULL,
          streak_day INTEGER NOT NULL DEFAULT 1,
          reward_amount INTEGER NOT NULL DEFAULT 0,
          is_makeup INTEGER NOT NULL DEFAULT 0 CHECK(is_makeup IN (0, 1)),
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, checkin_date)
        );
        CREATE INDEX IF NOT EXISTS coin_checkins_user_date_idx
          ON coin_checkins(user_id, checkin_date DESC);

        CREATE TABLE IF NOT EXISTS coin_unlocks (
          target_type TEXT NOT NULL CHECK(target_type IN ('thread')),
          target_id TEXT NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          price_paid INTEGER NOT NULL DEFAULT 0,
          creator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          creator_share INTEGER NOT NULL DEFAULT 0,
          burned_amount INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          PRIMARY KEY (target_type, target_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS coin_unlocks_target_idx
          ON coin_unlocks(target_type, target_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS coin_unlocks_user_idx
          ON coin_unlocks(user_id, created_at DESC);
      `);

      // 7. Idempotent genesis airdrop for pre-existing active users (capped at 500 SS)
      const activeUsers = db
        .prepare("SELECT id, coin_balance, coin_earned_total FROM users WHERE status = 'active'")
        .all();
      const countThreads = db.prepare(
        "SELECT COUNT(*) AS c FROM circle_threads WHERE author_id = ? AND status = 'published'",
      );
      const countReplies = db.prepare(
        "SELECT COUNT(*) AS c FROM circle_replies WHERE author_id = ? AND status = 'published'",
      );
      const countComments = db.prepare(
        "SELECT COUNT(*) AS c FROM comments WHERE author_user_id = ? AND status = 'published'",
      );
      const insertGenesis = db.prepare(
        `INSERT OR IGNORE INTO coin_ledger (
          id, user_id, delta, balance_after, kind, category, counts_toward_daily_cap,
          biz_date, ref_type, ref_id, counterparty_id, note, meta_json, idempotency_key, created_at
        ) VALUES (?, ?, ?, ?, 'genesis_airdrop', 'checkin_bonus', 0, ?, 'system', 'genesis', NULL, ?, ?, ?, ?)`,
      );
      const updateUserCoins = db.prepare(
        'UPDATE users SET coin_balance = coin_balance + ?, coin_earned_total = coin_earned_total + ? WHERE id = ?',
      );

      for (const u of activeUsers) {
        const threads = Number(countThreads.get(u.id)?.c || 0);
        const replies = Number(countReplies.get(u.id)?.c || 0);
        const comments = Number(countComments.get(u.id)?.c || 0);
        const grant = Math.min(500, 50 + threads * 10 + replies * 4 + comments * 5);
        if (grant <= 0) continue;
        const idemKey = `genesis_airdrop:${u.id}`;
        const nextBalance = Number(u.coin_balance || 0) + grant;
        const res = insertGenesis.run(
          randomUUID(),
          u.id,
          grant,
          nextBalance,
          bizDate,
          '山石上线创世回馈（按历史活跃贡献补发）',
          JSON.stringify({ threads, replies, comments, capped: 500 }),
          idemKey,
          now,
        );
        if (Number(res.changes || 0) > 0) {
          updateUserCoins.run(grant, grant, u.id);
        }
      }

      const fkErrors = db.prepare('PRAGMA foreign_key_check').all();
      if (fkErrors.length > 0) {
        throw new Error(`M12 foreign_key_check failed: ${JSON.stringify(fkErrors)}`);
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(12, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }

  // Migration 13: Shanshi Ecosystem 2.0 — Inventory/Bag, Medals, UID Market Pricing & Arcade Game Sessions
  if (!applied.has(13)) {
    const now = new Date().toISOString();
    const hasCol = (table, col) =>
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((c) => c.name === col);

    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    try {
      // 1. Extend users with avatar_frame, checkin_boost_remaining, last_uid_purchase_at
      if (!hasCol('users', 'avatar_frame')) {
        db.exec("ALTER TABLE users ADD COLUMN avatar_frame TEXT NOT NULL DEFAULT ''");
      }
      if (!hasCol('users', 'checkin_boost_remaining')) {
        db.exec('ALTER TABLE users ADD COLUMN checkin_boost_remaining INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('users', 'last_uid_purchase_at')) {
        db.exec('ALTER TABLE users ADD COLUMN last_uid_purchase_at TEXT');
      }

      // 2. Extend uid_reservations with Shanshi market pricing fields
      if (!hasCol('uid_reservations', 'for_sale')) {
        db.exec('ALTER TABLE uid_reservations ADD COLUMN for_sale INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('uid_reservations', 'coin_price')) {
        db.exec('ALTER TABLE uid_reservations ADD COLUMN coin_price INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('uid_reservations', 'sold_at')) {
        db.exec('ALTER TABLE uid_reservations ADD COLUMN sold_at TEXT');
      }
      if (!hasCol('uid_reservations', 'sold_to')) {
        db.exec('ALTER TABLE uid_reservations ADD COLUMN sold_to TEXT');
      }

      // 3. Extend uid_rules with self-pick Shanshi pricing fields
      if (!hasCol('uid_rules', 'allow_self_pick')) {
        db.exec('ALTER TABLE uid_rules ADD COLUMN allow_self_pick INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('uid_rules', 'sale_price')) {
        db.exec('ALTER TABLE uid_rules ADD COLUMN sale_price INTEGER NOT NULL DEFAULT 0');
      }

      // 4. Create user_inventory (bag items & permanent cosmetics)
      db.exec(`
        CREATE TABLE IF NOT EXISTS user_inventory (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          item_key TEXT NOT NULL,
          quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
          meta_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(user_id, item_key)
        );
        CREATE INDEX IF NOT EXISTS user_inventory_user_idx ON user_inventory(user_id, item_key);
      `);

      // 5. Create user_medals (owned & equipped medals)
      db.exec(`
        CREATE TABLE IF NOT EXISTS user_medals (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          medal_key TEXT NOT NULL,
          source TEXT NOT NULL DEFAULT 'achievement',
          granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          note TEXT NOT NULL DEFAULT '',
          equipped INTEGER NOT NULL DEFAULT 0,
          equip_order INTEGER NOT NULL DEFAULT 0,
          acquired_at TEXT NOT NULL,
          UNIQUE(user_id, medal_key)
        );
        CREATE INDEX IF NOT EXISTS user_medals_user_idx ON user_medals(user_id, equipped DESC, equip_order ASC);
        CREATE INDEX IF NOT EXISTS user_medals_key_idx ON user_medals(medal_key);
      `);

      // 6. Create economy_game_sessions (server-authoritative arcade state & audit log)
      db.exec(`
        CREATE TABLE IF NOT EXISTS economy_game_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          game_type TEXT NOT NULL CHECK (game_type IN ('quarry','codebreaker','mines','wheel','blackjack','hilo')),
          status TEXT NOT NULL CHECK (status IN ('active','won','lost','cashed_out','push')),
          bet_amount INTEGER NOT NULL DEFAULT 0,
          payout_amount INTEGER NOT NULL DEFAULT 0,
          state_json TEXT NOT NULL DEFAULT '{}',
          biz_date TEXT NOT NULL,
          created_at TEXT NOT NULL,
          finished_at TEXT
        );
        CREATE INDEX IF NOT EXISTS eco_games_user_day_idx
          ON economy_game_sessions(user_id, game_type, biz_date);
        CREATE INDEX IF NOT EXISTS eco_games_user_active_idx
          ON economy_game_sessions(user_id, game_type, status);
        CREATE INDEX IF NOT EXISTS eco_games_type_time_idx
          ON economy_game_sessions(game_type, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_eco_game_type_date_status
          ON economy_game_sessions(game_type, biz_date, status);
      `);

      // 7. Seed sensible default market prices on standard exact reserved UIDs (admin editable in UID Vault)
      const defaultExactPrices = [
        { uid: 520, price: 880 },
        { uid: 666, price: 1200 },
        { uid: 888, price: 1800 },
        { uid: 1314, price: 1080 },
        { uid: 2026, price: 520 },
      ];
      const setExactPrice = db.prepare(
        `UPDATE uid_reservations
         SET for_sale = 1, coin_price = ?, updated_at = ?
         WHERE action = 'reserve' AND kind = 'exact' AND uid_start = ? AND uid_end = ? AND coin_price = 0`,
      );
      for (const item of defaultExactPrices) {
        setExactPrice.run(item.price, now, item.uid, item.uid);
      }

      // Seed sensible default self-pick prices for mid-tier vanity rules (admin editable in UID Vault)
      const defaultRulePrices = [
        { key: 'double_pair', price: 360 },
        { key: 'alternating', price: 380 },
        { key: 'palindrome', price: 420 },
        { key: 'sequential', price: 460 },
      ];
      const setRulePrice = db.prepare(
        `UPDATE uid_rules
         SET allow_self_pick = 1, sale_price = ?, updated_at = ?
         WHERE rule_key = ? AND sale_price = 0`,
      );
      for (const rp of defaultRulePrices) {
        setRulePrice.run(rp.price, now, rp.key);
      }

      const fkErrors = db.prepare('PRAGMA foreign_key_check').all();
      if (fkErrors.length > 0) {
        throw new Error(`M13 foreign_key_check failed: ${JSON.stringify(fkErrors)}`);
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(13, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }

  // Migration 14: Extended Shanshi Boosters (Daily Cap Bonus, Arcade Daily Limit Bonus, Quarry Pity Bonus, Codebreaker Extra Steps)
  if (!applied.has(14)) {
    const now = new Date().toISOString();
    const hasCol = (table, col) =>
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((c) => c.name === col);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasCol('users', 'daily_cap_bonus_date')) {
        db.exec("ALTER TABLE users ADD COLUMN daily_cap_bonus_date TEXT NOT NULL DEFAULT ''");
      }
      if (!hasCol('users', 'daily_cap_bonus_amount')) {
        db.exec('ALTER TABLE users ADD COLUMN daily_cap_bonus_amount INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('users', 'arcade_limit_bonus_date')) {
        db.exec("ALTER TABLE users ADD COLUMN arcade_limit_bonus_date TEXT NOT NULL DEFAULT ''");
      }
      if (!hasCol('users', 'arcade_limit_bonus_amount')) {
        db.exec('ALTER TABLE users ADD COLUMN arcade_limit_bonus_amount INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('users', 'quarry_pity_bonus')) {
        db.exec('ALTER TABLE users ADD COLUMN quarry_pity_bonus INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('users', 'codebreaker_extra_attempts')) {
        db.exec('ALTER TABLE users ADD COLUMN codebreaker_extra_attempts INTEGER NOT NULL DEFAULT 0');
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(14, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 15: Per-circle allow_non_member_interact toggle (public circles can allow non-members to reply & interact)
  if (!applied.has(15)) {
    const now = new Date().toISOString();
    const hasCol = (table, col) =>
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((c) => c.name === col);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasCol('circles', 'allow_non_member_interact')) {
        db.exec(
          'ALTER TABLE circles ADD COLUMN allow_non_member_interact INTEGER NOT NULL DEFAULT 1 CHECK(allow_non_member_interact IN (0, 1))',
        );
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(15, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 16: Guarantee Extended Shanshi Boosters columns exist on all upgraded databases
  // (Even if an earlier branch previously recorded schema_migrations version 14)
  if (!applied.has(16)) {
    const now = new Date().toISOString();
    const hasCol = (table, col) =>
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((c) => c.name === col);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasCol('users', 'daily_cap_bonus_date')) {
        db.exec("ALTER TABLE users ADD COLUMN daily_cap_bonus_date TEXT NOT NULL DEFAULT ''");
      }
      if (!hasCol('users', 'daily_cap_bonus_amount')) {
        db.exec('ALTER TABLE users ADD COLUMN daily_cap_bonus_amount INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('users', 'arcade_limit_bonus_date')) {
        db.exec("ALTER TABLE users ADD COLUMN arcade_limit_bonus_date TEXT NOT NULL DEFAULT ''");
      }
      if (!hasCol('users', 'arcade_limit_bonus_amount')) {
        db.exec('ALTER TABLE users ADD COLUMN arcade_limit_bonus_amount INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('users', 'quarry_pity_bonus')) {
        db.exec('ALTER TABLE users ADD COLUMN quarry_pity_bonus INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasCol('users', 'codebreaker_extra_attempts')) {
        db.exec('ALTER TABLE users ADD COLUMN codebreaker_extra_attempts INTEGER NOT NULL DEFAULT 0');
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(16, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 17: Arcade 2.0 — Expand economy_game_sessions CHECK constraints for wheel/blackjack/hilo + push status & composite leaderboard index
  if (!applied.has(17)) {
    const now = new Date().toISOString();
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE economy_game_sessions_v2 (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          game_type TEXT NOT NULL CHECK (game_type IN ('quarry','codebreaker','mines','wheel','blackjack','hilo')),
          status TEXT NOT NULL CHECK (status IN ('active','won','lost','cashed_out','push')),
          bet_amount INTEGER NOT NULL DEFAULT 0,
          payout_amount INTEGER NOT NULL DEFAULT 0,
          state_json TEXT NOT NULL DEFAULT '{}',
          biz_date TEXT NOT NULL,
          created_at TEXT NOT NULL,
          finished_at TEXT
        );

        INSERT INTO economy_game_sessions_v2 (
          id, user_id, game_type, status, bet_amount, payout_amount,
          state_json, biz_date, created_at, finished_at
        )
        SELECT id, user_id, game_type, status, bet_amount, payout_amount,
               state_json, biz_date, created_at, finished_at
        FROM economy_game_sessions;

        DROP TABLE economy_game_sessions;
        ALTER TABLE economy_game_sessions_v2 RENAME TO economy_game_sessions;

        CREATE INDEX IF NOT EXISTS eco_games_user_day_idx
          ON economy_game_sessions(user_id, game_type, biz_date);
        CREATE INDEX IF NOT EXISTS eco_games_user_active_idx
          ON economy_game_sessions(user_id, game_type, status);
        CREATE INDEX IF NOT EXISTS eco_games_type_time_idx
          ON economy_game_sessions(game_type, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_eco_game_type_date_status
          ON economy_game_sessions(game_type, biz_date, status);
      `);

      const fkErrors = db.prepare('PRAGMA foreign_key_check').all();
      if (fkErrors.length > 0) {
        throw new Error(`M17 foreign_key_check failed: ${JSON.stringify(fkErrors)}`);
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(17, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }

  // Migration 18: Split Shanshi Market (/shanshi) and Shanshi Arcade (/arcade) into independent first-class nav items
  if (!applied.has(18)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      const existingNav = db.prepare("SELECT value_json FROM site_settings WHERE key = 'navItems'").get();
      if (existingNav?.value_json) {
        try {
          const arr = JSON.parse(existingNav.value_json);
          if (Array.isArray(arr) && arr.length > 0) {
            let changed = false;
            const hasShanshi = arr.some((i) => i && i.kind === 'builtin' && i.key === 'shanshi');
            const hasArcade = arr.some((i) => i && i.kind === 'builtin' && i.key === 'arcade');
            const circlesIdx = arr.findIndex((i) => i && i.key === 'circles');
            const blogIdx = arr.findIndex((i) => i && i.key === 'blog');
            let insertAt = circlesIdx >= 0 ? circlesIdx + 1 : blogIdx >= 0 ? blogIdx + 1 : 0;
            if (!hasShanshi) {
              arr.splice(insertAt, 0, {
                id: 'shanshi',
                kind: 'builtin',
                key: 'shanshi',
                to: '/shanshi',
                label: '',
                enabled: true,
                external: false,
              });
              insertAt += 1;
              changed = true;
            } else {
              const sIdx = arr.findIndex((i) => i && i.kind === 'builtin' && i.key === 'shanshi');
              insertAt = sIdx >= 0 ? sIdx + 1 : insertAt;
            }
            if (!hasArcade) {
              arr.splice(insertAt, 0, {
                id: 'arcade',
                kind: 'builtin',
                key: 'arcade',
                to: '/arcade',
                label: '',
                enabled: true,
                external: false,
              });
              changed = true;
            }
            if (changed) {
              db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'navItems'").run(
                JSON.stringify(arr),
                now,
              );
            }
          }
        } catch {
          /* ignore malformed navItems */
        }
      }

      const existingMods = db.prepare("SELECT value_json FROM site_settings WHERE key = 'navModules'").get();
      if (existingMods?.value_json) {
        try {
          const mods = JSON.parse(existingMods.value_json);
          if (mods && typeof mods === 'object' && !Array.isArray(mods)) {
            let changed = false;
            if (!('shanshi' in mods)) {
              mods.shanshi = true;
              changed = true;
            }
            if (!('arcade' in mods)) {
              mods.arcade = true;
              changed = true;
            }
            if (changed) {
              db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'navModules'").run(
                JSON.stringify(mods),
                now,
              );
            }
          }
        } catch {
          /* ignore */
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(18, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 19: Upgrade unmodified legacy 7-level growth ladder to the 30-level ladder while preserving all other economy settings
  if (!applied.has(19)) {
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      const ecoRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'economy'").get();
      if (ecoRow?.value_json) {
        try {
          const ecoObj = JSON.parse(ecoRow.value_json);
          if (ecoObj && typeof ecoObj === 'object' && isLegacyDefault7Levels(ecoObj.levels)) {
            ecoObj.levels = DEFAULT_ECONOMY_LEVELS.map((lvl) => ({ ...lvl }));
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'economy'").run(
              JSON.stringify(ecoObj),
              now,
            );
          }
        } catch {
          /* ignore malformed json */
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(19, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 20: Add legal consent audit columns to users (version, accepted timestamp, IP)
  if (!applied.has(20)) {
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
      if (!userCols.has('legal_accepted_version')) {
        db.exec('ALTER TABLE users ADD COLUMN legal_accepted_version TEXT DEFAULT NULL');
      }
      if (!userCols.has('legal_accepted_at')) {
        db.exec('ALTER TABLE users ADD COLUMN legal_accepted_at TEXT DEFAULT NULL');
      }
      if (!userCols.has('legal_accepted_ip')) {
        db.exec('ALTER TABLE users ADD COLUMN legal_accepted_ip TEXT DEFAULT NULL');
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(20, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 21: Single-use Proof-of-Work challenge & token replay-guard store
  if (!applied.has(21)) {
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS pow_consumed (
          token_key TEXT PRIMARY KEY,
          expires_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_pow_consumed_exp ON pow_consumed(expires_at);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(21, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 22: Built-in @ai assistant account, invocation ledger, scene reply metadata & ai_reply notification type
  if (!applied.has(22)) {
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      if (!hasColumn(db, 'users', 'is_ai')) {
        db.exec('ALTER TABLE users ADD COLUMN is_ai INTEGER NOT NULL DEFAULT 0 CHECK(is_ai IN (0, 1))');
      }
      if (!hasColumn(db, 'circle_replies', 'ai_model')) {
        db.exec("ALTER TABLE circle_replies ADD COLUMN ai_model TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'comments', 'ai_model')) {
        db.exec("ALTER TABLE comments ADD COLUMN ai_model TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'messages', 'ai_reply_md')) {
        db.exec("ALTER TABLE messages ADD COLUMN ai_reply_md TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'messages', 'ai_reply_html')) {
        db.exec("ALTER TABLE messages ADD COLUMN ai_reply_html TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'messages', 'ai_reply_model')) {
        db.exec("ALTER TABLE messages ADD COLUMN ai_reply_model TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'messages', 'ai_replied_at')) {
        db.exec('ALTER TABLE messages ADD COLUMN ai_replied_at TEXT DEFAULT NULL');
      }

      // Expand user_notifications type CHECK constraint with 'ai_reply'
      db.exec(`
        CREATE TABLE user_notifications_ai_new (
          id TEXT PRIMARY KEY,
          recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          type TEXT NOT NULL CHECK(type IN (
            'thread_reply', 'reply_reply', 'mention', 'thread_accepted', 'ai_reply',
            'join_approved', 'join_rejected', 'new_join_request',
            'circle_role_changed', 'circle_muted', 'circle_banned',
            'new_report', 'report_resolved',
            'coin_tip', 'coin_bounty', 'coin_unlock', 'coin_milestone', 'coin_admin_adjust'
          )),
          circle_id TEXT REFERENCES circles(id) ON DELETE CASCADE,
          thread_id TEXT REFERENCES circle_threads(id) ON DELETE CASCADE,
          reply_id TEXT REFERENCES circle_replies(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          excerpt TEXT NOT NULL DEFAULT '',
          link_url TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
          created_at TEXT NOT NULL,
          read_at TEXT
        );

        INSERT INTO user_notifications_ai_new (
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        )
        SELECT
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        FROM user_notifications;

        DROP TABLE user_notifications;
        ALTER TABLE user_notifications_ai_new RENAME TO user_notifications;

        CREATE INDEX IF NOT EXISTS user_notifications_inbox_idx
          ON user_notifications(recipient_id, is_read, created_at DESC);
        CREATE INDEX IF NOT EXISTS user_notifications_type_idx
          ON user_notifications(recipient_id, type, created_at DESC);
      `);

      db.exec(`
        CREATE TABLE IF NOT EXISTS ai_invocations (
          id TEXT PRIMARY KEY,
          scene TEXT NOT NULL CHECK(scene IN ('circle_thread', 'circle_reply', 'post_comment', 'guestbook')),
          trigger_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          circle_id TEXT REFERENCES circles(id) ON DELETE CASCADE,
          thread_id TEXT REFERENCES circle_threads(id) ON DELETE CASCADE,
          post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
          source_id TEXT NOT NULL,
          reply_id TEXT DEFAULT NULL,
          status TEXT NOT NULL CHECK(status IN ('pending', 'generating', 'completed', 'failed', 'cancelled')),
          provider TEXT NOT NULL DEFAULT 'openai',
          model TEXT NOT NULL DEFAULT '',
          prompt_excerpt TEXT NOT NULL DEFAULT '',
          coin_cost INTEGER NOT NULL DEFAULT 0,
          coin_refunded INTEGER NOT NULL DEFAULT 0 CHECK(coin_refunded IN (0, 1)),
          prompt_tokens INTEGER NOT NULL DEFAULT 0,
          completion_tokens INTEGER NOT NULL DEFAULT 0,
          latency_ms INTEGER NOT NULL DEFAULT 0,
          error_code TEXT NOT NULL DEFAULT '',
          error_message TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          started_at TEXT DEFAULT NULL,
          completed_at TEXT DEFAULT NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_inv_scene_source ON ai_invocations(scene, source_id);
        CREATE INDEX IF NOT EXISTS idx_ai_inv_user_created ON ai_invocations(trigger_user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_ai_inv_status_created ON ai_invocations(status, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_ai_inv_thread ON ai_invocations(thread_id, status);
        CREATE INDEX IF NOT EXISTS idx_ai_inv_post ON ai_invocations(post_id, status);
      `);

      ensureAiAssistantUser(db, DEFAULT_AI_SETTINGS, now);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(22, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 23: Full Forum Mode — board sections, open post_policy, board watches, #tags,
  // global pin & essence, immutable reply floor_num + reply edits/quotes, read progress,
  // bookmarks, thread watches, and expanded notification types
  if (!applied.has(23)) {
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      // 1. Forum board sections (1st-level categories)
      db.exec(`
        CREATE TABLE IF NOT EXISTS forum_sections (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          icon_key TEXT NOT NULL DEFAULT 'folder',
          accent_color TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0,
          is_collapsed_default INTEGER NOT NULL DEFAULT 0 CHECK(is_collapsed_default IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_forum_sections_sort
          ON forum_sections(sort_order ASC, created_at ASC);
      `);

      // 2. Extend circles table into forum boards
      if (!hasColumn(db, 'circles', 'section_id')) {
        db.exec('ALTER TABLE circles ADD COLUMN section_id TEXT DEFAULT NULL REFERENCES forum_sections(id) ON DELETE SET NULL');
      }
      if (!hasColumn(db, 'circles', 'sort_order')) {
        db.exec('ALTER TABLE circles ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'circles', 'accent_color')) {
        db.exec("ALTER TABLE circles ADD COLUMN accent_color TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'circles', 'icon_key')) {
        db.exec("ALTER TABLE circles ADD COLUMN icon_key TEXT NOT NULL DEFAULT 'hash'");
      }
      if (!hasColumn(db, 'circles', 'post_policy')) {
        db.exec(
          "ALTER TABLE circles ADD COLUMN post_policy TEXT NOT NULL DEFAULT 'all_members' CHECK(post_policy IN ('all_members', 'board_members', 'staff_only'))",
        );
      }
      if (!hasColumn(db, 'circles', 'watcher_count')) {
        db.exec('ALTER TABLE circles ADD COLUMN watcher_count INTEGER NOT NULL DEFAULT 0');
      }
      db.exec('CREATE INDEX IF NOT EXISTS idx_circles_section_sort ON circles(section_id, sort_order ASC, slug ASC)');

      // 3. Lightweight board watches (decoupled from circle_members mod/private roles)
      db.exec(`
        CREATE TABLE IF NOT EXISTS forum_board_watches (
          circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          notify_new_thread INTEGER NOT NULL DEFAULT 0 CHECK(notify_new_thread IN (0, 1)),
          created_at TEXT NOT NULL,
          PRIMARY KEY (circle_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS idx_forum_board_watches_user
          ON forum_board_watches(user_id, created_at DESC);
      `);
      db.exec(`
        INSERT OR IGNORE INTO forum_board_watches (circle_id, user_id, notify_new_thread, created_at)
        SELECT circle_id, user_id, 0, COALESCE(joined_at, updated_at)
        FROM circle_members
        WHERE status = 'active';
      `);
      db.exec(`
        UPDATE circles
        SET watcher_count = (
          SELECT COUNT(*) FROM forum_board_watches fw WHERE fw.circle_id = circles.id
        );
      `);

      // 4. Extend circle_threads with global pin, essence, tags, and floor watermark
      if (!hasColumn(db, 'circle_threads', 'global_pinned')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN global_pinned INTEGER NOT NULL DEFAULT 0 CHECK(global_pinned IN (0, 1))');
      }
      if (!hasColumn(db, 'circle_threads', 'global_pinned_at')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN global_pinned_at TEXT DEFAULT NULL');
      }
      if (!hasColumn(db, 'circle_threads', 'is_essence')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN is_essence INTEGER NOT NULL DEFAULT 0 CHECK(is_essence IN (0, 1))');
      }
      if (!hasColumn(db, 'circle_threads', 'essence_at')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN essence_at TEXT DEFAULT NULL');
      }
      if (!hasColumn(db, 'circle_threads', 'essence_by')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN essence_by TEXT DEFAULT NULL');
      }
      if (!hasColumn(db, 'circle_threads', 'tags_json')) {
        db.exec("ALTER TABLE circle_threads ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'");
      }
      if (!hasColumn(db, 'circle_threads', 'last_floor_num')) {
        db.exec('ALTER TABLE circle_threads ADD COLUMN last_floor_num INTEGER NOT NULL DEFAULT 1');
      }
      db.exec(`
        UPDATE circle_threads
        SET is_essence = 1, essence_at = COALESCE(essence_at, updated_at)
        WHERE featured = 1 AND is_essence = 0;
      `);
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_threads_global_pin
          ON circle_threads(status, global_pinned DESC, last_reply_at DESC);
        CREATE INDEX IF NOT EXISTS idx_threads_essence
          ON circle_threads(status, is_essence DESC, created_at DESC);
      `);

      // 5. Free topic #tags table
      db.exec(`
        CREATE TABLE IF NOT EXISTS circle_thread_tags (
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          tag TEXT NOT NULL,
          display_tag TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (thread_id, tag)
        );
        CREATE INDEX IF NOT EXISTS idx_thread_tags_tag
          ON circle_thread_tags(tag, created_at DESC);
      `);

      // 6. Extend circle_replies with immutable floor_num, edit tracking & quote metadata
      if (!hasColumn(db, 'circle_replies', 'floor_num')) {
        db.exec('ALTER TABLE circle_replies ADD COLUMN floor_num INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'circle_replies', 'edited_at')) {
        db.exec('ALTER TABLE circle_replies ADD COLUMN edited_at TEXT DEFAULT NULL');
      }
      if (!hasColumn(db, 'circle_replies', 'edit_count')) {
        db.exec('ALTER TABLE circle_replies ADD COLUMN edit_count INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'circle_replies', 'quote_reply_id')) {
        db.exec('ALTER TABLE circle_replies ADD COLUMN quote_reply_id TEXT DEFAULT NULL');
      }
      if (!hasColumn(db, 'circle_replies', 'quote_floor_num')) {
        db.exec('ALTER TABLE circle_replies ADD COLUMN quote_floor_num INTEGER DEFAULT NULL');
      }
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_replies_thread_floor
          ON circle_replies(thread_id, parent_id, floor_num ASC);
      `);

      // Backfill deterministic chronological floor numbers (OP is #1, top-level replies start at #2)
      const topReplies = db
        .prepare(
          `SELECT id, thread_id
           FROM circle_replies
           WHERE parent_id IS NULL
           ORDER BY thread_id ASC, created_at ASC, rowid ASC`,
        )
        .all();
      const floorByThread = new Map();
      const setFloorStmt = db.prepare('UPDATE circle_replies SET floor_num = ? WHERE id = ?');
      for (const r of topReplies) {
        const nextFloor = (floorByThread.get(r.thread_id) || 1) + 1;
        floorByThread.set(r.thread_id, nextFloor);
        setFloorStmt.run(nextFloor, r.id);
      }
      const setLastFloorStmt = db.prepare('UPDATE circle_threads SET last_floor_num = ? WHERE id = ?');
      db.exec('UPDATE circle_threads SET last_floor_num = 1');
      for (const [tid, maxFloor] of floorByThread.entries()) {
        setLastFloorStmt.run(maxFloor, tid);
      }

      // 7. Reading progress, bookmarks & thread watches
      db.exec(`
        CREATE TABLE IF NOT EXISTS circle_thread_reads (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          last_read_floor INTEGER NOT NULL DEFAULT 1,
          last_read_reply_id TEXT DEFAULT NULL,
          last_read_at TEXT NOT NULL,
          PRIMARY KEY (user_id, thread_id)
        );
        CREATE INDEX IF NOT EXISTS idx_thread_reads_user
          ON circle_thread_reads(user_id, last_read_at DESC);

        CREATE TABLE IF NOT EXISTS circle_thread_bookmarks (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, thread_id)
        );
        CREATE INDEX IF NOT EXISTS idx_thread_bookmarks_user
          ON circle_thread_bookmarks(user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS circle_thread_watches (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          thread_id TEXT NOT NULL REFERENCES circle_threads(id) ON DELETE CASCADE,
          level TEXT NOT NULL DEFAULT 'watching' CHECK(level IN ('watching', 'normal', 'muted')),
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, thread_id)
        );
        CREATE INDEX IF NOT EXISTS idx_thread_watches_thread
          ON circle_thread_watches(thread_id, level);
        CREATE INDEX IF NOT EXISTS idx_thread_watches_user
          ON circle_thread_watches(user_id, level, created_at DESC);
      `);

      // Seed authors as watching their own active threads
      db.exec(`
        INSERT OR IGNORE INTO circle_thread_watches (user_id, thread_id, level, created_at)
        SELECT author_id, id, 'watching', created_at
        FROM circle_threads
        WHERE status = 'published';
      `);

      // 8. Expand user_notifications CHECK constraint with thread_watch_reply & thread_essence
      db.exec(`
        CREATE TABLE user_notifications_forum_new (
          id TEXT PRIMARY KEY,
          recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          type TEXT NOT NULL CHECK(type IN (
            'thread_reply', 'reply_reply', 'mention', 'thread_accepted', 'ai_reply',
            'thread_watch_reply', 'thread_essence',
            'join_approved', 'join_rejected', 'new_join_request',
            'circle_role_changed', 'circle_muted', 'circle_banned',
            'new_report', 'report_resolved',
            'coin_tip', 'coin_bounty', 'coin_unlock', 'coin_milestone', 'coin_admin_adjust'
          )),
          circle_id TEXT REFERENCES circles(id) ON DELETE CASCADE,
          thread_id TEXT REFERENCES circle_threads(id) ON DELETE CASCADE,
          reply_id TEXT REFERENCES circle_replies(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          excerpt TEXT NOT NULL DEFAULT '',
          link_url TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
          created_at TEXT NOT NULL,
          read_at TEXT
        );

        INSERT INTO user_notifications_forum_new (
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        )
        SELECT
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        FROM user_notifications;

        DROP TABLE user_notifications;
        ALTER TABLE user_notifications_forum_new RENAME TO user_notifications;

        CREATE INDEX IF NOT EXISTS user_notifications_inbox_idx
          ON user_notifications(recipient_id, is_read, created_at DESC);
        CREATE INDEX IF NOT EXISTS user_notifications_type_idx
          ON user_notifications(recipient_id, type, created_at DESC);
      `);

      // 9. Seed 3 default 1st-level forum sections and assign existing boards
      const defaultSections = [
        {
          id: 'sec_tech_build',
          slug: 'tech-build',
          name: '技术与创造',
          description: '系统工程、界面工艺、开源项目与 AI 探索',
          iconKey: 'code',
          accentColor: '#FF4D00',
          sortOrder: 10,
        },
        {
          id: 'sec_assets_ship',
          slug: 'assets-ship',
          name: '产品与资产',
          description: '独立开发、出海增长、极品域名与数字资产',
          iconKey: 'compass',
          accentColor: '#2563EB',
          sortOrder: 20,
        },
        {
          id: 'sec_plaza_read',
          slug: 'plaza-read',
          name: '广场与深读',
          description: '日常闲谈、长文精读与站内运营协作',
          iconKey: 'book',
          accentColor: '#15803D',
          sortOrder: 30,
        },
      ];
      const insertSection = db.prepare(
        `INSERT OR IGNORE INTO forum_sections (
          id, slug, name, description, icon_key, accent_color, sort_order, is_collapsed_default, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      );
      for (const sec of defaultSections) {
        insertSection.run(sec.id, sec.slug, sec.name, sec.description, sec.iconKey, sec.accentColor, sec.sortOrder, now, now);
      }

      const boardAssignments = [
        ['systems-lab', 'sec_tech_build', 10, '#FF4D00'],
        ['swiss-grid', 'sec_tech_build', 20, '#E11D48'],
        ['opensource', 'sec_tech_build', 30, '#0D9488'],
        ['ai', 'sec_tech_build', 40, '#7C3AED'],
        ['indie-ship', 'sec_assets_ship', 10, '#2563EB'],
        ['domain-vault', 'sec_assets_ship', 20, '#D97706'],
        ['domains', 'sec_assets_ship', 30, '#0284C7'],
        ['daily', 'sec_plaza_read', 10, '#16A34A'],
        ['reading-club', 'sec_plaza_read', 20, '#6366F1'],
        ['core-ops', 'sec_plaza_read', 30, '#475569'],
      ];
      const assignBoard = db.prepare(
        `UPDATE circles
         SET section_id = COALESCE(section_id, ?),
             sort_order = CASE WHEN sort_order = 0 THEN ? ELSE sort_order END,
             accent_color = CASE WHEN accent_color = '' THEN ? ELSE accent_color END
         WHERE slug = ?`,
      );
      for (const [slug, secId, order, color] of boardAssignments) {
        assignBoard.run(secId, order, color, slug);
      }
      // Put any remaining uncategorized boards into plaza-read so no board is orphaned
      db.prepare("UPDATE circles SET section_id = 'sec_plaza_read' WHERE section_id IS NULL").run();

      // Open public boards for direct member posting (zero "join first" friction)
      db.exec(`
        UPDATE circles
        SET post_policy = CASE
          WHEN allow_member_threads = 0 THEN 'staff_only'
          WHEN visibility = 'public' THEN 'all_members'
          ELSE 'board_members'
        END,
        allow_non_member_interact = CASE
          WHEN visibility = 'public' THEN 1
          ELSE allow_non_member_interact
        END;
      `);

      // Migrate stored navItems built-in circles link '/circles' -> '/forum'
      const navRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'navItems'").get();
      if (navRow && navRow.value_json) {
        try {
          const parsed = JSON.parse(navRow.value_json);
          if (Array.isArray(parsed)) {
            let changed = false;
            const next = parsed.map((item) => {
              if (item && item.kind === 'builtin' && item.key === 'circles' && item.to === '/circles') {
                changed = true;
                return { ...item, to: '/forum' };
              }
              return item;
            });
            if (changed) {
              db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'navItems'").run(
                JSON.stringify(next),
                now,
              );
            }
          }
        } catch {
          // ignore malformed navItems
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(23, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 24: Normalize seeded board prose ("本圈子"/"圈友" -> "本板块"/"坛友"),
  // upgrade untouched default site subtitle/description to Forum branding, and canonicalize
  // legacy notification link_url values (/c/:slug/t/:id -> /t/:id, /c/:slug -> /f/:slug).
  if (!applied.has(24)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      // 1. Clean up seeded legacy circle phrasing in board descriptions & rules
      const boardRows = db.prepare('SELECT id, description_md, rules_md FROM circles').all();
      const updBoard = db.prepare('UPDATE circles SET description_md = ?, rules_md = ?, updated_at = ? WHERE id = ?');
      const replaceBoardProse = (text) =>
        String(text || '')
          .replaceAll('本圈子', '本板块')
          .replaceAll('受限阅读圈子', '受限阅读板块')
          .replaceAll('圈子介绍', '板块介绍')
          .replaceAll('** 圈子', '** 板块')
          .replaceAll('本圈聚焦', '本板块聚焦')
          .replaceAll('圈友', '坛友');
      for (const b of boardRows) {
        const nextDesc = replaceBoardProse(b.description_md);
        const nextRules = replaceBoardProse(b.rules_md);
        if (nextDesc !== b.description_md || nextRules !== b.rules_md) {
          updBoard.run(nextDesc, nextRules, now, b.id);
        }
      }

      // 2. Smoothly upgrade unmodified legacy default siteSubtitle / siteDescription / friendLinks description
      const subRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'siteSubtitle'").get();
      if (subRow?.value_json === JSON.stringify('山色有无中 · 独立写作、圈子与全球足迹')) {
        db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'siteSubtitle'").run(
          JSON.stringify(DEFAULT_SITE_SETTINGS.siteSubtitle),
          now,
        );
      }
      const descRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'siteDescription'").get();
      if (
        descRow?.value_json ===
        JSON.stringify('山色（Shanse）—— 山色有无中，独立写作、圈子社区、瑞士工业设计系统、稀有双字母域名藏品与全球访客观测台。')
      ) {
        db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'siteDescription'").run(
          JSON.stringify(DEFAULT_SITE_SETTINGS.siteDescription),
          now,
        );
      }
      const flRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'friendLinks'").get();
      if (flRow?.value_json) {
        try {
          const parsed = JSON.parse(flRow.value_json);
          if (parsed?.mySiteInfo?.description === '山色有无中 · 独立写作、圈子与全球足迹') {
            parsed.mySiteInfo.description = DEFAULT_SITE_SETTINGS.friendLinks.mySiteInfo.description;
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'friendLinks'").run(
              JSON.stringify(parsed),
              now,
            );
          }
        } catch {
          // ignore malformed friendLinks JSON
        }
      }

      // 3. Canonicalize historical notification link_url values (/c/:slug/t/:id -> /t/:id, /c/:slug -> /f/:slug)
      const notifRows = db
        .prepare("SELECT id, link_url FROM user_notifications WHERE link_url LIKE '/c/%' OR link_url = '/circles'")
        .all();
      const updNotif = db.prepare('UPDATE user_notifications SET link_url = ? WHERE id = ?');
      for (const n of notifRows) {
        let nextUrl = String(n.link_url || '');
        if (nextUrl === '/circles') {
          nextUrl = '/forum';
        } else {
          nextUrl = nextUrl.replace(/^\/c\/[^/]+\/t\//, '/t/').replace(/^\/c\//, '/f/');
        }
        if (nextUrl !== n.link_url) {
          updNotif.run(nextUrl, n.id);
        }
      }

      // 4. Sync persisted built-in shopItems / medals legacy circle wording in site_settings('economy')
      const ecoRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'economy'").get();
      if (ecoRow?.value_json) {
        try {
          const ecoObj = JSON.parse(ecoRow.value_json);
          let ecoDirty = false;
          const legacyCircleRe = /圈子|立圈|三圈|\bcircle\b|\bcircles\b/i;
          if (Array.isArray(ecoObj?.shopItems)) {
            const defShopMap = new Map(DEFAULT_ECONOMY_CONFIG.shopItems.map((it) => [it.key, it]));
            for (const it of ecoObj.shopItems) {
              const def = it && defShopMap.get(it.key);
              if (!def) continue;
              if (
                legacyCircleRe.test(String(it.nameZh || '')) ||
                legacyCircleRe.test(String(it.descZh || '')) ||
                legacyCircleRe.test(String(it.nameEn || '')) ||
                legacyCircleRe.test(String(it.descEn || ''))
              ) {
                it.nameZh = def.nameZh;
                it.nameEn = def.nameEn;
                it.descZh = def.descZh;
                it.descEn = def.descEn;
                ecoDirty = true;
              }
            }
          }
          if (Array.isArray(ecoObj?.medals)) {
            const defMedalMap = new Map(DEFAULT_ECONOMY_CONFIG.medals.map((m) => [m.key, m]));
            for (const m of ecoObj.medals) {
              const def = m && defMedalMap.get(m.key);
              if (!def) continue;
              if (
                legacyCircleRe.test(String(m.nameZh || '')) ||
                legacyCircleRe.test(String(m.descZh || '')) ||
                legacyCircleRe.test(String(m.nameEn || '')) ||
                legacyCircleRe.test(String(m.descEn || ''))
              ) {
                m.nameZh = def.nameZh;
                m.nameEn = def.nameEn;
                m.descZh = def.descZh;
                m.descEn = def.descEn;
                ecoDirty = true;
              }
            }
          }
          if (ecoDirty) {
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'economy'").run(
              JSON.stringify(ecoObj),
              now,
            );
          }
        } catch {
          // ignore malformed economy JSON
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(24, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 25: Ensure persisted economy shopItems/medals, AI assistant bio, and legacy
  // notification URLs/titles are fully upgraded to Forum wording even on DBs where M24 already ran.
  if (!applied.has(25)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      // 1. Canonicalize remaining historical notification links and system titles
      const notifRows = db
        .prepare(
          "SELECT id, type, title, link_url FROM user_notifications WHERE link_url LIKE '/c/%' OR link_url = '/circles' OR title LIKE '%圈子%'",
        )
        .all();
      const updNotif = db.prepare('UPDATE user_notifications SET title = ?, link_url = ? WHERE id = ?');
      for (const n of notifRows) {
        let nextUrl = String(n.link_url || '');
        if (nextUrl === '/circles') {
          nextUrl = '/forum';
        } else {
          nextUrl = nextUrl.replace(/^\/c\/[^/]+\/t\//, '/t/').replace(/^\/c\//, '/f/');
        }
        let nextTitle = String(n.title || '');
        if (n.type !== 'ai_reply' && n.type !== 'reply' && n.type !== 'mention') {
          nextTitle = nextTitle
            .replaceAll('你已加入圈子「', '你已加入板块「')
            .replaceAll('你已被移出圈子「', '你已被移出板块「')
            .replaceAll('你在圈子「', '你在板块「')
            .replaceAll('圈子「', '板块「');
        }
        if (nextUrl !== n.link_url || nextTitle !== n.title) {
          updNotif.run(nextTitle, nextUrl, n.id);
        }
      }

      // 2. Sync persisted built-in shopItems / medals legacy circle wording in site_settings('economy')
      const ecoRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'economy'").get();
      if (ecoRow?.value_json) {
        try {
          const ecoObj = JSON.parse(ecoRow.value_json);
          let ecoDirty = false;
          const legacyCircleRe = /圈子|立圈|三圈|\bcircle\b|\bcircles\b/i;
          if (Array.isArray(ecoObj?.shopItems)) {
            const defShopMap = new Map(DEFAULT_ECONOMY_CONFIG.shopItems.map((it) => [it.key, it]));
            for (const it of ecoObj.shopItems) {
              const def = it && defShopMap.get(it.key);
              if (!def) continue;
              if (
                legacyCircleRe.test(String(it.nameZh || '')) ||
                legacyCircleRe.test(String(it.descZh || '')) ||
                legacyCircleRe.test(String(it.nameEn || '')) ||
                legacyCircleRe.test(String(it.descEn || ''))
              ) {
                it.nameZh = def.nameZh;
                it.nameEn = def.nameEn;
                it.descZh = def.descZh;
                it.descEn = def.descEn;
                ecoDirty = true;
              }
            }
          }
          if (Array.isArray(ecoObj?.medals)) {
            const defMedalMap = new Map(DEFAULT_ECONOMY_CONFIG.medals.map((m) => [m.key, m]));
            for (const m of ecoObj.medals) {
              const def = m && defMedalMap.get(m.key);
              if (!def) continue;
              if (
                legacyCircleRe.test(String(m.nameZh || '')) ||
                legacyCircleRe.test(String(m.descZh || '')) ||
                legacyCircleRe.test(String(m.nameEn || '')) ||
                legacyCircleRe.test(String(m.descEn || ''))
              ) {
                m.nameZh = def.nameZh;
                m.nameEn = def.nameEn;
                m.descZh = def.descZh;
                m.descEn = def.descEn;
                ecoDirty = true;
              }
            }
          }
          if (ecoDirty) {
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'economy'").run(
              JSON.stringify(ecoObj),
              now,
            );
          }
        } catch {
          // ignore malformed economy JSON
        }
      }

      // 3. Upgrade legacy AI assistant bio phrasing in site_settings('ai') & users(is_ai=1)
      const aiRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'ai'").get();
      if (aiRow?.value_json) {
        try {
          const aiObj = JSON.parse(aiRow.value_json);
          if (typeof aiObj?.bio === 'string' && aiObj.bio.includes('在圈子、文章评论或留言墙')) {
            aiObj.bio = aiObj.bio.replaceAll('在圈子、文章评论或留言墙', '在论坛板块、文章评论或留言墙');
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'ai'").run(
              JSON.stringify(aiObj),
              now,
            );
          }
        } catch {
          // ignore malformed ai JSON
        }
      }
      const aiUser = db.prepare('SELECT id, bio FROM users WHERE is_ai = 1').get();
      if (aiUser && typeof aiUser.bio === 'string' && aiUser.bio.includes('在圈子、文章评论或留言墙')) {
        db.prepare('UPDATE users SET bio = ?, updated_at = ? WHERE id = ?').run(
          aiUser.bio.replaceAll('在圈子、文章评论或留言墙', '在论坛板块、文章评论或留言墙'),
          now,
          aiUser.id,
        );
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(25, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 26: Retire self-service board creation quota in open Forum Mode (admin-managed boards):
  // lock circles.creationPolicy to 'staff_only', disable circle_quota shop item, and upgrade
  // M-08/M-88 medals from circles_created to forum-unlockable boards_posted criteria.
  if (!applied.has(26)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      const circlesRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'circles'").get();
      if (circlesRow?.value_json) {
        try {
          const circlesObj = JSON.parse(circlesRow.value_json);
          if (circlesObj && circlesObj.creationPolicy !== 'staff_only') {
            circlesObj.creationPolicy = 'staff_only';
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'circles'").run(
              JSON.stringify(circlesObj),
              now,
            );
          }
        } catch {
          // ignore malformed circles JSON
        }
      }

      const ecoRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'economy'").get();
      if (ecoRow?.value_json) {
        try {
          const ecoObj = JSON.parse(ecoRow.value_json);
          let ecoDirty = false;
          if (Array.isArray(ecoObj?.shopItems)) {
            for (const it of ecoObj.shopItems) {
              if (it && it.key === 'circle_quota' && it.enabled !== false) {
                it.enabled = false;
                ecoDirty = true;
              }
            }
          }
          if (Array.isArray(ecoObj?.medals)) {
            const defMedalMap = new Map(DEFAULT_ECONOMY_CONFIG.medals.map((m) => [m.key, m]));
            for (const m of ecoObj.medals) {
              if (!m || (m.key !== 'm_circle_founder' && m.key !== 'm_circle_create_3')) continue;
              const def = defMedalMap.get(m.key);
              if (!def) continue;
              if (m.autoRule === 'circles_created') {
                m.nameZh = def.nameZh;
                m.nameEn = def.nameEn;
                m.descZh = def.descZh;
                m.descEn = def.descEn;
                m.autoRule = def.autoRule;
                m.autoThreshold = def.autoThreshold;
                ecoDirty = true;
              }
            }
          }
          if (ecoDirty) {
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'economy'").run(
              JSON.stringify(ecoObj),
              now,
            );
          }
        } catch {
          // ignore malformed economy JSON
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(26, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 27: Upgrade persisted M-08 / M-88 medals using exact autoRule/autoThreshold fields
  // (idempotent follow-up for DBs where M26 ran earlier).
  if (!applied.has(27)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      const ecoRow = db.prepare("SELECT value_json FROM site_settings WHERE key = 'economy'").get();
      if (ecoRow?.value_json) {
        try {
          const ecoObj = JSON.parse(ecoRow.value_json);
          let ecoDirty = false;
          if (Array.isArray(ecoObj?.medals)) {
            const defMedalMap = new Map(DEFAULT_ECONOMY_CONFIG.medals.map((m) => [m.key, m]));
            for (const m of ecoObj.medals) {
              if (!m || (m.key !== 'm_circle_founder' && m.key !== 'm_circle_create_3')) continue;
              const def = defMedalMap.get(m.key);
              if (!def) continue;
              if (m.autoRule === 'circles_created') {
                m.nameZh = def.nameZh;
                m.nameEn = def.nameEn;
                m.descZh = def.descZh;
                m.descEn = def.descEn;
                m.autoRule = def.autoRule;
                m.autoThreshold = def.autoThreshold;
                ecoDirty = true;
              }
            }
          }
          if (ecoDirty) {
            db.prepare("UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = 'economy'").run(
              JSON.stringify(ecoObj),
              now,
            );
          }
        } catch {
          // ignore malformed economy JSON
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(27, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 28: AI Long-Thread TL;DR Summary Cache
  if (!applied.has(28)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS ai_thread_summaries (
          thread_id TEXT PRIMARY KEY REFERENCES circle_threads(id) ON DELETE CASCADE,
          summary_md TEXT NOT NULL DEFAULT '',
          summary_html TEXT NOT NULL DEFAULT '',
          model TEXT NOT NULL DEFAULT '',
          reply_count_snapshot INTEGER NOT NULL DEFAULT 0,
          generated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(28, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 29: Cross-Device Cloud Sync (Bookmarks + Reading Progress, Highlights, Cloud Drafts)
  if (!applied.has(29)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS user_post_bookmarks (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          post_slug TEXT NOT NULL,
          post_title TEXT NOT NULL DEFAULT '',
          category_name TEXT NOT NULL DEFAULT '',
          reading_minutes INTEGER NOT NULL DEFAULT 1,
          progress_ratio REAL NOT NULL DEFAULT 0,
          scroll_y INTEGER NOT NULL DEFAULT 0,
          saved_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, post_slug)
        );
        CREATE INDEX IF NOT EXISTS user_post_bookmarks_user_saved_idx
          ON user_post_bookmarks(user_id, saved_at DESC);

        CREATE TABLE IF NOT EXISTS user_highlights (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          post_slug TEXT NOT NULL,
          post_title TEXT NOT NULL DEFAULT '',
          quote_text TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS user_highlights_user_created_idx
          ON user_highlights(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS user_highlights_user_slug_idx
          ON user_highlights(user_id, post_slug);

        CREATE TABLE IF NOT EXISTS user_drafts (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          draft_key TEXT NOT NULL,
          scope TEXT NOT NULL DEFAULT 'thread',
          title TEXT NOT NULL DEFAULT '',
          payload_json TEXT NOT NULL DEFAULT '{}',
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, draft_key)
        );
        CREATE INDEX IF NOT EXISTS user_drafts_user_updated_idx
          ON user_drafts(user_id, updated_at DESC);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(29, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 30: Passkeys / WebAuthn Passwordless Authentication
  if (!applied.has(30)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS user_passkeys (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          credential_id TEXT NOT NULL UNIQUE,
          public_key_spki TEXT NOT NULL,
          algorithm INTEGER NOT NULL DEFAULT -7,
          counter INTEGER NOT NULL DEFAULT 0,
          transports_json TEXT NOT NULL DEFAULT '[]',
          label TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          last_used_at TEXT
        );
        CREATE INDEX IF NOT EXISTS user_passkeys_user_idx
          ON user_passkeys(user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS auth_webauthn_challenges (
          id TEXT PRIMARY KEY,
          challenge TEXT NOT NULL UNIQUE,
          kind TEXT NOT NULL CHECK(kind IN ('register', 'login')),
          user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
          rp_id TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS auth_webauthn_challenges_exp_idx
          ON auth_webauthn_challenges(expires_at);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(30, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 31: Decouple user_notifications.type from hardcoded SQLite CHECK enum
  // (validated by server/circles-notify.mjs ALL_NOTIFICATION_TYPES single source of truth)
  // so comprehensive forum/blog/account/economy/security notifications work seamlessly.
  if (!applied.has(31)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE user_notifications_v31 (
          id TEXT PRIMARY KEY,
          recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          type TEXT NOT NULL CHECK(length(type) BETWEEN 1 AND 64),
          circle_id TEXT REFERENCES circles(id) ON DELETE CASCADE,
          thread_id TEXT REFERENCES circle_threads(id) ON DELETE CASCADE,
          reply_id TEXT REFERENCES circle_replies(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          excerpt TEXT NOT NULL DEFAULT '',
          link_url TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
          created_at TEXT NOT NULL,
          read_at TEXT
        );

        INSERT INTO user_notifications_v31 (
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        )
        SELECT
          id, recipient_id, actor_id, type, circle_id, thread_id, reply_id,
          title, excerpt, link_url, is_read, created_at, read_at
        FROM user_notifications;

        DROP TABLE user_notifications;
        ALTER TABLE user_notifications_v31 RENAME TO user_notifications;

        CREATE INDEX IF NOT EXISTS user_notifications_inbox_idx
          ON user_notifications(recipient_id, is_read, created_at DESC);
        CREATE INDEX IF NOT EXISTS user_notifications_type_idx
          ON user_notifications(recipient_id, type, created_at DESC);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(31, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 32: Creator Follows & Weekly Shanshi Quests
  if (!applied.has(32)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS user_follows (
          follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          following_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          PRIMARY KEY (follower_id, following_id),
          CHECK (follower_id != following_id)
        );
        CREATE INDEX IF NOT EXISTS user_follows_following_idx
          ON user_follows(following_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS user_follows_follower_idx
          ON user_follows(follower_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS economy_weekly_quest_claims (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          week_key TEXT NOT NULL,
          quest_key TEXT NOT NULL,
          reward INTEGER NOT NULL DEFAULT 0,
          claimed_at TEXT NOT NULL,
          PRIMARY KEY (user_id, week_key, quest_key)
        );
        CREATE INDEX IF NOT EXISTS economy_weekly_quest_claims_week_idx
          ON economy_weekly_quest_claims(week_key, claimed_at DESC);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(32, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 33: Granular per-subcategory user notification opt-out preferences
  if (!applied.has(33)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasColumn(db, 'user_notification_prefs', 'disabled_types_json')) {
        db.exec("ALTER TABLE user_notification_prefs ADD COLUMN disabled_types_json TEXT NOT NULL DEFAULT '[]'");
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(33, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  if (!applied.has(35)) {
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS user_oauth_accounts (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          provider TEXT NOT NULL CHECK(provider IN ('github', 'google')),
          provider_user_id TEXT NOT NULL,
          provider_username TEXT NOT NULL DEFAULT '',
          provider_email TEXT NOT NULL DEFAULT '',
          provider_avatar_url TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          last_used_at TEXT,
          UNIQUE(provider, provider_user_id),
          UNIQUE(user_id, provider)
        );
        CREATE INDEX IF NOT EXISTS user_oauth_accounts_user_idx
          ON user_oauth_accounts(user_id);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(35, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  if (!applied.has(36)) {
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS economy_onboarding_claims (
          user_id TEXT NOT NULL,
          quest_key TEXT NOT NULL,
          reward INTEGER NOT NULL DEFAULT 0,
          claimed_at TEXT NOT NULL,
          PRIMARY KEY (user_id, quest_key)
        );
        CREATE INDEX IF NOT EXISTS idx_onboarding_claims_user
          ON economy_onboarding_claims(user_id);
      `);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(36, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 37: Utility item active buff states (Check-in Crit, Streak Freeze Shield,
  // 24h Interaction Double Boost, Weekly Quest 1.5x Boost, Mines Safety Shield)
  if (!applied.has(37)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasColumn(db, 'users', 'checkin_crit_charges')) {
        db.exec('ALTER TABLE users ADD COLUMN checkin_crit_charges INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'users', 'streak_freeze_charges')) {
        db.exec('ALTER TABLE users ADD COLUMN streak_freeze_charges INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'users', 'interact_boost_until')) {
        db.exec("ALTER TABLE users ADD COLUMN interact_boost_until TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'weekly_quest_boost_week')) {
        db.exec("ALTER TABLE users ADD COLUMN weekly_quest_boost_week TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'mines_shield_charges')) {
        db.exec('ALTER TABLE users ADD COLUMN mines_shield_charges INTEGER NOT NULL DEFAULT 0');
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(37, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 38: Identity Style Cosmetics (nickname color/gradient/animated styles,
  // digital identity card & hover card themes, and custom Swiss seal ink/material finishes)
  if (!applied.has(38)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasColumn(db, 'users', 'name_style')) {
        db.exec("ALTER TABLE users ADD COLUMN name_style TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'card_theme')) {
        db.exec("ALTER TABLE users ADD COLUMN card_theme TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'seal_style')) {
        db.exec("ALTER TABLE users ADD COLUMN seal_style TEXT NOT NULL DEFAULT ''");
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(38, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // Migration 39: Market 2.0 Grand Expansion — Floor Ink Spine cosmetics (floor_style),
  // expandable 3D medal showcase slots (medal_slots, default 3 up to 5),
  // @AI daily quota bonus & cooldown reset columns, and multi-color thread highlight_style.
  if (!applied.has(39)) {
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!hasColumn(db, 'users', 'floor_style')) {
        db.exec("ALTER TABLE users ADD COLUMN floor_style TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'medal_slots')) {
        db.exec('ALTER TABLE users ADD COLUMN medal_slots INTEGER NOT NULL DEFAULT 3');
      }
      if (!hasColumn(db, 'users', 'ai_quota_bonus_date')) {
        db.exec("ALTER TABLE users ADD COLUMN ai_quota_bonus_date TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'users', 'ai_quota_bonus_amount')) {
        db.exec('ALTER TABLE users ADD COLUMN ai_quota_bonus_amount INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn(db, 'users', 'ai_cooldown_cleared_at')) {
        db.exec("ALTER TABLE users ADD COLUMN ai_cooldown_cleared_at TEXT NOT NULL DEFAULT ''");
      }
      if (!hasColumn(db, 'circle_threads', 'highlight_style')) {
        db.exec("ALTER TABLE circle_threads ADD COLUMN highlight_style TEXT NOT NULL DEFAULT 'vermilion'");
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(39, now);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}

export function ensureAiAssistantUser(db, aiSettings = DEFAULT_AI_SETTINGS, nowIso = new Date().toISOString()) {
  const displayName = String(aiSettings?.displayName || DEFAULT_AI_SETTINGS.displayName).trim() || DEFAULT_AI_SETTINGS.displayName;
  const bio = typeof aiSettings?.bio === 'string' ? aiSettings.bio : DEFAULT_AI_SETTINGS.bio;
  const existing = db.prepare('SELECT id, username, is_ai FROM users WHERE id = ?').get(AI_USER_ID);
  if (existing) {
    db.prepare(
      `UPDATE users
       SET display_name = ?, bio = ?, is_ai = 1, status = 'active', password_hash = '!ai-bot-disabled!', updated_at = ?
       WHERE id = ?`,
    ).run(displayName, bio, nowIso, AI_USER_ID);
    return;
  }
  const conflict = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(AI_HANDLE);
  if (conflict) {
    // Preserve any legacy account with handle 'ai' by renaming only if needed? Never overwrite; mark system id with fallback username if taken
    return;
  }
  db.prepare(
    `INSERT INTO users (
      id, uid, username, display_name, email, avatar_url, bio, password_hash,
      role, status, is_ai, created_at, updated_at
    ) VALUES (?, NULL, ?, ?, '', '', ?, '!ai-bot-disabled!', 'member', 'active', 1, ?, ?)`,
  ).run(AI_USER_ID, AI_HANDLE, displayName, bio, nowIso, nowIso);
}

export const DEFAULT_DOMAIN_SEED = [
  {
    id: 'shanse-dev',
    domain: 'SHANSE.DEV',
    stem: 'SHANSE',
    tld: '.DEV',
    href: 'https://example.com',
    sigil: 'torus-link',
    tierStatus: 'vault',
    tagZh: '品牌主标',
    tagEn: 'Flagship',
    noteZh: '山色开源数字空间示例藏品，双环交织象征内容与社区的恒久共振。',
    noteEn: 'Flagship specimen for Shanse — interlocking rings symbolizing enduring writing and community.',
    registryInfo: 'Demo Specimen · 01 · Replace in Admin',
    allowInquiry: 0,
    sortOrder: 1,
  },
  {
    id: '01-example',
    domain: '01.EXAMPLE',
    stem: '01',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'singularity',
    tierStatus: 'vault',
    tagZh: '数字原点',
    tagEn: 'Origin',
    noteZh: '极简双位数字标识示例，落笔即止，清晰利落。',
    noteEn: 'Minimal two-digit origin specimen compressed to essential geometry.',
    registryInfo: 'Demo Specimen · 02 · Replace in Admin',
    allowInquiry: 0,
    sortOrder: 2,
  },
  {
    id: 'grid-example',
    domain: 'GRID.EXAMPLE',
    stem: 'GRID',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'lattice',
    tierStatus: 'inquire',
    tagZh: '秩序网格',
    tagEn: 'Swiss Grid',
    noteZh: '以建筑网格与正交结构为灵感的多维立方体展品示例。',
    noteEn: 'Architectural lattice inspired by Swiss grid proportions and orthogonal order.',
    registryInfo: 'Demo Specimen · 03 · Replace in Admin',
    allowInquiry: 1,
    sortOrder: 3,
  },
  {
    id: 'mono-example',
    domain: 'MONO.EXAMPLE',
    stem: 'MONO',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'icosahedron',
    tierStatus: 'inquire',
    tagZh: '单色雕塑',
    tagEn: 'Monolith',
    noteZh: '二十面体几何核与等宽排版秩序交汇的示例藏品。',
    noteEn: 'Geodesic icosahedron meeting typographic restraint and monospace clarity.',
    registryInfo: 'Demo Specimen · 04 · Replace in Admin',
    allowInquiry: 1,
    sortOrder: 4,
  },
  {
    id: 'light-example',
    domain: 'LIGHT.EXAMPLE',
    stem: 'LIGHT',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'star-prism',
    tierStatus: 'vault',
    tagZh: '微光棱镜',
    tagEn: 'Luminous',
    noteZh: '如暗夜中浮现的一束星棱微光，轻盈而富有叙事感。',
    noteEn: 'A quiet prism of light suspended in negative space.',
    registryInfo: 'Demo Specimen · 05 · Replace in Admin',
    allowInquiry: 0,
    sortOrder: 5,
  },
  {
    id: 'voice-example',
    domain: 'VOICE.EXAMPLE',
    stem: 'VOICE',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'helix',
    tierStatus: 'active',
    tagZh: '双螺旋韵',
    tagEn: 'Cadence',
    noteZh: '双螺旋结构化形思想的往复对话与长久共鸣。',
    noteEn: 'Twin helix embodying continuous dialogue and clear cadence.',
    registryInfo: 'Demo Specimen · 06 · Replace in Admin',
    allowInquiry: 0,
    sortOrder: 6,
  },
  {
    id: 'axis-example',
    domain: 'AXIS.EXAMPLE',
    stem: 'AXIS',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'gyro-rings',
    tierStatus: 'active',
    tagZh: '三环经纬',
    tagEn: 'Meridian',
    noteZh: '三轴陀螺经纬环，比例克制，兼具平衡感与空间张力。',
    noteEn: 'Tri-ring gyroscopic balance anchored on clean spatial symmetry.',
    registryInfo: 'Demo Specimen · 07 · Replace in Admin',
    allowInquiry: 0,
    sortOrder: 7,
  },
  {
    id: 'cloud-example',
    domain: 'CLOUD.EXAMPLE',
    stem: 'CLOUD',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'torus-knot',
    tierStatus: 'inquire',
    tagZh: '云端纽结',
    tagEn: 'Cloud Craft',
    noteZh: '连续闭合的环面纽结，致敬自托管与开源云端工艺。',
    noteEn: 'Continuous torus knot celebrating resilient self-hosted craft.',
    registryInfo: 'Demo Specimen · 08 · Replace in Admin',
    allowInquiry: 1,
    sortOrder: 8,
  },
  {
    id: 'prism-example',
    domain: 'PRISM.EXAMPLE',
    stem: 'PRISM',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'crystal',
    tierStatus: 'inquire',
    tagZh: '晶体折射',
    tagEn: 'Faceted',
    noteZh: '六棱建筑晶体示例，站长可在后台藏品管理中自由增删替换。',
    noteEn: 'Faceted architectural crystal — freely editable or replaceable in the Admin console.',
    registryInfo: 'Demo Specimen · 09 · Replace in Admin',
    allowInquiry: 1,
    sortOrder: 9,
  },
];

function seedBootstrapData(db, config) {
  const now = new Date().toISOString();
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users WHERE COALESCE(is_ai, 0) = 0').get().count;
  let adminId = null;

  if (userCount === 0) {
    adminId = randomUUID();
    const username = (config.adminUsername || 'admin').trim().toLowerCase() || 'admin';
    db.prepare(
      `INSERT INTO users (
        id, uid, username, display_name, email, avatar_url, bio,
        password_hash, role, status, created_at, updated_at
      ) VALUES (?, 1, ?, ?, '', '', '', ?, 'admin', 'active', ?, ?)`,
    ).run(adminId, username, 'Admin', config.passwordHash, now, now);

    // Backfill legacy sessions created prior to migration so they belong to bootstrap admin
    db.prepare("UPDATE sessions SET user_id = ?, id = COALESCE(NULLIF(id, ''), token_hash), created_at = COALESCE(NULLIF(created_at, ''), ?) WHERE user_id IS NULL").run(
      adminId,
      now,
    );
  } else {
    const firstAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1").get();
    adminId = firstAdmin?.id ?? null;
  }

  // Ensure default site_settings entries exist without clobbering customized keys
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO site_settings (key, value_json, is_secret, updated_at) VALUES (?, ?, ?, ?)',
  );
  for (const [key, val] of Object.entries(DEFAULT_SITE_SETTINGS)) {
    insertSetting.run(key, JSON.stringify(val), 0, now);
  }

  // Gentle idempotent brand migration (Shanse -> 山色): ONLY upgrade exact legacy defaults, never overwrite custom admin edits
  const readSettingRow = db.prepare('SELECT value_json FROM site_settings WHERE key = ?');
  const writeSettingRow = db.prepare('UPDATE site_settings SET value_json = ?, updated_at = ? WHERE key = ?');
  const migrateExactStringSetting = (key, legacyValues, nextValue) => {
    const row = readSettingRow.get(key);
    if (!row) return;
    try {
      const parsed = JSON.parse(row.value_json);
      if (typeof parsed === 'string' && legacyValues.includes(parsed.trim())) {
        writeSettingRow.run(JSON.stringify(nextValue), now, key);
      }
    } catch {
      /* ignore malformed json */
    }
  };
  migrateExactStringSetting('siteTitle', ['legacy.example', 'LEGACY.EXAMPLE'], DEFAULT_SITE_SETTINGS.siteTitle);
  migrateExactStringSetting(
    'siteSubtitle',
    ['Notes, architecture, domains & traces across the wire.'],
    DEFAULT_SITE_SETTINGS.siteSubtitle,
  );
  migrateExactStringSetting(
    'siteDescription',
    ['Shanse — personal engineering blog, domain archive, global visitor observatory and guestbook.'],
    DEFAULT_SITE_SETTINGS.siteDescription,
  );

  const flRow = readSettingRow.get('friendLinks');
  if (flRow) {
    try {
      const flObj = JSON.parse(flRow.value_json);
      if (flObj && typeof flObj === 'object' && flObj.mySiteInfo && typeof flObj.mySiteInfo === 'object') {
        let changed = false;
        if (flObj.mySiteInfo.name === 'legacy.example' || flObj.mySiteInfo.name === 'LEGACY.EXAMPLE') {
          flObj.mySiteInfo.name = DEFAULT_SITE_SETTINGS.friendLinks.mySiteInfo.name;
          changed = true;
        }
        if (flObj.mySiteInfo.description === '工程架构、设计系统、稀有域名与全球访客足迹。') {
          flObj.mySiteInfo.description = DEFAULT_SITE_SETTINGS.friendLinks.mySiteInfo.description;
          changed = true;
        }
        if (changed) writeSettingRow.run(JSON.stringify(flObj), now, 'friendLinks');
      }
    } catch {
      /* ignore */
    }
  }

  const smtpRow = readSettingRow.get('smtp');
  if (smtpRow) {
    try {
      const smtpObj = JSON.parse(smtpRow.value_json);
      if (smtpObj && typeof smtpObj === 'object' && (smtpObj.fromName === 'legacy.example' || smtpObj.fromName === 'LEGACY.EXAMPLE')) {
        smtpObj.fromName = DEFAULT_SITE_SETTINGS.smtp.fromName;
        writeSettingRow.run(JSON.stringify(smtpObj), now, 'smtp');
      }
    } catch {
      /* ignore */
    }
  }

  // Seed default standalone pages (about published by default) only when pages table is completely empty
  const pageCount = db.prepare('SELECT COUNT(*) AS count FROM pages').get().count;
  if (pageCount === 0 && adminId) {
    const insertPage = db.prepare(
      `INSERT OR IGNORE INTO pages (
        id, slug, title, content_md, status, show_in_nav, nav_order, allow_comments,
        author_id, seo_description, published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    );
    insertPage.run(
      randomUUID(),
      'about',
      '关于',
      DEFAULT_ABOUT_PAGE_MD,
      'published',
      1,
      10,
      adminId,
      DEFAULT_ABOUT_SEO_DESCRIPTION,
      now,
      now,
      now,
    );
  }

  // Seed initial 9 rare domain specimens into domains table when empty
  const domainCount = db.prepare('SELECT COUNT(*) AS count FROM domains').get().count;
  if (domainCount === 0) {
    const insertDomain = db.prepare(
      `INSERT OR IGNORE INTO domains (
        id, domain, stem, tld, href, sigil, tier_status, tag_zh, tag_en,
        note_zh, note_en, i18n_json, registry_info, allow_inquiry, price_hint,
        sort_order, enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, '', ?, 1, ?, ?)`,
    );
    for (const d of DEFAULT_DOMAIN_SEED) {
      insertDomain.run(
        d.id,
        d.domain,
        d.stem,
        d.tld,
        d.href,
        d.sigil,
        d.tierStatus,
        d.tagZh,
        d.tagEn,
        d.noteZh,
        d.noteEn,
        d.registryInfo,
        d.allowInquiry,
        d.sortOrder,
        now,
        now,
      );
    }
  }
}

/**
 * Generates an atomic, WAL-consistent standalone SQLite snapshot using VACUUM INTO.
 * Caller is responsible for deleting the returned temporary file path after streaming.
 */
export function createConsistentBackupFile(db) {
  const backupPath = join(tmpdir(), `wwwss-backup-${Date.now()}-${randomUUID().slice(0, 8)}.sqlite`);
  try {
    const escaped = backupPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
    chmodSync(backupPath, 0o600);
    return backupPath;
  } catch (error) {
    try {
      unlinkSync(backupPath);
    } catch {
      /* ignore */
    }
    throw error;
  }
}
