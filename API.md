# API

核心契约见 [03-数据与API.md](03-数据与API.md)。API 默认返回 JSON，错误包含 `error.code`、`error.message` 和可选的 `error.details`。会话接口读取 Auth.js cookie。

| 方法 | 路径 | 行为 |
|---|---|---|
| GET | `/api/effects` | 返回 `items/page/limit/total`。sort 为 relevance、newest 或 frameMs。commercial 接受 true 或 false。 |
| GET | `/api/effects/[slug]` | 仅返回发布数据。增加 `author` 字段并省略内部搜索字段。 |
| GET | `/api/effects/[slug]/brief` | 返回 `text/markdown; charset=utf-8`。 |
| GET | `/api/facets` | 按组返回所有已发布效果的计数。 |
| GET | `/api/me` | 返回 `{ user, role, submissionCount }`。 |
| GET / POST | `/api/submissions` | 个人投稿与创建草稿。审核员可用 `all=true`。 |
| GET / PATCH | `/api/submissions/[id]` | 返回详情或保存作者的可编辑草稿。详情带原版本、作者、审查决定和评论。 |
| POST | `/api/submissions/[id]/submit`、`/withdraw` | 提交或撤回。 |
| GET | `/api/review/queue` | 仅返回 submitted 和 in_review。 |
| POST | `/api/review/[id]/claim`、`/decision`、`/comments` | 领取、决策、评论。批准要求六项通过。 |
| POST | `/api/admin/submissions/[id]/publish` | 发布新版本。成功返回 `id,slug,status,version`。 |
| POST | `/api/admin/effects/[id]/archive` | 归档。 |
| GET / PATCH | `/api/admin/users`、`/api/admin/users/[id]` | 查询用户、修改角色。 |
| GET | `/api/admin/audit` | 按资源或操作者过滤，可传 page 和 limit。 |
| POST | `/api/assets/presign` | 支持可选的 `filename` 和 `submissionId`。 |
| PUT | `/api/assets/[id]/upload` | 本地驱动的上传地址，成功返回 204。S3 驱动返回对象存储签名地址。 |
| POST | `/api/assets/[id]/complete` | 确认后返回带 hash 的媒体资源。 |
| GET | `/api/assets/[id]/file` | 读取本地驱动确认后的媒体。 |
| GET / POST | `/api/auth/[...nextauth]` | Auth.js 认证。 |

效果卡按 04 使用 `license` 和 `coverUrl`。性能增加 `kind`（budget 或 measured）。提交内容增加 `goal` 与 `acceptance`，由服务端生成 `aiBrief`。场景含 `kind`、`code` 和 `glsl`。全屏 pass 增加可选 `iterations` 和显式历史标记 `channels[].history`。

所有已登录账号都可以创建草稿、上传资源、提交和撤回自己的投稿。编辑与上传仍校验资源归属。审核决定由审核员处理，发布由管理员执行。

HTTP 400 表示请求格式或查询不正确。401 表示缺少有效会话，403 表示角色或归属不符，404 表示资源不存在或未发布，409 表示状态冲突，422 表示数据需要修改，429 附 `Retry-After`。Auth.js 的原生协议响应遵循该组件的格式。


## 邮箱注册

`POST /api/auth/register` 接收 JSON 字段 `email` 和 `password`。服务端去除邮箱两端空白、转为小写，并要求密码为 12 至 128 个字符。成功返回 201，响应包含 `id`、`email` 和 `role`。新账号角色为 `viewer`，邮箱验证时间留空。网页注册后通过现有 Auth.js 凭据入口建立会话。

该接口在关闭注册或来源校验失败时返回 403，邮箱已占用或属于保留域名时返回 409，字段校验失败时返回 422。注册尝试按客户端地址每分钟限制 5 次，超过限制返回 429 和 `Retry-After`。


## 着色器投稿辅助

POST /api/submissions/shader-assist 接受同源、已登录请求。服务端使用配置的 DeepSeek API Key。

| 模式 | 输入 | 响应 |
|---|---|---|
| fill | mode、language、source、可选 title。语言为 wgsl 或 glsl。 | patch 包含表单建议、参数与单 Image pass。 |
| axes | mode、可选 title、description、sources 和 params。描述与代码至少提供一种。 | aestheticAxes 与 axisControls。坐标范围为 −2 至 2，绑定引用实际参数键。 |

每账号每天最多请求 10 次，整站每小时最多 60 次。未配置服务时返回 503。DeepSeek 连接、响应或格式异常时返回 502，超时返回 504。表单通过原有接口保存草稿及提交。

visual.axisControls 是可选数组。每条用 axis 标识现有坐标，用 param 指向 params[].key 中的数值参数。inverse 为 true 时使用反向映射。
