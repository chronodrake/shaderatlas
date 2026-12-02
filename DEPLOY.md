# 部署与回滚

## Vercel

导入项目，选择 Next.js，使用锁文件和 `pnpm build`。为 Production、Preview 配置不同的 Postgres 数据库，设置 `AUTH_SECRET`、`AUTH_URL`、OAuth 和对象存储参数。WebGPU 与剪贴板依赖浏览器的 HTTPS 安全上下文。预览和生产的 OAuth 回调地址分别加入提供方允许列表。

在发布作业用数据库迁移连接执行 `pnpm db:migrate`。新环境可执行 `ENABLE_CREDENTIALS=false pnpm db:seed`。生产环境使用 OAuth 时可设置 `ENABLE_CREDENTIALS=false`。如需提供邮箱密码注册，可设置 `ENABLE_CREDENTIALS=true` 和 `ENABLE_EMAIL_REGISTRATION=true`。新账号默认为浏览者，邮箱只用作登录标识。首位管理员应先用 OAuth 登录，再由数据库管理者为已验证的账号执行一次角色更新。不要复用本地种子账号的邮箱作为真实 OAuth 标识。

## Cloudflare

SSR 与鉴权需要 Workers。采用 OpenNext Cloudflare 适配，启用 `nodejs_compat` 并检查适配器对 Next 15 的支持。用自定义域名设置 Auth.js 回调地址。Postgres 使用受支持的 TCP 连接或让 Hyperdrive 提供连接串，R2 使用 S3 兼容 API。Worker 的生产预览需要分别验证 Postgres、nonce、回调与上传。此交付未部署 Cloudflare Worker 或 Vercel 实例。

## Postgres 与对象存储

数据库使用 Postgres 15 以上并启用 `pg_trgm`。Neon 或 Supabase 用连接池供应用访问，迁移走有 DDL 权限的直接连接。应用的 Drizzle/Postgres.js 已关闭 prepared statements。

持久化本机卷适合 local 驱动。Vercel 和 Workers 使用 S3 驱动。设置 `S3_ENDPOINT`、`S3_REGION`、`S3_BUCKET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 和 `S3_PUBLIC_URL`。配置站点域名的 CORS 来允许签名 PUT，允许 Content-Type 请求头。将公开 CDN 路径限于 media 前缀，pending 前缀设为私有并配置短期过期清理。

公开列表和详情允许共享缓存，brief 的 TTL 为 300 秒。急需撤回时应配置 CDN 缓存清除。应用内的路径失效处理 Next.js 缓存，外部 CDN 应按供应商规则清理对应 URL。

## 备份和回滚

上线前生成数据库备份，例如 `pg_dump --format=custom --file=atlas.backup`，连接参数通过环境提供。对对象存储开启版本控制或定期备份。应用回滚用平台的上一部署，对新增字段保持向后兼容。发生需要恢复数据的变更时，先将数据库备份恢复到新数据库并验证。确认版本、鉴权和资源可读后切换连接串。

内容回滚可从 `effect_versions.snapshot` 取旧内容，通过审核发布成新版本。紧急情况可在后台下架，公开页面随缓存更新返回 404。

