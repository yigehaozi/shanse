# 留言后端

使用 Node.js 22.17+ 的 `node:http` 与 `node:sqlite`，无需新增依赖。SQLite 数据位于 `data/guestbook.sqlite`，开启 WAL；数据库和管理员凭证不进入 Git。服务只监听 `127.0.0.1`。

## 本地运行

```sh
node server/setup.mjs
node --env-file=.env.guestbook server/index.mjs
node --test server/*.test.mjs
```

前台运行 `npm run dev`，访问 `http://127.0.0.1:5173`；管理入口为 `/admin/`。`node scripts/check-guestbook.mjs` 使用本机 Chrome 与已有 playwright-core，在临时数据库中验证完整前后台流程，不改本地留言。可选 `RECORDER_PATH=/tmp/wwwss-recorder.js` 检查已获取的实际录屏脚本，录屏上报均拦截到测试内存。

首次初始化会生成 `.env.guestbook` 和 `.guestbook-admin.txt`，权限为 `600`，不会覆盖已有文件，也不会打印密码。通过本机文件查看管理密码；不要将密码粘贴到聊天、日志或源码。Vite 同源代理 `/api/guestbook` 到 `http://127.0.0.1:8788`。

环境变量：`GUESTBOOK_PASSWORD_HASH` 为固定参数 scrypt 散列；`GUESTBOOK_PORT` 默认 8788；`GUESTBOOK_DB_PATH` 指定 SQLite 路径；`GUESTBOOK_ALLOWED_ORIGINS` 为逗号分隔的准确来源。`NODE_ENV=production` 开启 Secure Cookie。`GRAVATAR_API_KEY` 可选，仅服务器向 Gravatar 查询昵称时使用。

昵称查询依据 [Gravatar 官方 Profiles 文档](https://docs.gravatar.com/sdk/profiles/)，使用邮箱 SHA-256 标识，无密钥也会尝试读取公开资料；配置密钥后附带 Bearer 认证，密钥不进入前端构建或接口响应。邮箱仅为账号主邮箱时可能查到资料，头像存在不代表昵称可查询。

默认不信任 `X-Forwarded-For`。只有本机可信反向代理正确覆盖或追加该头时，才能设置 `GUESTBOOK_TRUST_LOOPBACK_PROXY=true`；此时仅信任 loopback 连接提供的最右端地址。单进程内存限流：登录每 IP 15 分钟 5 次、新留言每小时 10 次、资料查询每分钟 20 次。重启清空计数；扩展到多实例前需改成共享限流。

## 接口与边界

接口前缀 `/api/guestbook`；请求体只接收 JSON，最大 16 KB；错误返回 `{error:code}`。管理写操作（包含登录和退出）必须携带白名单 Origin，管理读取和写入通过 HttpOnly / SameSite=Strict Cookie 验证。会话仅保存随机令牌的 SHA-256 散列，有效期 24 小时，退出立即删除会话。管理 UI 隐藏入口不构成权限保护。

- `GET /messages?offset=0&limit=20`：仅公开已发布留言；响应只包含 `id,name,body,seed,avatarUrl,createdAt,publishedAt` 与 `hasMore`，绝不包含原始邮箱。前台时间使用 `createdAt`（提交时间），编辑、审核、重新发布不修改它；`publishedAt` 保留为发布时间。
- `POST /messages`：`{name,email?,body,seed,requestId}`。名字 1–32 Unicode 码点、正文 1–1000 码点、邮箱最多 254 字符；seed 和 requestId 使用 UUID。始终创建待审留言。同一 requestId/相同内容返回原收据，即使原留言已删除；不同内容返回 conflict。收据的 pending 表示创建时状态，不暴露后续审核结果。
- `POST /profile`：`{email}`，返回 `{name,avatarUrl}`。默认尝试查询公开昵称，API key 可选，最长等待 3 秒；未找到、无昵称、限流或网络失败时 name 为 null，由用户手动填写。头像使用 SHA-256 URL 和 d=404，由客户端本地头像兜底。Gravatar 资料未经邮箱验证，不能作为身份认证。用户主动查询时邮箱散列会发给 Gravatar，原始邮箱不会发送；头像展示也会向 Gravatar 发送该散列。
- `POST /admin/login`：`{password}`；`GET /admin/session` 返回 `{authenticated}`；`POST /admin/logout` 请求 `{}`。
- `GET /admin/messages?status=pending&q=&offset=0&limit=30`：状态可为 pending/published/rejected/all；搜索名字、正文、邮箱；返回完整管理字段、实时敏感词命中、各状态总计、hasMore。
- `PATCH /admin/messages/:id`：`{status}` 仅允许待审→通过/拒绝、通过/拒绝→待审；或 `{name,body}` 编辑并强制重新待审。`DELETE` 请求 `{}`，删除正文与邮箱；重复提交收据保留无明文内容的指纹和 ID。
- `GET /admin/words`；`POST /admin/words` 请求 `{text,enabled?}`；`PATCH /admin/words/:id` 请求 `{text?,enabled?}`；`DELETE` 请求 `{}`。词语 1–64 码点，trim 后不区分大小写去重，启用词动态匹配名字和正文；不自动改变审核状态。

留言和词语修改分别返回 `{message}` / `{word}`，删除返回 `{deleted:true}`。分页 limit 最大 100。原型数据不会自动导入正式数据库，也没有默认示例留言。

上线前还需由用户授权配置反向代理、HTTPS、Gravatar 密钥与持久化备份；本地验证不等于生产已部署。备份运行中的 WAL 数据库时使用 SQLite 备份能力或停止服务后同时保留数据库及其 WAL 文件，不能只复制活跃主数据库文件。
