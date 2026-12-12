# 山色 · Shanse

> **「江流天地外，山色有无中」**  
> 一套轻量、克制、全栈自托管的独立写作出版 CMS、开放社区论坛、虚拟经济与 3D 全球访客观测站。  
> 基于 **React 18 + TypeScript 5 + Vite 6** 与 **Node.js 22 原生 `node:http` + `node:sqlite`** 构建，单文件 SQLite 落地，无重型后端框架与外部数据库依赖。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 22.17](https://img.shields.io/badge/Node.js-%3E%3D22.17-339933.svg)](https://nodejs.org/)
[![SQLite Native WAL](https://img.shields.io/badge/Database-SQLite%20WAL%20%2B%20FTS5-003B57.svg)](https://nodejs.org/api/sqlite.html)

---

## 核心特性

### 1. 独立写作与出版级 CMS（`/` · `/posts/:slug` · `/archive` · `/notes`）
- **可视化 + Markdown 双模写作**：集成 Tiptap 富文本与 GFM Markdown 渲染、双主题 `highlight.js` 代码高亮、Mermaid 图表、Callout 提示块、图片灯箱、修订历史一键回滚与定时发布调度。
- **沉浸式阅读体验**：顶栏零重渲染阅读进度条、四档阅读宽度、三档字号、吸顶联动目录（TOC）、两层楼中楼嵌套评论、专栏连载、脉冲短动态与 `⌘K` 全局全文检索（SQLite FTS5）。
- **开放订阅与 AI 友好**：原生输出 `/rss.xml`、`/forum/rss.xml`、`/feed.json`、`/sitemap.xml`、`/llms.txt` 与文章原始 Markdown（`/posts/:slug.md`），支持双确认邮件订阅与 Markdown ZIP 导入导出。

### 2. 开放社区论坛与 `@ai` 智能馆员（`/forum` · `/c/:slug`）
- **扁平化社区架构**：多板块分类、六类结构化话题（普通 / 问答 / 投票 / 活动 ICS / 悬赏 / 资源）、楼层直达电梯与时间轴、SPA 无刷新 AJAX 切换。
- **内置社区 `@ai` 助手（知山）**：支持对接 OpenAI / Anthropic / Gemini 兼容接口，支持图文多模态上下文、SSE 流式预览与分级频控（后台默认关闭，填入自有 Key 即开即用）。
- **准入与身份体系**：支持开放注册、管理员审批、邀请码与会员自助邀请多渠道组合；内置自增数字 UID 与靓号保留引擎、数字名片海报导出、Passkeys（WebAuthn）、GitHub/Google OAuth 与 2FA TOTP。

### 3. 三套视觉主题 × 浅深双色（6 态外观）与全站 10 语种
- **正交主题架构（`data-skin` × `data-theme`）**：内置 **瑞士工业（Swiss）**、**极简现代（Minimal）**、**暖纸书卷（Paper）** 三套独立主题，与浅色 / 深色 / 跟随系统自由组合为 6 套外观，首屏防闪烁。
- **100% 原创自绘矢量图标**：零第三方图标库依赖，桌面 / 平板 / 手机全端自适应与 `0px` 水平溢出。
- **原生 10 语种国际化**：完整覆盖 简体中文、繁體中文、English、日本語、한국어、Русский、Français、Deutsch、Español、Português（含全套 10 语种法律条款、隐私政策与社区规则中心 `/terms` `/privacy` `/rules`）。

### 4. 山石经济、游艺、3D 观测站与空间展厅
- **山石虚拟经济与游艺（`/shanshi` · `/arcade`）**：每日签到、新手启程任务、30 级成长境界、勋章与身份风尚装扮市集（头像框 / 铭牌 / 用户名特效 / 自定义方印）、6 款轻量街机与排行榜。
- **全球访客 3D 观测站（`/observatory`）**：基于 COBE v2 + `d3-geo` + `world-atlas` 的交互式 3D 经纬地球与地区分布排行，支持静态 `/stats.json` 或后台直连自建 Umami API。
- **3D 数字藏品展厅（`/domains`）、邻里友链 RSS 阅读室（`/links`）与访客留言墙（`/guestbook`）**：所有模块均可在管理后台自由启停与排序。

### 5. 安全、隐私与低运维自托管
- **默认零第三方追踪**：开箱默认关闭外部统计与区域拦截；内置零追踪工作量证明（PoW）人机验证、Markdown HTML 禁用与协议白名单、图片上传魔数校验与 EXIF 剥离。
- **完整控制室后台（`/admin/`）**：RBAC 多角色权限、加密凭据存储（AES-256-GCM）、SQLite 在线 WAL 热备份、敏感词库、审计日志与可选 GeoIP 访问策略管理。

---

## 技术栈

| 层级 | 选型 |
| :--- | :--- |
| 前端 | React 18 · TypeScript 5 · Vite 6 · 原生 CSS 分层令牌（`@layer`） |
| 编辑器与渲染 | Tiptap · `markdown-it` · `highlight.js` · Mermaid · `qrcode` |
| 3D 与可视化 | COBE v2 · `d3-geo` · `topojson-client` · `world-atlas` |
| 后端 | **Node.js 22.17+** 原生 `node:http` · 原生 `node:sqlite`（WAL + FTS5） |
| 邮件与归档 | `nodemailer` · `fflate` |

---

## 快速开始

### 环境要求
- **Node.js >= 22.17**（需要内置 `node:sqlite` 模块支持）
- npm >= 10

### 本地启动（5 步）

```bash
# 1. 克隆仓库并安装依赖
git clone https://github.com/yigehaozi/shanse.git
cd shanse
npm install

# 2. 初始化管理员凭据与本地环境配置
#    自动生成 600 权限的 .env.guestbook 与 .guestbook-admin.txt（均已 gitignore）
npm run guestbook:setup

# 3. 启动统一后端 API 服务（默认监听 127.0.0.1:8788）
npm run guestbook:server

# 4. 新开终端，启动前端开发服务器（http://127.0.0.1:5173，自动代理 /api 等路径）
npm run dev
```

- **前台地址**：`http://127.0.0.1:5173/`
- **管理控制台**：`http://127.0.0.1:5173/admin/`（默认用户名 `admin`，初始随机密码见本机生成的 `.guestbook-admin.txt`）

### 生产构建与预渲染

```bash
npm run build
npm run preview
```

`npm run build` 将依次执行 TypeScript 类型检查、Vite 前端双入口打包（主站 + `/admin/`）以及零依赖构建期 SSR 预渲染（同步生成 10 语种静态兜底错页 `403.html` / `404.html` / `50x.html`）。

---

## 测试与安全校验

```bash
# 全量后端单元测试（博客 / 论坛 / 认证 / OAuth / 山石经济 / AI 助手 / 法律合规 / GeoIP / 主题等）
npm test

# TypeScript 类型检查
npx tsc --noEmit

# 敏感信息与密钥防泄露审计
npm run audit:secrets

# Umami 公开统计生成脚本测试
python3 scripts/check-stats-generator.py
```

---

## 项目结构

```text
shanse/
├── index.html                        # 主站入口与首屏防闪烁脚本
├── admin/index.html                  # 管理控制台独立入口（/admin/）
├── public/                           # 字体子集、OG 分享图、PWA 清单、示例贴纸与 SW
├── src/
│   ├── tokens.css                    # 三套主题 × 浅深双色核心设计令牌
│   ├── styles/theme-skins.css        # 极简现代与暖纸书卷皮肤增强
│   ├── blog/                         # 博客首页、文章阅读、归档、友链、脉冲、个人名片
│   ├── circles/                      # 开放社区论坛、发帖编辑器、楼层时间轴
│   ├── economy/                      # 山石钱包、市集装扮、30 级境界与 6 款街机游艺
│   ├── auth/                         # 登录注册、Passkeys、OAuth、个人设置与通知中心
│   ├── legal/                        # 10 语种服务条款、隐私政策与社区规则中心
│   ├── guestbook/                    # 访客留言墙与表情面板
│   ├── admin/                        # 出版级管理控制台（RBAC / 编辑器 / 系统配置）
│   └── components/                   # 3D 地球、3D 域名雕塑、自绘矢量图标、通用瑞士控件
├── server/                           # Node.js 22 原生 HTTP + SQLite 全栈后端与测试集
├── scripts/                          # SSR 预渲染、OG 图生成、统计刷新与安全审计脚本
├── deploy/                           # Nginx 反向代理参考配置（shanse-nginx.locations.conf）
├── .env.example                      # 环境变量配置模板
├── DEPLOY.md                         # 生产部署与 Nginx 指南
├── DESIGN.md                         # 视觉规范与信息架构说明
└── NOTICE.md                         # 第三方组件与素材声明
```

---

## 部署说明

完整生产部署、环境变量说明、Nginx 反向代理片段（[deploy/shanse-nginx.locations.conf](./deploy/shanse-nginx.locations.conf)）及热备指引，请参阅：
- [DEPLOY.md](./DEPLOY.md)
- [server/README.md](./server/README.md)
- [.env.example](./.env.example)

---

## 许可与素材声明

- 本项目源代码基于 [MIT License](./LICENSE) 开源。
- 关于字体及 `public/stickers/` 内演示表情包的第三方著作权说明，请务必阅读 [NOTICE.md](./NOTICE.md)。
