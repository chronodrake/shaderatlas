# 数据与 API

全栈 GPT 按这份契约实现。字段名可以改，语义不要改。所有请求和响应都走 JSON，错误格式统一。

## 1. 数据库

Postgres 15 以上。ORM 用 Drizzle，迁移文件进仓库。主键用 UUID，时间用 `timestamptz`。

### 1.1 枚举

```sql
role: viewer | contributor | reviewer | admin
effect_status: draft | published | archived
submission_status: draft | submitted | in_review | changes_requested | approved | rejected
runtime: fullscreen | scene
difficulty: beginner | intermediate | advanced
license: CC0-1.0 | MIT | Apache-2.0 | CC-BY-4.0 | CC-BY-NC-SA-3.0 | CC-BY-NC-SA-4.0 | AUTHOR-GRANT | OTHER
asset_kind: cover | video | attachment
```

### 1.2 表

**users**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| email | text unique | 登录标识 |
| name | text | 显示名 |
| avatar_url | text | |
| role | role | 默认 viewer |
| created_at | timestamptz | |
| updated_at | timestamptz | |

Auth.js 的 `accounts`、`sessions`、`verification_tokens` 按官方 schema 建。

**effects**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| slug | text unique | URL 用，创建后不改 |
| title | text | |
| family | text | volumetric / fluid / softbody / material / post / procedural |
| summary | text | 列表页一句话 |
| status | effect_status | draft / published / archived |
| runtime | runtime | fullscreen / scene |
| difficulty | difficulty | 列表和筛选用 |
| engines | text[] | 从 ports 派生，unity / ue / blender |
| license_spdx | license | |
| commercial_use | boolean | 由许可证和作者授权决定 |
| source_url | text | 参考来源，可为空 |
| attribution | text | 作者、改编说明 |
| cover_url | text | |
| video_url | text | 可选 |
| visual | jsonb | 视觉描述、特征、美学坐标 |
| prompts | jsonb | 中英提示词、负面词、变体 |
| params | jsonb | 参数数组 |
| passes | jsonb | 全屏 pass 定义 |
| scene | jsonb | Three.js 场景定义 |
| pseudocode | text | Markdown |
| ports | jsonb | Unity、UE、Blender 说明 |
| perf | jsonb | 参考 GPU、分辨率、质量档、帧时间 |
| ai_brief | text | 预生成的 Markdown |
| author_id | uuid fk users | |
| published_at | timestamptz | |
| version | int | 当前版本号 |
| search_vector | tsvector | 生成列 |
| created_at | timestamptz | |
| updated_at | timestamptz | |

**effect_versions**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| effect_id | uuid fk effects | |
| version | int | |
| snapshot | jsonb | 发布时的完整快照 |
| changelog | text | |
| created_by | uuid fk users | |
| created_at | timestamptz | |

唯一索引 `(effect_id, version)`。

**submissions**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| effect_id | uuid fk effects, null | 新建效果时为空 |
| submitted_by | uuid fk users | |
| status | submission_status | 投稿流程状态 |
| payload | jsonb | 完整效果数据，结构同 effects 内容字段 |
| note | text | 给审核人的说明 |
| reviewer_id | uuid fk users, null | |
| created_at | timestamptz | |
| updated_at | timestamptz | |

**reviews**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| submission_id | uuid fk submissions | |
| reviewer_id | uuid fk users | |
| decision | text | approve / request_changes / reject |
| checklist | jsonb | 许可证、性能、代码、可复现性 |
| comment | text | |
| created_at | timestamptz | |

**review_comments**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| submission_id | uuid fk submissions | |
| author_id | uuid fk users | |
| body | text | |
| created_at | timestamptz | |

**assets**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| effect_id | uuid fk effects, null | 投稿附件可为空 |
| submission_id | uuid fk submissions, null | |
| kind | asset_kind | |
| url | text | 公开 URL |
| bytes | bigint | |
| content_type | text | |
| hash | text | |
| created_by | uuid fk users | |
| created_at | timestamptz | |

**tags** 与 **effect_tags**：标签本身和关联表，`tags.slug` 唯一。

**audit_log**

| 字段 | 类型 | 说明 |
|---|---|---|
| id | uuid pk | |
| actor_id | uuid fk users | |
| action | text | publish / archive / role_change / license_change |
| target_type | text | effect / user / submission |
| target_id | uuid | |
| meta | jsonb | 变更前后 |
| created_at | timestamptz | |

### 1.3 索引

- `effects(status, published_at desc)`
- `effects(slug)` 唯一
- `effects(family)`、`effects(runtime)`、`effects(difficulty)`、`effects(license_spdx)`、`effects(commercial_use)`、`effects` 的 GIN 索引在 `engines`
- `effects` 的 GIN 索引在 `search_vector`
- `submissions(status, updated_at)`
- `submissions(submitted_by, updated_at)`
- `reviews(submission_id)`
- `audit_log(target_type, target_id, created_at)`
- `tags(slug)` 唯一

## 2. 状态机

投稿状态：

```text
draft
  → submitted         作者提交
submitted
  → in_review         审核人领取
  → draft             作者撤回
in_review
  → changes_requested 审核人要求修改
  → approved          审核通过
  → rejected          拒绝
changes_requested
  → submitted         作者重新提交
```

`approved` 是投稿的终态。管理员在 approved 的投稿上执行发布，效果进入 `published`，投稿本身不进入 published。

效果状态：

```text
draft → published → archived
```

规则：

- 只有作者能编辑 `draft` 和 `changes_requested`。
- 只有 `reviewer` 和 `admin` 能领取和决策。
- 审核人不能审核自己的投稿。
- 发布时写 `effect_versions`，更新 `effects.version` 和 `published_at`。
- 每次状态变化写 `audit_log`。

## 3. API

所有接口默认返回 JSON。公开接口允许匿名，写接口要求会话。分页用 `page` 和 `limit`，`limit` 最大 50。

### 3.1 公开

**GET /api/effects**

参数：`q`、`family`、`runtime`、`license`、`commercial`、`engine`、`difficulty`、`sort`、`page`、`limit`。

返回：

```json
{
  "items": [
    {
      "slug": "volumetric-cloud",
      "title": "体积云",
      "family": "volumetric",
      "summary": "一层可调密度和光照方向的体积云",
      "runtime": "fullscreen",
      "difficulty": "intermediate",
      "engines": ["unity", "ue", "blender"],
      "license": "CC-BY-4.0",
      "commercialUse": true,
      "coverUrl": "...",
      "perf": { "gpu": "RTX 3060", "resolution": "1920x1080", "quality": "high", "frameMs": 22.4 },
      "tags": ["cloud", "raymarch", "fbm"]
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 3
}
```

**GET /api/effects/[slug]**

返回完整效果。字段与 `effects` 表一致，`visual/prompts/params/passes/scene/ports/perf` 为 JSON。未发布或不存在返回 404。

**GET /api/effects/[slug]/brief**

返回 `text/markdown`，内容是该效果的 AI brief。用于复制，也可以直接被 agent 读取。

**GET /api/facets**

返回 family、runtime、license、engine、difficulty 的计数，供筛选器使用。

### 3.2 会话

Auth.js 自带 `/api/auth/[...nextauth]`。

**GET /api/me**

返回当前用户、角色、投稿数。未登录返回 401。

### 3.3 投稿

**POST /api/submissions**

角色：contributor 以上。请求体：

```json
{
  "effectId": null,
  "payload": { "title": "...", "family": "fluid", "runtime": "fullscreen", "license": "CC-BY-4.0", "...": "..." },
  "note": "首次投稿"
}
```

返回 `{ "id": "...", "status": "draft" }`。

**GET /api/submissions**

返回当前用户的投稿，按更新时间倒序。`reviewer` 和 `admin` 可以传 `all=true` 看全部，但审核队列优先用 `/api/review/queue`。

**GET /api/submissions/[id]**

作者、审核人、管理员可读。其他人 403。

**PATCH /api/submissions/[id]**

作者可改 `payload` 和 `note`，只在 `draft` 或 `changes_requested` 状态。

**POST /api/submissions/[id]/submit**

作者操作。状态从 `draft` 或 `changes_requested` 变为 `submitted`。服务端校验 payload schema、许可证、必填字段。

**POST /api/submissions/[id]/withdraw**

作者操作。`submitted` 可撤回为 `draft`，撤回后可以继续编辑。

### 3.4 审核

**GET /api/review/queue**

角色：reviewer、admin。返回 `submitted` 和 `in_review` 的投稿，按提交时间正序。每条带作者、许可证、摘要、最后更新时间。

**POST /api/review/[id]/claim**

`[id]` 为 submission id。审核人领取，状态 `submitted → in_review`，写 `reviewer_id`。

**POST /api/review/[id]/decision**

`[id]` 为 submission id。请求体：

```json
{
  "decision": "approve",
  "checklist": {
    "license": true,
    "provenance": true,
    "shaderCompiles": true,
    "paramsDocumented": true,
    "performanceMeasured": true,
    "engineNotes": true
  },
  "comment": "通过，补一张封面。"
}
```

`approve` 只代表审核通过，不自动发布。服务端要求 `checklist` 六项全为 true 才接受 approve。`request_changes` 变为 `changes_requested`，`reject` 变为 `rejected`。审核人不能审核自己的投稿。

**POST /api/review/[id]/comments**

`[id]` 为 submission id。审核人和作者都可以评论。返回评论列表。

### 3.5 发布与后台

**POST /api/admin/submissions/[id]/publish**

角色：admin。仅 `approved` 的投稿可发布。发布时合并为效果新版本，写 `effect_versions`，更新 `effects`，状态改为 `published`。投稿缺少许可证或出处时拒绝发布。

**POST /api/admin/effects/[id]/archive**

角色：admin。仅 `published` 的效果可下架，写审计日志。

**GET /api/admin/users**

**PATCH /api/admin/users/[id]**

修改角色。不能把自己降为 viewer，至少保留一个 admin。

**GET /api/admin/audit**

按时间倒序，支持 `targetType`、`targetId`、`actorId` 过滤。

### 3.6 资源

**POST /api/assets/presign**

请求：`{ "kind": "cover", "contentType": "image/webp", "bytes": 240000 }`。

返回：`{ "assetId": "...", "uploadUrl": "...", "publicUrl": "..." }`。

客户端直接 PUT 到 `uploadUrl`，然后调用 `POST /api/assets/[id]/complete` 确认。服务端校验大小和 MIME，记录到 `assets`。

**POST /api/assets/[id]/complete**

请求：`{ "bytes": 240000 }`。服务端用 HEAD 或对象存储回调校验实际大小和 MIME，成功后返回 asset。校验失败删除对象并返回 422。

## 4. 错误格式

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "payload.params[2].max must be greater than min",
    "details": { "path": ["payload", "params", 2, "max"] }
  }
}
```

状态码：400 参数错误、401 未登录、403 越权、404 不存在、409 状态冲突、422 校验失败、429 限流、500 服务端错误。

## 5. 限流

| 接口 | 限制 |
|---|---|
| 登录 | 每 IP 每分钟 10 次 |
| 注册/邮件 | 每 IP 每小时 5 次 |
| 创建投稿 | 每用户每天 10 次 |
| 修改投稿 | 每用户每小时 60 次 |
| 评论 | 每用户每小时 30 次 |
| 审核决策 | 每审核人每小时 100 次 |
| 资源预签名 | 每用户每小时 30 次 |

限流用 Redis 或 Postgres 计数都行，第一版可以先用内存加数据库。返回 429 和 `Retry-After`。

## 6. 缓存

- 公开效果列表和详情：`Cache-Control: public, s-maxage=60, stale-while-revalidate=300`。
- AI brief：`public, s-maxage=300`。
- 用户相关接口：`private, no-store`。
- 发布、下架、角色变更后失效对应缓存。

## 7. 种子与迁移

- `content/seed/*.json` 存 3 个效果，字段与 `effects` 内容字段一致。
- 种子里的 `wgslFile`/`glslFile` 由 seed 脚本读成文本，写入 `passes[].wgsl`/`glsl`。数据库不存本地路径，API 返回源文本。
- 迁移里执行 `CREATE EXTENSION IF NOT EXISTS pg_trgm;`。
- `pnpm db:migrate` 跑 Drizzle 迁移。
- `pnpm db:seed` 幂等写入，按 slug upsert。
- 种子内容标记 `author_id` 为系统账号，`license_spdx` 为 `CC-BY-4.0`。
- 种子脚本不删除用户数据，只更新种子 slug。

## 8. 共享校验

前后端共用 `lib/validation/effect.ts` 的 Zod schema。至少校验：

- `slug` 只允许小写字母、数字、连字符。
- `runtime` 为 `fullscreen` 或 `scene`。
- 全屏效果必须有 `passes`，场景效果必须有 `scene`。
- 每个 pass 的通道源存在，最多 4 个。
- 参数默认值在 min/max 之间。
- 许可证在枚举内，商用标记与许可证一致。
- `ai_brief` 不为空，长度上限 20000 字符。

提交时服务端再跑一次完整校验，不能只信客户端。
