# 主题图标来源

- 交互参考：[shadcn/ui Vite dark mode](https://ui.shadcn.com/docs/dark-mode/vite)，并通过 shadcn MCP 检索 `@shadcn/mode-toggle`。仅参考太阳/月亮及三态模式表达，没有安装或复制整套组件。
- SVG 使用 Lucide 官方 [Sun](https://github.com/lucide-icons/lucide/blob/main/icons/sun.svg)、[Moon](https://github.com/lucide-icons/lucide/blob/main/icons/moon.svg)、[Monitor](https://github.com/lucide-icons/lucide/blob/main/icons/monitor.svg)；同类路径合并，显示尺寸改为 15px。
- 浅色对应太阳、深色对应月亮、跟随系统对应显示器，替代原先难区分的半圆图标。
- [Morphicons 官方文档](https://www.morphicons.com/docs) 支持 Lucide 图标数据。这里保留兼容的标准 SVG 几何和 `currentColor`，未引入 morphicons 动画运行库。
- [Lucide 许可](https://lucide.dev/license) 为 ISC；Moon 与 Monitor 含 Feather 衍生 MIT 许可。完整必要许可保留在 `ThemeIcon.tsx` 的 `/*! ... */` 注释中，构建时应保留法律注释。
