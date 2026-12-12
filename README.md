<div align="center">

<br />

<img src="./public/logo.svg" alt="山色 Shanse Logo" width="76" height="76" />

<h1>山色 · Shanse</h1>

<p><strong>「江流天地外，山色有无中」</strong></p>

<p>
  一套轻量、克制、全栈自托管的 <strong>独立博客 CMS</strong> · <strong>开放社区论坛</strong> · <strong>虚拟经济与游艺</strong> · <strong>3D 全球访客观测站</strong><br />
  基于 <strong>React 18 + TypeScript 5 + Vite 6</strong> 与 <strong>Node.js 22 原生 <code>node:http</code> + <code>node:sqlite</code></strong>，单文件 SQLite 驱动，零重型中间件依赖。
</p>

<p>
  <a href="https://www.ss" target="_blank"><img src="https://img.shields.io/badge/Live_Demo-www.ss-FF4D00?style=for-the-badge&logo=vercel&logoColor=white" alt="在线预览 www.ss" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-101010?style=for-the-badge" alt="MIT License" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.17-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 22.17+" /></a>
  <a href="https://nodejs.org/api/sqlite.html"><img src="https://img.shields.io/badge/SQLite-Native_WAL_%2B_FTS5-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite WAL" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=101010" alt="React 18" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Themes-3_Skins_%C3%97_Light%2FDark-FF4D00?style=flat-square" alt="6 Modes" />
  <img src="https://img.shields.io/badge/i18n-10_Languages-3B5BDB?style=flat-square" alt="10 Languages" />
  <img src="https://img.shields.io/badge/Icons-100%25_Handcrafted_SVG-2B6A56?style=flat-square" alt="Custom SVG Icons" />
</p>

<p>
  <a href="https://www.ss"><strong>在线预览（Live Demo）</strong></a> &nbsp;·&nbsp;
  <a href="#-三套视觉主题--浅深六态">外观主题</a> &nbsp;·&nbsp;
  <a href="#-核心模块实机预览">功能画廊</a> &nbsp;·&nbsp;
  <a href="#-系统架构与特性矩阵">技术架构</a> &nbsp;·&nbsp;
  <a href="#-5-分钟快速开始">快速开始</a> &nbsp;·&nbsp;
  <a href="./DEPLOY.md">生产部署</a>
</p>

<br />

<!-- 自动跟随 GitHub 浅深色模式切换首屏预览图 -->
<a href="https://www.ss" target="_blank">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/home-swiss-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/screenshots/home-swiss-light.png" />
    <img src="./docs/screenshots/home-swiss-light.png" alt="山色 Shanse 首页实机预览" width="100%" />
  </picture>
</a>

<sub>首屏自动适配 GitHub 浅色 / 深色模式 &nbsp;·&nbsp; 前往 <a href="https://www.ss"><strong>https://www.ss</strong></a> 实时体验全部交互与六态外观</sub>

</div>

<br />

---

## 🎨 三套视觉主题 × 浅深六态

全站采用正交双属性架构（`data-skin="swiss | minimal | paper"` × `data-theme="light | dark"`），由同一套原生 CSS 语义令牌驱动，前台、论坛、经济市集、管理控制台及导出海报全量适配，首屏零闪烁切换：

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-swiss-light.png" alt="瑞士工业 · 浅色" width="100%" />
      <br />
      <strong>瑞士工业 · Swiss Light</strong><br />
      <sub><code>0px</code> 硬朗直角 · 建筑细线网格 · 朱砂橙 <code>#FF4D00</code> 信号色</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-swiss-dark.png" alt="瑞士工业 · 深色" width="100%" />
      <br />
      <strong>瑞士工业 · Swiss Dark</strong><br />
      <sub>曜石碳黑底面 · 高反差等宽数据 · 精密控制室质感</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/theme-minimal-light.png" alt="极简现代 · 浅色" width="100%" />
      <br />
      <strong>极简现代 · Minimal</strong><br />
      <sub>清透柔灰画布 · 同心圆角浮卡 · 克制靛蓝主色</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/theme-paper-light.png" alt="暖纸书卷 · 浅色" width="100%" />
      <br />
      <strong>暖纸书卷 · Paper</strong><br />
      <sub>护眼暖宣纸底 · 松墨绿点缀 · 舒朗长文阅读节奏</sub>
    </td>
  </tr>
</table>

---

## 🖼️ 核心模块实机预览

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/article-reader.png" alt="长文出版与沉浸阅读" width="100%" />
      <p><strong>📝 独立写作与沉浸长文阅读（<code>/posts/:slug</code>）</strong></p>
      <p><sub>Tiptap 可视化 + GFM Markdown 双模编辑，内置四档阅读宽度、吸顶联动目录、双主题代码高亮、Mermaid 图表、Callout 提示块、图片灯箱、两层楼中楼评论与 <code>⌘K</code> 全局全文检索。</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/forum-lobby.png" alt="开放社区论坛" width="100%" />
      <p><strong>💬 开放社区论坛与 <code>@ai</code> 智能馆员（<code>/forum</code>）</strong></p>
      <p><sub>扁平化多板块社区，支持六类结构化话题（讨论 / 问答 / 投票 / 活动 ICS / 悬赏 / 资源）、楼层直达电梯、SPA 无刷新 AJAX 切换，以及对接 OpenAI / Anthropic / Gemini 的图文多模态 <code>@ai</code> 流式助手。</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/shanshi-market.png" alt="山石市集与风尚装扮" width="100%" />
      <p><strong>🪨 山石经济与风尚市集（<code>/shanshi</code>）</strong></p>
      <p><sub>完整闭环社区虚拟经济：每日签到、新手启程任务、30 级成长境界、勋章荣誉、200+ 款市集装扮（头像标框 / 铭牌 / 用户名特效 / 定制方印 / 功能道具）与事务级流水账本。</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/arcade-hall.png" alt="山石游艺街机大厅" width="100%" />
      <p><strong>🕹️ 山石游艺 · 6 款轻量街机（<code>/arcade</code>）</strong></p>
      <p><sub>全服务端可验证的 6 款内置趣味小游戏（采石盲盒、密码破译、山石探矿、幸运转盘、山色 21 点、高低推理），配备实时排行榜、音效开关与后台动态概率热生效控制。</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/observatory-3d.png" alt="3D 全球访客观测站" width="100%" />
      <p><strong>🌍 3D 全球访客观测站（<code>/observatory</code>）</strong></p>
      <p><sub>基于 COBE v2 + <code>d3-geo</code> + <code>world-atlas</code> 驱动的交互式 3D 点阵经纬地球与全球地区排行，离屏自动暂停、无 WebGL 优雅降级为 Canvas 2D，支持静态快照或后台直连自建 Umami API。</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/domains-3d.png" alt="3D 几何雕塑藏品展厅" width="100%" />
      <p><strong>💎 3D 数字藏品展厅（<code>/domains</code>）</strong></p>
      <p><sub>内置 9 种实时可拖拽 3D 几何雕塑模型（双环、奇点、超立方网格、二十面体、星棱、双螺旋等），适合展示稀有域名、独立项目或数字作品，支持后台自由增删与询价通道。</sub></p>
    </td>
  </tr>
</table>

### 🎛️ 出版级管理控制台（`/admin/`）

<p align="center">
  <img src="./docs/screenshots/admin-console.png" alt="山色管理控制台仪表盘" width="100%" />
</p>

> 独立入口打包并沿用同一套设计语言：涵盖实时趋势遥测仪表盘、Markdown/可视化分屏写作与修订历史回滚、媒体库、友链/评论/留言/论坛审核、敏感词库、多角色 RBAC、Passkeys/OAuth/2FA 安全、Markdown ZIP 导入导出、SQLite WAL 一键热备份与全量操作审计日志。

### 📱 全端自适应（手机 · 平板 · 桌面）

<p align="center">
  <img src="./docs/screenshots/mobile-responsive.png" alt="手机端三联实机展示" width="100%" />
</p>

> 深度适配手机端（`375–430px` + `safe-area-inset`）、平板端（`768–1024px`）与桌面宽屏，全页面 `0px` 水平溢出，移动端自动收口为底部高对比触控导航条。

---

## ⚡ 系统架构与特性矩阵

```mermaid
flowchart LR
    U["浏览器 (桌面 / 平板 / 手机)<br/>React 18 + TS + 3 Themes × 6 Modes"] -->|"HTTPS / SPA AJAX + SSE"| N["Nginx 反向代理<br/>静态缓存 · CSP · 真实 IP"]
    N -->|"/assets /fonts /og"| D["dist/ 静态产物<br/>构建期 SSR 预渲染 + 10 语错页"]
    N -->|"/api/* · /rss.xml · SSR 路由"| S["Node.js 22 原生 HTTP 服务<br/>node:http · 零重型后端框架"]
    S --> DB[("单文件 SQLite<br/>node:sqlite · WAL + FTS5")]
    S --> UP["本地媒体存储<br/>魔数校验 + EXIF 剥离"]
    S -.->|"可选按需配置"| EXT["SMTP · Webhook · OAuth<br/>Umami API · @ai LLM"]
```

| 维度 | 核心能力 |
| :--- | :--- |
| **独立写作与订阅** | Markdown / Tiptap 双模编辑器 · 专栏连载 · 脉冲短动态（`/notes`）· 邻里友链与 RSS 阅读室（`/links`）· `/rss.xml` · `/feed.json` · `/sitemap.xml` · `/llms.txt` · `/posts/:slug.md` · Markdown ZIP 迁入迁出 |
| **社区与 AI 交互** | 扁平开放论坛 · 6 类结构化话题 · 楼层电梯与时间轴 · 访客留言墙（`/guestbook`）· 内置 `@ai` 助手（OpenAI / Anthropic / Gemini，支持图文理解与 SSE 流式回复） |
| **账号与安全隐私** | Passkeys（WebAuthn）· GitHub / Google OAuth · 2FA TOTP · 多选注册准入（开放 / 审批 / 邀请码 / 会员邀请）· 自增数字 UID 与靓号保留 · 零追踪 PoW 人机验证 · AES-256-GCM 密文存储 · **开箱默认零外部追踪** |
| **视觉与国际化** | 3 套正交主题 × 浅深双色（6 态）· 100% 原创自绘 SVG 图标 · 本地字频切片 `HarmonyOS Sans SC` · **原生 10 语种**（简中/繁中/英/日/韩/俄/法/德/西/葡）含全套 10 语种法律条款中心（`/terms` `/privacy` `/rules`） |
| **极简运维部署** | Node.js 22.17+ 原生 `node:http` & `node:sqlite`，免装 MySQL/PostgreSQL/Redis · 在线 WAL 一致性热备 · 可选离线 GeoIP 访问策略 · 全量 101 项后端自动化单测 |

---

## 🚀 5 分钟快速开始

### 环境要求
- **Node.js `>= 22.17`**（使用内置 `node:sqlite` 模块）
- **npm `>= 10`**

### 本地一键启动

```bash
# 1. 克隆仓库并安装依赖
git clone https://github.com/yigehaozi/shanse.git
cd shanse
npm install

# 2. 初始化管理员凭据与本地环境配置
#    自动生成 600 权限的 .env.guestbook 与 .guestbook-admin.txt（已加入 .gitignore）
npm run guestbook:setup

# 3. 启动统一后端 API 服务（默认监听 127.0.0.1:8788）
npm run guestbook:server

# 4. 新开终端，启动前端开发服务器（自动代理 /api 等路径）
npm run dev
```

| 入口 | 本地访问地址 | 说明 |
| :--- | :--- | :--- |
| **前台站点** | `http://127.0.0.1:5173/` | 博客、开放论坛、山石市集、游艺、观测站与展厅 |
| **管理控制台** | `http://127.0.0.1:5173/admin/` | 默认账号 `admin`，随机初始密码见本机 `.guestbook-admin.txt` |

### 生产构建与校验

```bash
# 类型检查 + Vite 双入口打包 + 构建期 SSR 预渲染（含 10 语种静态错误页）
npm run build

# 全量后端自动化测试（101 项用例覆盖全站核心模块）
npm test

# 通用密钥、本地路径与禁止提交文件安全自检
npm run audit:secrets
```

---

## 📂 目录结构与进阶文档

<details>
<summary><strong>点击展开完整项目目录结构</strong></summary>

```text
shanse/
├── index.html                        # 主站入口与防闪烁主题/语言脚本
├── admin/index.html                  # 管理控制台独立入口（/admin/）
├── public/                           # 字体子集、OG 分享图、PWA 清单、示例贴纸与 SW
├── docs/screenshots/                 # 实机多主题与核心模块展示截图
├── src/
│   ├── tokens.css                    # 三套主题 × 浅深双色核心设计令牌
│   ├── styles/theme-skins.css        # 极简现代与暖纸书卷皮肤增强
│   ├── blog/                         # 博客首页、长文阅读、归档、友链、脉冲与数字名片
│   ├── circles/                      # 开放社区论坛、发帖编辑器与楼层时间轴
│   ├── economy/                      # 山石钱包、市集装扮、30 级境界与 6 款街机游艺
│   ├── auth/                         # 登录注册、Passkeys、OAuth、个人中心与通知中心
│   ├── legal/                        # 10 语种服务条款、隐私政策与社区规则中心
│   ├── guestbook/                    # 访客留言墙与表情面板
│   ├── admin/                        # 出版级管理控制台（RBAC / 编辑器 / 系统配置）
│   └── components/                   # 3D 地球、3D 雕塑、自绘 SVG 图标与瑞士控件库
├── server/                           # Node.js 22 原生 HTTP + SQLite 后端与 101 项单测
├── scripts/                          # SSR 预渲染、OG 图生成、统计刷新与安全审计脚本
├── deploy/                           # Nginx 反向代理参考配置（shanse-nginx.locations.conf）
└── .env.example                      # 环境变量配置模板
```

</details>

- 📘 **生产部署与 Nginx 指南**：[DEPLOY.md](./DEPLOY.md) · [deploy/shanse-nginx.locations.conf](./deploy/shanse-nginx.locations.conf)
- ⚙️ **环境变量模板与后端接口文档**：[.env.example](./.env.example) · [server/README.md](./server/README.md)
- 📐 **视觉设计系统与架构说明**：[DESIGN.md](./DESIGN.md)
- ⚖️ **第三方组件与示例贴纸版权声明**：[NOTICE.md](./NOTICE.md)

---

## 📄 开源协议

本项目源代码遵循 [MIT License](./LICENSE) 开源，欢迎 Star、Fork 与二次自托管部署。  
关于自托管字体及 `public/stickers/` 内演示表情包的第三方版权说明，请在使用前查阅 [NOTICE.md](./NOTICE.md)。

<div align="center">
  <br />
  <sub>如果山色（Shanse）对你有所启发，欢迎点亮右上角 <strong>Star</strong> 支持项目持续迭代。</sub>
</div>
