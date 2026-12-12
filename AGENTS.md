# Workspace Agent Rules (`shanse`)

## Pre-Task Spec Review Gate（开发前必读规范与交付自检红线）
- **开发前强制先读规范**：每次承接任何界面开发、布局调整、组件新增、文案交互改动、导出功能或缺陷修复任务前，**必须先完整通读本文件 [AGENTS.md](AGENTS.md) 的全部规范条目**，逐项对照当前任务命中的红线（全端自适应、同行控件与徽章标签等高对齐、**紧凑单行与高密度排版（能一行绝不拆多行）**、**三套主题 × 浅深双色 6 套外观全量适配**、100% 自绘矢量图标、全站唯一吐司分层、全站 10 语种强制多语言与导出一致性、**法律条款/隐私政策/社区规则同步保鲜**、**全站无刷新 AJAX 与保壳防闪烁**、Git 提交规范），严禁凭记忆或惯性直接动手写代码。
- **改动方案内置规范检查点**：涉及 UI 或 CSS 新增/复用既有样式类时（尤其是将两个组件或标签并排放在同一行，如 `精选` + `4D`、`RoleBadge` + `UidBadge`、`A` + `B`、指标块 + 主按钮、搜索框 + 分段条 + 下拉框 + 按钮，或将角标/子卡嵌套进圆角容器内），**必须先查清每一个并排元素的实际渲染高度（含 `border` 与 `box-sizing`）、圆角档位与同心关系、边框风格、三主题六态语义色对比度与提示层级**，不得默认假设既有样式高度或圆角一致，也不得仅在 `swiss` 下验收。
- **交付前逐条核验闭环**：凡涉及界面、文案或导出修改，交付前必须在真实 Chrome 中运行 DOM 实测与人工看图复核，逐条确认：
  1. 桌面 / 平板 / 手机端整页水平溢出 `0px`；
  2. **所有**同行并排控件、指标块、筛选胶囊、角标、徽章与标签实测 `getBoundingClientRect().height` 偏差为 `0px`，且在 `minimal`/`paper` 下共享同一圆角档位；
  3. **紧凑单行零多余换行**：桌面端（`1280/1440px`）、平板端（`768/1024px`）与手机端（`375/390px`）中凡横向空间可容纳的输入框、筛选框、分段条、按钮组、短表单字段与指标汇总条均已紧凑同行排布，无「一行一个」的人为竖排浪费与孤儿尾行；
  4. **三套视觉主题（`swiss` / `minimal` / `paper`）× 浅深双色（`light` / `dark`）共 6 套外观全面适配**：主视图、管理后台、弹窗浮层、Canvas/SVG/3D/海报图层及全部微元素（头像、头像框、`LV.1–LV.30` 等级章、角色与状态牌、UID 徽章、勋章）均已原生消费圆角与语义色令牌，无硬编码色泄露、无反色低对比度、无粗边圆角斜切、**所有贴角徽章/嵌套子框严格满足同心圆角、无 `overflow: hidden` 误杀横向滚动**，**用户头像框与高阶等级章专属动效 100% 鲜活不静默**，且 `swiss` 原版直角基因零回归；
  5. 全站无外部图标库、无 Emoji、无 Unicode 伪图标字符；
  6. 瞬态校验与接口报错全部走 `SwissToast`（严禁出现行内红条），阻断首屏加载失败卡片带「重试」按钮；
  7. 新增或改动的所有前台文案、报错提示、页面标题与导出文件均已完整适配全站 10 语种（严禁 `isZh` 双语偷懒），且导出文件内容与网页当前视图逐项一致；
  8. 凡涉及认证注册、数据采集、Cookie/本地存储、统计与第三方基础设施、山石虚拟经济、游艺玩法或圈子治理的改动，均已同步核对并更新 `/terms`、`/privacy`、`/rules` 的 10 语种条款内容、版本号与修订日志，**且公开条款与前台风控组件均严格执行安全脱敏（严禁向普通用户暴露精确限流阈值、PoW/算力算法细节、内部库表名或加密实现）**；
  9. 凡涉及页面路由、板块/分类/筛选/排序/分页切换或表单上下文切换（如发帖页切换目标板块）的改动，均已采用无刷新 SPA AJAX + `AbortController` + 保旧数据（Keep-Previous-Data）+ SWR 缓存机制，实测连续切换零白屏闪烁、零壳层/编辑器卸载、用户输入不丢失。

## Responsive & Multi-Device Adaptive Rules（全端自适应开发规范）
- **全端尺寸强制适配**：所有前台页面、交互弹窗、数据可视化组件及管理后台视图在开发与改版时，必须同步考虑并适配常用屏幕尺寸与比例：
  - **手机端**：小屏 `375×667`、主流 `390×844` / `430×932`（兼容 iOS/Android 底部与顶部 `env(safe-area-inset-*)` 安全区）；
  - **平板端**：竖屏 `768×1024`、横屏 `1024×768`（兼顾侧边栏自动折叠或双栏降级，避免内容列过窄）；
  - **桌面端**：`1280×800`、`1440×900` 及宽屏。
- **布局与防溢出红线**：
  - 任意端整页水平溢出必须为 `0px`（`document.documentElement.scrollWidth <= window.innerWidth`）；
  - 多栏布局、统计网格与表单栅格在平板/手机断点必须平滑降级为单栏或合理列数，禁止给子容器设置超过窄屏宽度的硬性 `min-width` 或固定像素宽导致挤压截断；
  - 宽内容（代码块、表格、52 周热力图、横向分类导航条）仅允许容器内部受控横向滚动，且横向条必须加 `overflow-y: hidden; overscroll-behavior-x: contain` 杜绝上下微晃；
  - 弹窗（`<dialog>` / Modal / Drawer）与底部操作栏在手机和平板端必须自适配视口高度（`100dvh` 留白与内部滚动）、不遮挡输入焦点、按钮与操作项支持 `flex-wrap: wrap` 优雅折行，保证触控点击热区与可读性。
- **交付前多端验收**：每次涉及界面或布局调整，交付前须在真实 Chrome 中校验手机端、平板端与桌面端的排版、溢出指标与交互可用性，并人工核查关键端截图。

## Same-Row Control Height & Alignment Rules（同行控件等高对齐规范）
- **同行控件与标签严格等高，杜绝视觉割裂**：
  - 凡在同一水平行并排排布的任何视觉单元——不仅包括按钮、搜索框、文本输入框、下拉选择器（`SwissSelect`）、筛选胶囊/标签（Tab / Pill / Chip）、指标块、图标按钮与操作组，**也严格包括所有同行并排的状态标签、来源角标、位数徽章、身份牌与结果标牌（如 `精选` + `4D`、`RoleBadge` + `UidBadge`、`0A` + `1B`、等级章 + 方印 + 勋章）**——**必须统一上下高度（`height` / `min-height`），严禁出现同一行内哪怕 `1px–2px` 的一大一小、高低参差不齐的割裂感**；
  - 统一采用明确的控件与徽章高度档位（微紧凑徽章 `20px`、常规标签/角标 `22px`、头部徽章 `26px`、紧凑筛选胶囊 `32px`、常规工具栏与搜索行 `34px` / `36px` / `38px`、头部主操作与指标行 `44px` / `48px`），同一水平容器内的全部兄弟元素必须共用同一高度刻度；
  - 强制统一 `box-sizing: border-box` 与 `display: inline-flex; align-items: center`，把 `1px / 2px` 边框与内边距计入总高（实心底色标签同样必须加等宽 `1px solid` 边框，防止比描边标签矮 `2px`），禁止因原生 `<input>`、`<button>`、`<a>`、`<span>` 与自定义组件默认 `line-height` 或 `padding` 不一致产生上下错位；
  - **跨文件覆写共享基础控件类必须提权（严禁单类打平依赖 CSS 加载顺序）**：凡在另一份业务 CSS（如 `circles.css`、`blog.css`、`economy.css`）中，为同时挂载了共享基础控件类（如 [src/auth/auth.css](src/auth/auth.css) 中的 `.auth-btn`、`.auth-input`、`.auth-select`，默认桌面 `38px` 且在 `@media (pointer: coarse)` 触屏端含 `34px`/`28px` 规则）的元素定制高度、内边距、边框或圆角时，**严禁只写单类选择器（如 `.fm-elev-go { height: 32px; }`，权重 `(0,1,0)`）**——Vite/ESM 跨文件样式表注入顺序不可靠，一旦 `auth.css` 晚于业务 CSS 注入，同权重的 `.auth-btn` 会直接把高度反覆写回 `38px` 导致同行错位；**必须统一使用复合/容器提权选择器**（如 `.auth-btn.fm-elev-go` 权重 `(0,2,0)`；若元素还挂有 `.is-quiet`/`.is-primary` 等双类修饰则须 `.parent .auth-btn.xxx` 权重 `(0,3,0)`），彻底杜绝对 CSS `import` 顺序的隐式依赖；
  - **同行兄弟元素必须同时统一圆角档位**：同一水平行内相邻的指标块与按钮（如 `.cr-stage-metrics` + `.auth-btn`）、同高徽章与按钮（如 `.cr-hero-actions .cr-badge` + `.auth-btn`、`.tuc-economy-bar` 内 `22px` 余额/等级章 + 签到按钮、`.cr-club-cover-back` + `.cr-club-cover-tag`），在 `minimal` / `paper` 下必须使用完全一致的圆角令牌（`--radius-control` 或 `--radius-badge`），严禁出现一个套 `--radius-card`（`12px`/`8px`）旁边紧贴 `--radius-control`（`8px`/`5px`）的大小角割裂；同时注意 [src/styles/theme-skins.css](src/styles/theme-skins.css) 的 `:root[data-skin='...']` 优先级（`(0,3,0)`），局部覆写须在 `theme-skins.css` 中给出更高特异性规则防止被通用类反覆盖；
  - 响应式窄屏折行（`flex-wrap: wrap`）后，同一组工具条或徽章组内的元素仍须保持一致高度与圆角，不因换行或全宽拉伸而突然变胖或变扁。
- **验收标准**：涉及工具栏、搜索栏、表单行、卡片头部角标组或身份徽章行的改动，交付前须用脚本核验**页面内每一组**同行相邻控件与标签——包括主工具栏以及所有二级控件行（如帖子楼层工具栏 `.fm-floor-toolbar`、楼层直达表单 `.fm-elevator-form`、右侧楼层时间轴 `.fm-timeline-actions`、模态框操作行）——的实测渲染高度完全一致（`getBoundingClientRect().height` 零偏差）且三套主题下圆角档位一致、截图观感齐整。

## Compact Single-Row Layout Standard（紧凑单行与高密度排版规范 — 能一行绝不拆多行）
- **核心铁律：「能够通过一行解决的事情，绝不拆分成多行」**：
  - 适用范围覆盖全站前台与 `/admin/` 管理后台的**一切水平组合元素**——**不仅限于**搜索框、输入框、筛选下拉框、分段切换条与操作按钮组，也同样涵盖短表单字段对、元信息与数字指标汇总条、卡片头部标题与动作区、弹窗底部操作栏、分页/工具条及任意关联交互控件；
  - 布局设计的默认起点是**单行高密度齐平**，只有在当前端真实可用宽度确实无法在保证清晰可读与 `0px` 水平溢出的前提下容纳时，才允许按**最少行数**紧凑折行。
- **三大反模式红线（桌面端、平板端、手机端全端严禁）**：
  1. **严禁在空间充裕时人为拆成“一行一个”**：禁止给搜索框、短输入框、筛选下拉框或分段条随意硬写 `width: 100%` / `flex: 1 1 100%`、单列 `grid-template-columns: 1fr` 或拆进多层多余包裹容器导致本可同行并排的控件被强行上下堆叠；弹性主控件（如工具栏搜索框）应使用 `flex: 1 1 136px; min-width: 110px;` 与同行筛选器自然共享空间；
  2. **严禁制造「孤儿尾行（Orphan Trailing Row）」**：当工具栏包含搜索框 + 多组筛选/排序 + 下拉框 + 视图切换器时，禁止因次级包裹容器（如 `.fm-toolbar-controls`）整体折行而造成「第 1 行搜索框独占、第 2 行挤满控件、第 3 行孤零零掉下 1 个视图按钮或 1 个按钮」；应采用扁平 Flex 流或 `display: contents` 让全部子控件参与统一折行，确保宽屏 1 行解决、中屏最多 2 行均衡排布；
  3. **严禁在平板端（`768/1024px`）与手机端（`375/390px`）一刀切暴力竖排**：严禁在 `@media (max-width: 640px/680px/767px)` 中不加判断地将所有表单行、操作组统统改成 `flex-direction: column` 或 `grid-template-columns: 1fr` / `width: 100%`；在主流手机宽度（`375–430px`）下，以下场景**必须优先保持同行并排**：
     - **「短输入框 + 短提交按钮」组合**（如楼层直达 `.fm-elevator-form`、靓号查价 `.eco-uid-quote-bar`、自定义方印 `.eco-shop-inline-form`、密码破译 `.eco-cb-input-row`、Passkey 添加 `.acc-passkey-form`），使用 `flex-direction: row` + 输入框 `flex: 1 1 0; min-width: 0` + 按钮 `flex-shrink: 0`；
     - **「双短按钮组」**（如弹窗取消/确认、双入口引导 `.auth-dual-actions`），保持 `repeat(2, minmax(0, 1fr))` 并排一行；
     - **「短表单字段对」**（如访客昵称 + 邮箱 `.gb-fields-row` / `.bl-comment-fields`、注册用户名 + 显示名 `.auth-field-grid`、邀请次数 + 有效期 `.inv-create-grid`、友链双列短字段 `.bl-apply-grid`），在 `>= 360px` 手机端保持 2 列并排（仅极窄 `< 350px` 降为单列）；
     - **「3 项紧凑数字指标汇总条」**（如钱包月度收入/支出/净结余 `.eco-month-strip`），在手机端保持 `repeat(3, minmax(0, 1fr))` 单行 3 列（格内标签与数值上下紧排）；
     - **「搜索框 + 主动作按钮 / 筛选分段条 + 分类下拉」**：优先拼行（如手机端搜索框与「发新帖」按钮同行、时间分段与分类下拉同行、分段条单行紧凑横滑），坚决杜绝动辄 4–5 行的松散堆叠。
- **协同边界与交付验收**：
  - 压缩行数必须严格协同**全端 `0px` 水平溢出**与**同行 `0px` 等高对齐**，严禁以截断文字、按钮重叠或横向溢出为代价硬塞；
  - 每次涉及工具栏、筛选区、表单或卡片头部改动，交付前须在桌面（`1280×800`）、平板（`768×1024`）与手机（`390×844`）三端真实 Chrome 中实测行数与同行坐标，确认零多余换行与零孤儿尾行。

## Multi-Theme × Dual-Polarity Adaptation Standard（全站三套主题 × 浅深双色强制适配规范）
- **正交双属性架构（6 套外观矩阵）与 `swiss` 零回归铁律**：
  - 全站统一采用正交双属性架构：`data-skin="swiss | minimal | paper"`（视觉主题：**瑞士工业 / 极简现代 / 暖纸书卷**）× `data-theme="light | dark"`（明暗极性：浅色 / 深色，用户可选跟随系统 `auto`），构成 **6 套完整外观**，覆盖前台全部路由、认证门户、静态错页及 `/admin/` 管理后台；
  - 严禁把皮肤塞进 `data-theme` 破坏明暗解耦；主题读写、跨标签页同步与默认皮肤回退统一通过 [src/hooks/useTheme.ts](src/hooks/useTheme.ts)（`useTheme` / `useThemeSkin`）与持久化键 `wwwss-skin`、`wwwss-theme`、`wwwss-default-skin` 完成；
  - **`swiss` 原版基因零回归与组件原生令牌优先原则**：`swiss` 永远保持 `0px` 直角硬边、纸墨高反差、朱砂橙 `#FF4D00`、制图网格底纹、实心硬投影与完整动效；**所有新建或修改的组件/页面源码 CSS 必须原生直接消费 [src/tokens.css](src/tokens.css) 的几何与层次令牌**（圆角：`--radius-xs`、`--radius-sm`、`--radius-badge`、`--radius-control`、`--radius-avatar`、`--radius-avatar-inner`、`--radius-avatar-sm`、`--radius-avatar-xs`、`--radius-card`、`--radius-popover`、`--radius-modal`、`--radius-pill`；投影：`--shadow-card`、`--shadow-popover`、`--shadow-dialog`、`--shadow-sm-hard`、`--shadow-md-hard`、`--shadow-lg-hard`），`swiss` 下圆角令牌天然恒为 `0px` 且硬投影原样保留，从而无需依赖脆弱的外部覆盖白名单即可保证 `minimal`（柔灰底 + 克制靛蓝 `#3B5BDB`/`#748FFC` + 现代圆角 `3/5/6/8/10/12/14px` + 弥散柔影）与 `paper`（护眼暖纸 `#F6F1E7`/深咖炭底 `#171411` + 松墨绿 `#2B6A56`/`#58B392` + 柔和圆角 `2/3/4/5/6/8/10px` + 暖调柔影与长文行距）全站 100% 圆角一致；仅限主题专属行为调优（如柔化粗左/顶边、柔和激活态背景、暖纸长文行距）写在 [src/styles/theme-skins.css](src/styles/theme-skins.css) 的 `:root[data-skin='minimal']` 与 `:root[data-skin='paper']` 作用域内，严禁污染默认 `swiss` 视觉。
- **语义色令牌强制规范（严禁硬编码色值与反色对比度陷阱）**：
  - **禁止硬编码专属色值**：业务 CSS、组件内联样式及 SVG 严禁硬编码 `#FF4D00`、`#FF5A14`、`#FF6E2E`、`#101010`、`#FCFCFA`、`#161614` 或 `rgba(255, 77, 0, ...)` 等瑞士专属颜色，必须统一消费 [src/tokens.css](src/tokens.css) 语义变量（`--bg`、`--surface`、`--surface-solid`、`--bg-elevated`、`--ink`、`--ink-soft`、`--muted`、`--line`、`--line-strong`、`--accent`、`--accent-bright`、`--accent-soft`、`--accent-ink`、`--btn-solid-ink`、`--accent-2`、`--radius-*`、`--shadow-*`）；
  - **强调色底板上的前景文字铁律**：`minimal` 浅色（`#3B5BDB`）与 `paper` 浅色（`#2B6A56`）的主强调色亮度显著低于 `swiss` 朱砂橙，而深色下 `#748FFC` / `#58B392` 亮度偏高，凡在 `background: var(--accent)` 或 `var(--accent-bright)` 上承载的文字与图标，**必须使用 `color: var(--accent-ink)` 或 `var(--btn-solid-ink)`**，严禁写死 `#101010` 或 `#FFFFFF`；
  - **严防 `--invert-bg` 深浅反色与柔化选中态后代失字陷阱**：
    - 任何基于反色底板（`background: var(--invert-bg)`，浅色下为深底、深色下反转为浅米白/浅灰底）叠加彩色文字或图标的元素（例如 `LV.21–LV.28` 高阶等级码、`.rb-role-admin` 站长皇冠、`.tuc-strip` 反色名片条与 `.uid-badge-inverted`），**必须同时核验浅色与深色两态对比度**，杜绝深色模式下「浅底配浅亮强调色」模糊发灰，必要时使用专属高对比令牌（如 `--rb-admin-crest`）或按 `[data-skin][data-theme]` 显式校色；
    - **严防「父容器柔化、子元素隐身」陷阱**：凡在 `minimal` / `paper` 下把原瑞士反色黑底（`background: var(--invert-bg); color: var(--invert-ink)`）的 `.is-active` / `.is-selected` / `:hover` 改为浅柔底（`var(--accent-soft)`）时，**必须全量排查其所有后代选择器**（如 `.bl-feed-source-item.is-active .bl-feed-source-host`、`.eco-uid-cat-chip.is-active .eco-uid-cat-price`、`.bl-pulse-ledger-btn.is-active .bl-tag-ledger-name/.bl-tag-ledger-n`、`.bl-search-tag:hover .bl-search-tag-n`、`.cr-lobby-cchip.is-active .cr-lobby-cchip-tag`），同步覆写所有残留的 `color: var(--invert-ink)` / `var(--bg)` / `#fff` 与 `opacity`，确保 6 套外观下每行主副文案、域名与数值均清晰可读。
  - **三套主题结构层级差异化、同心圆角几何与粗边降噪铁律**：
    - **按主题语境设计布局结构与舒展版心（严禁去框后版心变窄与直角横线割裂）**：`swiss`（`0px`）保持原版 `1240px` 双竖线通栏建筑网格与页脚结构零回归；而在 `minimal`（`12px` 现代清透浮卡）与 `paper`（`8px` 温润书卷便笺）中：
      - **宽幅版心与顶栏/页脚齐宽对齐**：去除左右建筑竖线后，主容器（`.bl-container`、`.acc-console`、`.notif-shell`）与顶栏（`.sw-topbar-inner`）须同步舒展至 `min(1320px, 100%)` 并共用 `clamp(16px, 2.4vw, 24px)` 左右留白，同时解除 `.notif-main-inner` / `.acc-main-inner` 过窄宽度上限；在 `1280px–1419px` 笔记本宽度下，含侧边悬浮轨的页面（`.bl-page:has(> .bl-rail)`）须自动预留双侧轨道避让通道（`calc(100% - 116px)`），确保悬浮轨与卡片零重叠；页脚 `.bl-footer` 收束为与上方卡片左右像素齐宽的独立圆角浮卡 + 带间距独立圆角按钮组（移动端 `flex: 1 1 auto` 防文字截断）；并排信息卡（如 `.bl-links-exchange`）必须 `align-items: stretch` 保证底部严格等高；
      - **全站独立浮卡体系、统一 `1px` `--card-border` 描边与卡片内嵌圆角悬浮行**：`minimal`（浅 `#d5dce8` / 深 `#2b3242`）与 `paper`（浅 `#d3c9b7` / 深 `#3e352b`）下，全站所有顶级浮卡、信息面板、筛选横幅（`.bl-filter-bar`）、子标签栏（`.ac-subtabs-bar`）、数据表外框（`.ac-table-wrap`）、空态卡（`.bl-empty`/`.cr-empty`/`.eco-empty`）、文章流（`.bl-post-card`/`.bl-lead-spread`）、通知中心（`.notif-item`）、友链与 RSS 速递（`.bl-link-card`/`.bl-dispatch-card`）、圈子与经济卡片（`.cr-card`/`.cr-topic-row`/`.cr-lobby-dock`/`.cr-widget`/`.eco-panel`/`.eco-market-card`/`.eco-medal-card`/`.eco-uid-card`/`.eco-bag-card`）、侧栏与壳层（`.bl-aside` 各模块、`.acc-sidebar`、`.notif-rail`、`.bl-dossier-aside`、`.cr-rail-right`）、归档热力图与年份账簿、尾署上下篇延伸阅读及留言墙必须**统一消费 `1px solid var(--card-border)` + `--radius-card` + `--shadow-card`**，严禁同一页面或同类型兄弟卡片混用 `--line`、`--line-strong`、残缺单边线（如仅写 `border-right`）或遗漏阴影导致「有的卡片有 1px 线框、有的看似无框」，且不应对普通已加入态（如 `.cr-card.is-joined`）随意施加跳脱的彩色外框；**卡片内部所有可悬浮列表行与底角双分按钮**（如 `.cr-discover-item`、`.cr-hot-item`、`.bl-tag-ledger-row`、`.bl-aside-pulse-item`、`.bl-toc-link`、`.cr-toc-link`、`.bl-series-item`、`.bl-host-action`）严禁悬浮时出现贴边直角灰块或刺穿父卡片圆角，须采用内嵌圆角柔底悬浮或同心底角弧度（且 `:hover` 不得染蓝中性竖隔线）；
    - **零间距细线网格与移动端折叠/列向布局防割裂铁律**：
      - **零间距矩阵网格严禁直接给子项套圆角**：凡由父容器 `border-top/left` + 子项 `border-right/bottom` 拼成的零间距细线网格（如 `.ac-dash-health-grid`、`.ac-kpi-grid`、`.ac-side-lang-grid`），在 `minimal`/`paper` 下禁止只给子项套 `border-radius` 产生悬空 `┌` 外框与 V 型牙口，必须同步改为 `border: 0; gap` 的独立间距圆角卡片；
      - **贴边满宽折叠开关与紧贴列表行禁止套圆角**：位于 `overflow: hidden` 圆角父卡/列表/输入框内的满宽移动端折叠按钮（如 `.bl-footer-mobile-toggle`、`.bl-aside-mobile-toggle`、`.bl-links-guide-toggle`）、`gap: 0` 细线列表行（如 `.bl-search-pop`、`.bl-search-bm-row`）以及紧贴内侧的清除/删除按钮（如 `.bl-search-clear-btn`、`.bl-search-bm-del`）必须保持 `border-radius: 0`，由父容器统一同心裁切，杜绝左右或上下 V 型牙口；
      - **移动端弹窗按停靠形态严格区分四角圆角**：贴底抽屉弹窗（`margin: auto 0 0 0`，如 `.nx-share-dialog`/`.gb-composer-dialog`/`.bl-cite-dialog`/`.sw-kbd-dialog`/`.ac-modal`/`.auth-dialog:not(.sw-modal)`/`.cr-dialog`/`.sw-inquiry-dialog`）使用仅顶部圆角 `var(--radius-modal) var(--radius-modal) 0 0` 且去左/右/底边线；居中悬浮弹窗（`margin: auto`，如 `.bl-search-dialog`/`.auth-dialog.sw-modal`/`.inv-qr-dialog`）必须保持完整四角 `border-radius: var(--radius-modal)`；全屏灯箱（`.bl-lightbox`）移动端归零 `0px`；带底色与底边线的横滑条（如 `.bl-search-cats`）禁止直接套用 `mask-image` 导致右边缘背景与底边线一起发虚衰减；
      - **移动端竖排按钮防截断与列向容器防左溢**：移动端切换为 `flex-direction: column` 的多行按钮（如 `.bl-reaction-btn`）严禁保留桌面固定 `height`（须 `height: auto` + 充足 `min-height` 防文字腰斩）；移动端切为 `flex-direction: column` 的筛选容器（如 `.bl-archive-bar`）须显式保持 `align-items: stretch` 与内部横滑条 `width: 100%`，防止被桌面高权重 `align-items: center` 居中挤出左边界；移动端顶栏隐藏中间导航后须同步隐藏 `.sw-topbar-tools::before` 竖分隔线；
      - **联系入口配置化与提示前缀十语种化**：页脚、首页侧栏与关于页的公开联系邮箱与微信号统一读取后台站点设置（`contactEmail` / `contactWechat`，留空即自动隐藏入口），其 `SwissTooltip` 代码前缀（`data-sw-tip-code`）必须消费全站 10 语种字典（`cu.email` / `cu.wechat`），严禁硬编码 `"MAIL"` / `"WECHAT"` 或写死联系账号；
    - **表格四角同心裁切铁律（严防 `border-collapse: collapse` 表头刺穿圆角）**：凡在 `minimal` / `paper` 下呈现圆角边框的 `<table>`（含 `.md-prose table`、`.se-prosemirror table`、`.eco-table`、`.cr-mod-table`、`.ac-table`），必须采用 `border-collapse: separate; border-spacing: 0;` 并显式为四角单元格（`thead tr:first-child th:first-child/:last-child` 与 `tbody tr:last-child td:first-child/:last-child`）绑定同心内弧 `max(0px, calc(var(--radius-parent) - 1px))`，杜绝 `display: table` 无法裁切表头背景导致的左上/右上直角灰块刺穿；
    - **贴角/贴边元素必须严格同心（严禁四边全圆角透边或露月牙缝）**：凡 `position: absolute` 贴靠圆角父容器角落的角标/序号章/关闭钮（如 `.eco-corner-stamp` 以 `top: -1px; right: -1px; border: 0; border-radius: 0 var(--radius-card) 0 var(--radius-control)` 严丝合缝贴角、`.bl-lead-serial`、`.bl-lb-thumb-idx`、`.cr-attach-remove`）或负边距贴顶通栏（如 `.cr-card-crumb`），其贴合父边框的外角必须与父圆角同心对齐（`swiss` 下自动归零为 `0px`），紧贴 `overflow: hidden` 圆角外框的齐边图片/底带（如 `figure.md-figure img`、`.eco-card-badge`）设 `border-radius: 0` 由父容器统一同心裁切；
    - **嵌套容器必须逐级递减圆角**：外层弹窗（`--radius-modal`）→ 顶级浮卡/浮层（`--radius-card` / `--radius-popover`）→ 卡片内嵌子框/指标条/子行/控件（`--radius-control`）→ 徽章/小按钮（`--radius-badge` / `--radius-sm`）→ 极细元素（`--radius-xs`），严禁在 `--radius-card` / `--radius-popover` 内部给带内边距的子行、指标栏、通知条重复套用 `--radius-card`；无间距矩阵格（如后台 `.ac-dash-cell`）严禁单独误套 `--radius-card`。
    - **严防粗边圆角斜切、`overflow: hidden` 误杀滚动与色卡刺穿**：在 `minimal` / `paper` 下为卡片、横幅、引用框或行项添加圆角时，禁止与 `border-left: 2px–4px`、`border-top: 2px–3px`、`inset 3px` 或 `::before` 竖/顶粗条混用造成斜切或弧形包边（含 `.up-trace-body`、`.bl-link-card::before`、`.gb-entry::before`、`.ac-nav-btn.is-active::before`、`.cr-rail-link.is-active::before`、`.sw-mobile-tab.is-active::before`），须统一收口为等宽 `1px` 语义描边 + `var(--accent-soft)` 柔底，并消除圆角筛选条内残留的瑞士竖隔线（如 `.bl-pulse-bar-meta`）；**严禁**对任何含 `overflow: auto` / `overflow-x: auto` / `overflow-y: auto` 的可滚动容器（如 30 级境界表 `.eco-ladder-table-wrap`、后台等级表 `.ac-eco-levels-wrap`、候选列表 `.ac-uid-candidate-list`、弹窗 `.auth-dialog`/`.cr-dialog`、长下拉菜单 `.sw-select-menu`/`.tuc-popover`/`.se-slash-menu`/`.cr-mention-popover`、可横滑标签栏 `.eco-hub-tabs`/`.eco-seg-group` 与宽表格 `.md-prose table`）叠加 `overflow: hidden` 或 `overflow-y: hidden`（`overflow: auto` 原生按 `border-radius` 裁切）；非滚动且顶部贴边含纯色块/大图的圆角卡片（如关于页 `.bl-swatch-card`、`.bl-logo-plate`）须加 `overflow: hidden` 防直角色块刺穿圆角；禁止给依赖跨缝悬浮桥（如 `.sw-nav-preview::before`）的浮层设 `overflow: hidden`，浮层底色须用不透明 `var(--surface-solid)`；关于页/设计规范展示区（[CustomPage.tsx](src/blog/CustomPage.tsx)）须订阅 `useThemeSkin()` 动态呈现当前主题真实色板与圆角/细线规格，严禁硬编码展示瑞士单套色值与 `0px`。
- **微元素、用户荣誉动效保留铁律与 Canvas / SVG / WebGL 全覆盖**：
  - 每次开发与迭代必须同时覆盖页面主骨架、`/admin/` 管理后台与**全部微元素及可视化图层**，不得遗漏细节部件：
    - **头像框与等级章专属动效强制保留（严禁静态化）**：用户通过消费山石或成长解锁的 50 款 `.eco-avatar-frame`（含 27 款流光、脉冲、旋环动态标框）、`.eco-level-badge::after`（`LV.26–LV.30` 金属扫光）与典藏勋章特效，**在三套主题与浅深双色下必须 100% 保持鲜活动效**，严禁在 `theme-skins.css` 中用 `animation: none`、`box-shadow: none` 或低饱和滤镜将其变成静态死板边框；仅须同步同心圆角（外框 `--radius-avatar`、内嵌头像 `--radius-avatar-inner` 及 `.is-sm`/`.is-xs` 档位、同心弧度四角标与 `--radius-pill` 发光角钻），且任何包裹头像框的父容器必须设置 `:has(.eco-avatar-frame) { overflow: visible; }` 避免外发光与 `-2px` 角标被裁切；默认几何头像（`GuestbookAvatar`）须响应 `useThemeSkin()` 同步三套和谐几何色板并按尺寸计算同心圆角；
    - **全量身份与成长微徽章**：全部 6 阶成长境界（`LV.1–LV.30`，特别重点核查 `eco-tone-ink`、`eco-tone-vermilion`、`eco-tone-gold`）、全部角色与治理状态牌（`.rb-tag` / `.rb-status`）、全部档位 `UID` 徽章（含顶栏反色名片条）、典藏勋章与自定方印，在 6 套外观下均须同心圆角统一、高对比清晰且同行等高；
    - **浮层、交互态与全站构成组件全量适配**：不仅主视图与卡片，**全站所有交互控件的常驻/悬浮（`:hover`）/展开（`.is-open`）/选中（`.is-active`/`.is-selected`）/聚焦（`:focus-visible`）状态及浏览器原生图元**均须按主题差异化适配：
      - **顶栏、底栏与全站 V2 胶囊模具收敛铁律（单屏主色克制 + 3 套唯一模具）**：`minimal` / `paper` 下严禁在同一页面堆叠 6–8 种胶囊样式或满屏泛滥主色蓝/绿描边盒，全站统一收敛为 **3 套唯一精密模具**（`swiss` 零回归保持原版直角与反色块）：
        1. **顶栏与侧栏去双重强调**：`minimal` 顶栏激活态仅用中性微亮圆角背板（`--nav-active-bg` + `--hairline-subtle`，去底部横线）；`paper` 顶栏激活态仅用 `2px` 松墨绿书签底线（去胶囊背板）；桌面纵向侧栏（`.cr-rail-link`/`.acc-nav-btn`/`.ac-nav-btn`）激活态统一采用 Linear 中性微亮背板 + 左侧 `2px` 强调色短标，移动端底栏（`.sw-mobile-bar`）去竖线、`1px` 细顶边并以柔和内嵌圆角药丸承载激活项；
        2. **全站切换器唯一模具（无外框行 + 紧凑 `34px` 中性分段槽与浮起滑块，零字重跳动，杜绝连叠长条与尴尬底横线）**：页面级一级 Tab 栏与二级筛选分段器（`.bl-stream-bar`/`.up-tabs-bar`/`.bl-archive-bar`/`.bl-links-mode-bar`/`.bl-links-bar`/`.bl-pulse-topic-bar`/`.cr-mode-bar`/`.cr-tabs-strip`/`.eco-hub-tabs`/`.eco-seg-group`/`.bl-read-seg`/`.ac-subtabs-bar`/`.sw-pager-num.is-active`/`.cr-mrail-chip.is-active`）统一去除冗余大卡片外壳、悬空通栏底横线及移动端右侧 `mask-image` 裁边发虚，全部收口为**紧凑 `34px`（手机 `32px`）中性凹槽（`--seg-track-bg`）+ 中性浮起滑块（`--seg-thumb-bg` / `--seg-thumb-border` / `--seg-thumb-shadow`）**；**所有导航、侧栏、分段 Tab、筛选胶囊、分页与目录项在未选中与 `.is-active` 态必须严格锁定同一 `font-weight`（严禁 `500 → 600/700` 切换导致 CJK/数字字形跳变与兄弟元素水平抖动）**，仅以文字明度（`--muted` → `--ink`）与中性浮起滑块区分激活态；内嵌与侧栏数字计数（`.bl-section-tab-n`/`.cr-mode-count`/`.ac-subtab-badge`/`.cr-rail-count`/`.cr-rail-num`/`.acc-nav-count`）退回无框柔和等宽数字（未选中态零主色干扰），把高饱和主色严格留给 Primary CTA 主按钮与关键状态圆点；
        3. **统一月光极细透边状态微章与轻排印索引**：静态状态/分类/属性微章（`.bl-badge`/`.cr-badge`/`.eco-kind-tag`/`.ac-badge`/`.up-status-stamp`）统一消费 `--hairline-subtle` + `--status-pill-bg` + `--status-pill-radius`（`minimal` `999px` 轻盈微胶囊一眼区隔 `8px` 矩形按钮，`paper` `4px` 精装书刊微印牌），高亮态仅靠 `6px` 语义圆点点亮（`:not(:has(svg)):not(:has(i))::before`，防重复双点）；话题 `#Tag`、分页统计（`.sw-pager-info`）、账户快捷入口（`.acc-quick-link`）与钱包月度汇总带（`.eco-month-strip`）退居轻排印/月光通带；数字身份荣誉锚点（`RoleBadge`/`UidBadge`/`LV.1–LV.30`/`CustomSealBadge`/勋章/50 款头像框动效）100% 保持原样鲜活；
      - **导航悬浮预览、下拉框与浮层菜单**：导航悬浮预览卡（`.sw-nav-preview` 全部 9 种布局）、`SwissSelect`、`LanguageMenu`、`ThemeMenu`、`TopbarUserCard`、`SwissActionMenu`（`.sw-menu-popover`）、`SwissDateTimePicker`、`EmojiPicker`、`UserHoverCard`、文章导出与悬浮轨道菜单（`.bl-colophon-popover`/`.bl-rail-popover`）、脚注浮层及富文本标题/斜杠/`@`提及弹层，在 `minimal` / `paper` 下统一采用 `1px solid var(--line-strong)`、`var(--surface-solid)` 不透明底、四边圆角与柔和投影；展开态触发器与悬浮选项禁止跳黑或出现 2px 硬方框 `outline`；凡包裹 `position: absolute` 弹层的父容器（如 `.bl-colophon-tools`、`.se-root`）严禁设 `overflow: hidden` 导致弹层被裁切；
      - **弹窗、灯箱、吐司、提示卡与原生基础图元**：全部 `<dialog>` 弹窗（含 `ShareDialog`、`CiteDialog`、`ShortcutsModal`、`SearchModal`、`AuthModal`、`CircleFormModal`、`SwissDialogs`、`AdminModal`、`ImageLightbox`、`TipStoneDialog`）与抽屉统一 `1px` 描边、圆角与毛玻璃遮罩；`SwissToast` 与 `SwissTooltip` 在 `minimal`/`paper` 下统一等宽 `1px` 语义描边以消除粗左边圆角斜切；全局 `::selection` 使用 `var(--accent-ink)`、单选框 `input[type='radio']` 与自定义开关 `.sw-toggle` 使用 `--radius-pill` 与 `var(--accent-ink)` 滑块；静态降级错误页（`scripts/prerender.mjs` 生成的 `403`/`404`/`502`）及其语言下拉菜单亦须同步三套主题。
    - **Canvas / SVG / WebGL / 导出海报可视化组件**：凡由 JS/Canvas/SVG/WebGL 渲染的组件与导出物（如 3D 访客地球 `VisitorGlobe`、`Canvas2DGlobe`、3D 域名徽章 `DomainSigil3D`、幸运大转盘 `ArcadeWheelGame` 的扇区/指针/底座 LED/扇区内几何点、文章与个人名片分享海报 `articlePoster.ts` / `profilePoster.ts` 等），必须通过 `useThemeSkin()` 或 `MutationObserver` 同时监听 `<html>` 的 `['data-theme', 'data-skin']` 属性变动，实时同步底色、网格、点阵与高亮色板，严禁在 `minimal`/`paper` 下残留硬编码朱砂橙元素。
- **零首屏闪烁（Zero-FOUC）与多语种同步**：
  - 所有 HTML 入口、预渲染模板（`index.html`、`admin/index.html`、`scripts/prerender.mjs`）及静态降级错页都必须在 `<head>` 同步执行内联初始化脚本，按「用户本地 `wwwss-skin` > SSR `<meta name="wwwss-default-skin">` > `wwwss-default-skin` 缓存 > `swiss`」优先级在首绘前写入 `data-skin`、`data-theme` 与二维 `theme-color`；
  - 外观切换器、主题名称与说明文案统一维护在 [src/utils/i18n-theme.ts](src/utils/i18n-theme.ts)，必须保持全站 10 语种 100% 译文同步。
- **交付前 6 套外观 × 微元素实机验收红线**：
  - 凡涉及界面、样式、微徽章或可视化组件变更，交付前必须在真实 Chrome 中跨 `swiss`、`minimal`、`paper` 三套主题（覆盖浅色与深色双极性）实测，并人工核查桌面端与移动端截图，确保页面主体、微元素（头像/头像框/等级/角色/UID/勋章/浮层）及 Canvas/3D 视图均无对比度隐患、无硬编码色泄露、无圆角斜切、所有贴角徽章与嵌套子块满足同心圆角、同行控件高度与圆角档位完全一致且 `0px` 水平溢出。

## Custom Vector Icon Standard（全站自绘矢量图标红线规范）
- **严禁引入或复用任何外部图标与符号图标**：
  - 禁止安装或引入任何第三方图标库及 CDN（包括但不限于 `lucide-react`、`heroicons`、`@fortawesome/*`、`bootstrap-icons`、`feather-icons`、`tabler-icons`、`react-icons`、`iconify` 等），**亦禁止从上述外部图标库直接复制 SVG path 与 MIT 版权路径**；
  - 禁止使用操作系统原生 Emoji（如 `🔥`、`💡`、`⚡`、`📌`、`🔒`、`🔔`、`♥`、`★` 等）或 Unicode 几何/标点伪图标字符（如 `×`、`✓`、`✕`、`●`、`■`、`◆`、`⊞`、`◉`、`◈`、`▾`、`▴`、`‹`、`›`、`←`、`→`、`↑`、`↓`、`↗`、`↳`、`↻`、`↺`、`↶`、`↷`、`☑`、`☺`、`···` 等）充当界面控件图标；
  - 例外范围仅限：用户输入的正文/评论内容、数学公式符号、快捷键提示文本（如 `⌘K`），以及站内原创瑞士几何表情贴纸词条（本身亦由 `src/guestbook/swissEmojis.tsx` 100% 自绘 SVG 渲染）。
- **统一手绘瑞士工业矢量标准**：
  - 全站所有前台、圈子、认证页与管理后台 UI 图标必须由团队根据业务语境**原创手绘内联 `<svg>`**，统一沉淀在 [src/components/SwissIcons.tsx](src/components/SwissIcons.tsx) 与 [src/blog/BlogIcons.tsx](src/blog/BlogIcons.tsx) 中复用；
  - 强制遵循瑞士工业几何规范：统一 `viewBox="0 0 16 16"` 整数网格、`fill="none"`、`stroke="currentColor"`、`strokeWidth={1.6}`（小尺寸可 `1.5–1.8`）、`strokeLinecap="square"`、`strokeLinejoin="miter"`、零圆角直角硬边，并显式声明 `aria-hidden="true"`（非装饰独立按钮须配 `aria-label`）。

## Toast & Feedback Layering Standard（全站吐司与提示分层规范）
- **唯一全局吐司系统（禁止另造第二套 Toast）**：
  - 全站前台与管理后台的所有瞬态提示必须统一通过 [src/components/SwissToast.tsx](src/components/SwissToast.tsx) 的 `toast.success` / `toast.info` / `toast.warning` / `toast.error` 触发（底层通过浏览器 Top Layer `popover="manual"` 渲染，确保永远浮于 `<dialog showModal()>` 弹窗之上，自带倒计时进度条、语义去重与关闭按钮）；
  - 严禁任何业务模块私自新建第二套 Toast Host 组件（如独立悬浮容器）、严禁手写 `setTimeout` 行内浮动提示条，也禁止把错误吐司背景写成半透明 `rgba(...)` 导致暗黑模式下透底。
- **强制使用全局吐司的场景（瞬态操作反馈）**：
  - 表单提交与前端参数校验报错（如「请输入有效的正整数 UID」、密码长度不足、字段必填、网址/邮箱格式非法等）；
  - 按钮点击后的异步请求结果（操作成功、余额不足、权限不足、频控限流、网络错误、上传失败、打赏/购买/兑换/签到/抽奖/佩戴/回复/发帖/复制/收藏回执）；
  - 单次操作同时产生山石经济奖励时，必须合并为**单条吐司**展示（如「发表回复成功 · +5 山石」），严禁连续弹出两条重复吐司；
  - 严禁在页面或弹窗顶部渲染会挤压布局、页面滚动后不可见、还需用户手动关闭的行内红条（如 `.eco-error-box` / `.auth-alert.is-error` / `.bl-notice.is-error` / `.gb-notice.is-error`）来承载瞬态报错，也严禁「行内红条 + 吐司」双重重复提醒。
- **允许保留行内提示的边界（持久上下文状态）**：
  - 仅限**资源或流程的固有持久状态**：圈子已归档、话题已锁定、成员被禁言及截止时间、暂未开放注册、未登录引导卡、注册后需查收验证邮件/等待审核的持久状态（含分配的 UID 与重发入口）、可恢复草稿横幅（含恢复/丢弃按钮）、2FA 恢复码或新生成邀请链接复制区，以及整块首屏数据加载失败且附带「重试」按钮的阻断空态卡片。

## Full 10-Language i18n & Export Consistency Standard（全站 10 语种强制多语言与导出一致性规范）
- **全站 10 语种强制完整适配（严禁双语偷懒）**：
  - 凡涉及用户可见的前台页面、弹窗、个人中心、圈子、山石市集/游艺、勋章/靓号阁、操作吐司、接口错误码提示、页面标题（`document.title`）以及可下载导出文件，**必须同步提供全站全部 10 种语言的真实、完整译文**：`en`、`zh`、`zh-TW`、`ja`、`ko`、`ru`、`fr`、`de`、`es`、`pt`（以 [src/utils/languages.ts](src/utils/languages.ts) 为准）；
  - **严禁二元语种捷径与半成品占位**：禁止在业务组件中编写 `const isZh = language === 'zh' || language === 'zh-TW'` 或 `language === 'zh' ? '中文' : 'English'` 来应付多语言；禁止在字典文件中用 `{ ...EN }` 或 `{ ...ZH }` 仅翻译少量字段而让其余语种大量漏译为英文或简体中文（繁体中文 `zh-TW` 亦不得直接沿用简体字）；
  - **内置配置项十语种映射与自定义尊重**：后端默认内置的系统实体（如默认成长境界、道具商品、典藏勋章、游艺奖池、内置 UID 规则标签、账本事件类型与业务分类）必须在前端与服务端导出层提供完整 10 语种键值映射；若管理员在后台修改了默认中英文名称，则优先尊重管理员自定义文案，避免覆盖后台热配。
- **导出文件与网页所见严格一致（WYSIWYG Export Parity）**：
  - 凡提供 CSV / 账单 / 报表导出功能的接口（包括前台个人收支账本导出与后台全局账本导出），**必须感知当前语言**（优先读取显式 `lang` 查询参数，其次回退 `wwwss_lang` Cookie 与 `Accept-Language`），并与网页列表共用同一套筛选条件、排序规则、时区时间格式化与事件文案映射；
  - 导出文件的**表头列名、列顺序、时间格式（按站点配置时区格式化为 `YYYY-MM-DD HH:mm`）、事件类型名称、业务分类名称、事由说明、货币单位及完整绝对链接（基于 `siteUrl` 拼接）**必须与用户在网页端看到的视图高度一致；
  - **严禁直接导出数据库原始字段**：禁止向用户输出未经本地化的原始英文数据库列名（如 `CreatedAt`、`BizDate`、`BalanceAfter`）、原始下划线枚举键（如 `daily_checkin`、`game_quarry_bet`、`arcade_game`）、原始 UTC ISO 字符串或不可直接点击的相对路径（如 `/c/...`）；CSV 必须携带 UTF-8 BOM（`\uFEFF`）确保 Excel 零乱码，对非数值文本列做好电子表格公式注入防护，同时保持变动与余额列为可计算的干净数值并在表头标明货币符号（如 `变动 (SS)`、`余额 (SS)`）。
- **交付前多语种与导出验收**：
  - 涉及前台文案或导出逻辑改动时，交付前须扫描确认新增代码无 `isZh` / `language === 'zh'` 文案分叉，并在真实 Chrome 中抽检至少 3 类差异语种（中文、东亚语种如日/韩、拉丁或西里尔长文案语种如德/俄）的页面渲染，确认零漏译、零水平溢出（`0px`）与同行控件等高；涉及导出功能时必须实测请求多语种导出文件并与网页表格逐行核对一致。

## Legal, Privacy & Rules Sync Standard（法律条款、隐私政策与社区规则同步更新规范）
- **单一真相源与前后端版本强一致**：
  - 全站三份正式合规文档（`/terms` 服务条款、`/privacy` 隐私政策、`/rules` 社区规则，兼容 `/pages/terms`、`/pages/privacy`、`/pages/rules` 与 `/legal` 301 重定向）统一维护在 [server/legal.mjs](server/legal.mjs)、[src/legal/legalTypes.ts](src/legal/legalTypes.ts) 与 `src/legal/locales/*.ts` 中；
  - 前后端共享同一版本号 `LEGAL_POLICY_VERSION`、生效日期 `LEGAL_EFFECTIVE_DATE` 与修订日期 `LEGAL_UPDATED_DATE`，并通过自动化单测 [server/legal.test.mjs](server/legal.test.mjs) 强制校验前后端版本号完全对齐，严禁在业务页面散落硬编码过时条款。
- **功能迭代强制联动触发矩阵（禁止条款与真实代码脱节）**：
  - 每次新增或调整以下任一业务能力时，**交付前必须同步排查并更新对应合规文档的全部 10 语种正文、对照表与修订记录**：
    1. **认证、注册、身份与注销变更**（如新增第三方 OAuth / Passkey、调整注册通道或邀请规则、变更数字 UID / 靓号策略、新增自助账号注销或数据导出流程）→ 同步更新 **《服务条款》（`/terms`）** 与 **《隐私政策》（`/privacy`）**；
    2. **数据字段、Cookie / 本地存储、统计与第三方服务变更**（如新增/更名 Cookie、`localStorage`/`sessionStorage` 键名、切换或新增统计/CDN/图床/GeoIP/SMTP/Webhook/AI 外部服务、修改数据留存周期）→ 同步更新 **《隐私政策》（`/privacy`）** 的真实存储清单表、基础设施披露与保留期限表；
    3. **山石虚拟经济与游艺体系变更**（如调整等级上限、新增虚拟权益/道具/市集交易规则、新增游艺玩法、修改防通胀上限或排行榜机制）→ 同步更新 **《服务条款》（`/terms`）** 的虚拟资产与游艺非赌博免责章节，以及 **《社区规则》（`/rules`）** 的经济/游艺纪律章节；
    4. **圈子形态与社区治理变更**（如新增结构化话题类型、调整圈主/版主治理权限、修改四级处置梯度或申诉流程）→ 同步更新 **《社区规则》（`/rules`）**。
- **版本号递增、注册留痕与老用户再确认红线**：
  - **注册强校验不可旁路**：`POST /api/auth/register` 必须始终强制校验 `acceptLegal === true`（否则返回 `400 legal_consent_required`），并将 `legal_accepted_version`、`legal_accepted_at`、`legal_accepted_ip` 持久化落库与写入审计日志；任何新增的注册入口（含弹窗、邀请短链、未来的快捷注册）都必须复用 `<AuthLegalConsent />` 强制勾选组件；
  - **版本演进策略**：仅修正文字勘误时保持 `LEGAL_POLICY_VERSION` 不变并更新 `LEGAL_UPDATED_DATE`；凡涉及用户权利义务、数据收集范围、第三方共享、虚拟经济或游艺/处罚规则的实质性变更，**必须递增 `LEGAL_POLICY_VERSION`（格式 `YYYY.MM.DD` 或 `YYYY.MM.DD.N`）并在全部 10 语种 `changelog` 中追加简明修订摘要**，自动在 `/me?tab=security` 提示既有成员一键确认最新版（`POST /api/auth/legal/accept`）。
- **公开条款与前台风控组件安全脱敏红线（严防规则反被利用）**：
  - **公开合规文档严禁泄露内部防御蓝图**：`/terms`、`/privacy`、`/rules` 仅向用户透明披露**权利义务、行为红线、隐私边界（如零第三方追踪、零追踪 Cookie、EXIF 自动清理）与数据保留原则**，**严禁披露可被自动化脚本或攻击者针对性绕过的内部安全细节**，包括但不限于：精确接口限流窗口数值表（如 `X 次 / Y 分钟`）、人机验证底层算法与参数（如 PoW / SHA-256 / Web Worker / 难度档位 / 有效期分钟数）、内部数据库引擎参数与表/字段名（如 `pow_consumed`、`audit_logs`、`legal_accepted_version`、`VACUUM INTO`、`0600`、`Magic Bytes`）以及具体加密库函数名；该约束由 [server/legal.test.mjs](server/legal.test.mjs) 自动化反向正则门禁持续校验。
  - **前台用户可见安全组件严禁暴露技术实现术语**：面向普通用户的风控/验证界面（如人机验证组件、频控或拦截提示）仅展示自然简洁的操作引导与隐私说明（例如「点击进行人机验证」「正在安全验证」「已通过人机验证」），**严禁向终端用户显示「本地 PoW」「本地算力」「SHA-256」或求解耗时等底层技术角标与参数**；相关技术配置与强度说明仅限 `/admin/` 管理后台内部展示。
- **交付前合规验收**：凡触及上述触发矩阵的改动，交付前须确认 10 语种同步更新无漏译、运行 `node --test server/legal.test.mjs` 全绿，并在真实 Chrome 中核验 `/terms`、`/privacy`、`/rules` 与注册勾选流程在三套主题六态及多端下均无溢出与报错。

## Zero-Flicker AJAX & Keep-Previous-Data Navigation Standard（全站无刷新 AJAX 与保壳防闪烁规范）
- **全站统一无刷新 SPA AJAX 切换（严禁整页重载与卸壳重建）**：
  - 全站所有路由导航、论坛板块切换、大厅与板块内筛选/排序/标签/搜索/分页切换、发帖与编辑页目标板块切换、文章与话题详情切换、个人中心与通知中心视图切换以及后续所有新增页面，**必须全部采用 SPA AJAX 异步数据交换**（统一经 [src/router.tsx](src/router.tsx) 的 `<Link>` / `navigate()` + `fetch` + `AbortController` 完成），严禁使用 `window.location.href` 触发整页硬刷新；
  - 路由状态更新统一包裹在 React 18 `startTransition` 中（[src/router.tsx](src/router.tsx)），确保按需懒加载新路由 chunk 期间当前界面保持稳定可交互，杜绝瞬间闪现 `<Suspense fallback>` 整页骨架屏；
  - **严禁使用 `key={slug}` / `key={threadId}` 强行销毁同类型页面或共享壳层**：在 [src/App.tsx](src/App.tsx) 中挂载论坛板块页（`CircleDetailPage`）、话题详情页（`CircleThreadPage`）、板块治理页（`CircleModPage`）及发帖页（`CircleThreadEditorPage`）等复用共享工作区壳层（`CircleWorkspaceShell`）的页面时，禁止用动态 `slug`/`threadId` 作为 React `key` 导致每次切换都连同左侧栏整棵卸载重建；必须由页面内部通过 `useEffect` + `AbortController` 原地响应参数变更。
- **保旧数据（Keep-Previous-Data）与内存 SWR 缓存铁律**：
  - 统一复用 [src/utils/ajaxCache.ts](src/utils/ajaxCache.ts)（`getAjaxCache` / `setAjaxCache` / `invalidateAjaxCache` / `clearAjaxCache` / `userCacheScope` / `beginAjaxActivity`）与模块级 SWR 缓存（如 [src/circles/circlesApi.ts](src/circles/circlesApi.ts) 的板块树、板块详情、话题列表与话题详情缓存）：
    - 共享布局数据（尤其是论坛左侧板块树 `forum:sections`）必须在组件首次渲染时同步从缓存水合（`useState(() => getCachedForumSections(...))`），同时在后台静默重新校验，确保跨路由切换时侧栏首帧 0ms 完整呈现、零闪空跳动；
    - 切换板块、分页、筛选、排序、文章或话题时，**严禁在拉取新数据前调用 `setData(null)` / `setPost(null)` 清空当前视图，严禁在已有数据挂载时再次退回骨架屏或 `LOADING…` 占位**；骨架屏仅允许在首次冷访问且无任何缓存数据（`loading && !data`）时展示；
    - 关联资源并行拉取并原子提交：例如板块切换需要同时获取板块元信息与主题列表时，必须并行发起双请求并在同一次渲染周期内原子替换，避免页头已变但列表仍是旧板块或白屏的撕裂感；
    - **表单与编辑器上下文切换严禁卸载输入态**：发帖/编辑页在下拉切换目标板块时，严禁触发整页 `loading` 遮罩或重置表单，必须后台静默 AJAX 更新板块信息、发帖权限与版规（仅在权限不足时安全降级 `announcement` 类型），100% 保留用户已填写的标题、标签、正文、配图与结构化草稿；
    - 含用户鉴权或个性化状态（如 `canPost`、`canModerate`、`isWatching`、`myStance`、通知列表）的缓存键**必须**通过 `userCacheScope(user?.id)` 按身份隔离；所有写操作成功后须主动失效关联缓存键，用户退出登录或跨标签页登出时统一调用 `clearAjaxCache()` 彻底清空；
    - 高频导航入口（左侧板块列表、论坛大厅、导航菜单）须配置悬停/聚焦预取（`prefetchRoute` / `prefetchForumBoard` / `prefetchForumLobby`）并内置并发去重，让常见跳转接近 0ms 瞬开。
- **克制的异步进度反馈与竞态安全红线**：
  - 每次依赖路由/筛选参数发起的 AJAX 请求必须绑定独立 `AbortController` 并在 cleanup 中 `abort()`，彻底防止快速连点时慢响应反覆盖最新视图的竞态错乱；
  - 后台刷新视觉反馈统一采用 `beginAjaxActivity()` 驱动全局顶部 `2px` 细进度条（`.sw-route-bar`，延迟 `140ms` 才出现且最短保持 `180ms`，快响应零抖动）配合局部内容区柔和过渡类 `.is-ajax-refreshing`（`opacity: 0.76`），严禁弹出阻塞式全屏转圈遮罩；
  - **交付前防闪烁实测验收**：凡新增或改动路由页面、列表筛选分页或编辑器上下文切换，交付前必须在真实 Chrome 中实测连续切换操作，确认共享侧栏与编辑器 DOM 引用未被卸载、无白屏/骨架屏/`LOADING…` 闪烁且已输入内容 100% 留存。

## Git Commit & Push Rules
- **推送到 GitHub 时必须撰写详细的 Commit 备注（提交信息）**：
  - 标题行遵循 Conventional Commits 规范（如 `feat:`、`fix:`、`refactor:`、`style:`、`chore:`），清晰概括核心变更主题。
  - 正文必须分模块/分条目列出本次推送的具体变更内容、关键视觉或交互调整、影响的核心文件范围以及构建/实机验证结论，禁止只写笼统的一句话备注。
  - 推送前确保 `tsc --noEmit`、`vite build` 与 `node scripts/prerender.mjs` 全部通过，且绝不提交 `.env*`、`.guestbook-admin.txt`、`data/`、`Commonality.md` 等敏感或本地文件。
