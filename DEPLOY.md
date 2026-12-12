# 山色（Shanse）生产部署指南

## 架构概览

项目由三部分组成：

1. **静态前端产物（`dist/`）**：包含博客与社区前台 `index.html`、独立打包的管理控制台 `admin/index.html`（`/admin/`）、按需懒加载的富文本/代码高亮/3D 地球/3D 雕塑分包，以及预渲染的 10 语种错误页。
2. **统一站点后端服务（`server/`）**：Node.js 22.17+ 原生 `node:http` + `node:sqlite`（WAL + FTS5），仅监听本机 `127.0.0.1:8788`。承载博客、论坛、山石经济、认证/OAuth/Passkeys、`@ai` 助手、留言墙、RBAC 管理后台 API、本地媒体存储（`/uploads/`）、动态 SEO/OG/JSON-LD 注入、实时 `/rss.xml` / `/sitemap.xml` / `/llms.txt` 与异步通知调度。
3. **可选访问统计刷新任务（`scripts/refresh-stats.py`）**：定时从自建 Umami 拉取汇总和国家分布，原子替换 `dist/stats.json`（亦可在后台直接切换为 Umami API 模式免 cron 拉取）。

## 构建前端

```bash
npm ci
npm run build
```

`npm run build` 依次执行 `tsc`、`vite build` 与 `node scripts/prerender.mjs`。

## 后端初始化与环境变量

首次部署在服务器执行一次性初始化（生成 `600` 权限的 `.env.guestbook` 与 `.guestbook-admin.txt`），或参照 [`.env.example`](./.env.example) 手工配置：

```bash
npm run guestbook:setup
```

关键环境变量说明：

```env
NODE_ENV=production
GUESTBOOK_TRUST_LOOPBACK_PROXY=true
SITE_URL=https://example.com
GUESTBOOK_ALLOWED_ORIGINS=https://example.com
GUESTBOOK_PASSWORD_HASH='scrypt$...'
SITE_SECRET='<64-hex-secret-for-aes-256-gcm>'
ADMIN_USERNAME=admin
GUESTBOOK_PORT=8788
GUESTBOOK_DB_PATH=data/guestbook.sqlite
UPLOADS_DIR=data/uploads
DIST_DIR=dist
```

> 请务必为生产环境生成独立的 64 位十六进制 `SITE_SECRET`，用于加密存储在 SQLite 中的 SMTP 密码、Webhook 密钥、OAuth Client Secret、AI API Key 与 2FA TOTP 密钥。

## Nginx 反向代理配置

在你的站点的 `server { ... }` 块中引入项目提供的 [deploy/shanse-nginx.locations.conf](./deploy/shanse-nginx.locations.conf)，已涵盖：
- `/api/admin/media` 与 `/api/admin/import/markdown`（`10m` 上传上限）
- `/api/admin/`（`512k` 上限 + `no-store`）
- `/api/auth/`、`/api/circles/`、`/api/blog/` 与 `/api/guestbook/`
- `/uploads/`（不可变长缓存 + `nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`）
- `/rss.xml`、`/feed.json`、`/llms.txt`、`/sitemap.xml` 与前端路由的动态 Meta/SSR 注入
- `/admin/` 禁索引与防点击劫持安全响应头

## 上线前验证清单

```bash
# 1. 类型检查 + 生产构建 + 预渲染
npx tsc --noEmit
npm run build

# 2. 全量后端自动化测试
npm test

# 3. 敏感信息自检
npm run audit:secrets

# 4. 统计生成脚本测试
python3 scripts/check-stats-generator.py
```
