# 留言组件来源

- [Boring Avatars](https://github.com/boringdesigners/boring-avatars)，MIT，使用本地 beam SVG 渲染，无邮箱时生成随机种子并随留言保存。
- [emoji-picker-element](https://github.com/nolanlawson/emoji-picker-element)，Apache-2.0，原生 Web Component，按需加载，`emoji-click` 插入标准 Unicode。
- [emoji-picker-element-data](https://github.com/nolanlawson/emoji-picker-element-data)，Apache-2.0 数据包；中英文 emojibase JSON 随站点构建，不使用默认 CDN。
- 留言抽屉沿用项目主题变量、原生 dialog，图标采用可由 Morphicons 使用的独立 SVG path/circle，不新增动画运行库。

第三方许可证随 `public/third-party/` 一起构建；头像数据来源 [Gravatar](https://docs.gravatar.com/sdk/profiles/)，外部不可用时回退本地头像与手动昵称。
