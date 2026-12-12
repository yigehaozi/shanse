# 山色（Shanse）设计规范与信息架构

## 视觉方向：三套正交主题 × 浅深双色（6 态外观）

全站采用正交双属性架构 `data-skin="swiss | minimal | paper"` × `data-theme="light | dark"`，定义于 [src/tokens.css](src/tokens.css) 与 [src/styles/theme-skins.css](src/styles/theme-skins.css)：

1. **瑞士工业实用协议（`swiss`）**：
   - `0px` 硬朗直角、`1px / 2px` 建筑细线分隔、高对比等宽数据标签与大面积呼吸留白；
   - 浅色（Paper）：`--bg: #FCFCFA` / `--ink: #101010`；深色（Carbon）：`--bg: #101010` / `--ink: #FCFCFA`；唯一信号色朱砂橙 `#FF4D00`。
2. **极简现代（`minimal`）**：
   - 柔灰浮卡画布、克制靛蓝主色（浅 `#3B5BDB` / 深 `#748FFC`）、现代同心圆角体系与轻盈弥散投影。
3. **暖纸书卷（`paper`）**：
   - 护眼暖宣纸（`#F6F1E7`）与深咖炭底（`#171411`）、松墨绿点缀（浅 `#2B6A56` / 深 `#58B392`）与舒适长文行距。

## 核心信息架构

1. **统一顶栏与移动端触控底栏**：48px 顶栏集成「叠峰双 S」几何徽标、模块导航、`⌘K` 全局检索、10 语种切换、6 态主题切换、动态分享弹窗与消息通知。
2. **独立写作前台（`/` · `/posts/:slug` · `/archive` · `/notes` · `/links`）**：支持专栏连载、脉冲短动态、邻里 RSS 阅读室、吸顶联动目录与楼中楼嵌套评论。
3. **开放社区论坛（`/forum` · `/c/:slug`）**：扁平板块结构、六类结构化话题、楼层直达电梯与社区 `@ai` 助手。
4. **虚拟经济与展厅（`/shanshi` · `/arcade` · `/guestbook` · `/domains` · `/observatory`）**：山石积分/市集/30 级境界、6 款轻量街机、访客留言墙、3D 几何雕塑域名展厅与 COBE 3D 全球观测站。
5. **合规中心（`/terms` · `/privacy` · `/rules`）**：全站 10 语种同步版本号的公开合规文档。
6. **出版级管理控制台（`/admin/`）**：独立入口打包，沿用同一套视觉令牌，集成 RBAC、可视化与 Markdown 分屏编辑、媒体库、审核、系统配置、热备份与安全审计。

## 坚守原则

- 全站图标 100% 为原创自绘内联 SVG（[src/components/SwissIcons.tsx](src/components/SwissIcons.tsx)），不依赖第三方图标库、Emoji 或 Unicode 伪图标。
- 所有动效与 3D 交互严格尊重 `prefers-reduced-motion: reduce`。
- 所有用户输入的 Markdown 均禁用原生 HTML（`html: false`）并执行协议白名单校验；媒体上传强制魔数校验仅允许光栅安全图片格式，杜绝 SVG/HTML XSS。
