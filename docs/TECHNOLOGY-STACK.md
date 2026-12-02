# Shader Atlas 全栈技术架构与运维手册

本文基于 Shader Atlas 0.1.0 的当前源码和 2026 年 11 月 30 日核验的 Ubuntu 生产实例。站点为图形渲染效果提供目录、实时浏览器演示、可调参数、源代码、引擎移植说明和可下载的 Markdown 技术简报。它也提供从作者投稿、独立审核到管理员发布和归档的完整工作流程。[生产站点](https://atlas.chronodrake.net) · [项目说明](../README.md)

[前端与页面](#2-源码组织和网页前端) · [图形渲染](#3-图形渲染实现) · [后端与数据](#4-服务端应用程序编程接口和数据层) · [认证与权限](#5-身份认证权限和安全控制) · [媒体存储](#6-媒体上传与数据持久化) · [测试与构建](#7-开发测试和构建) · [生产部署](#8-ubuntu-生产部署) · [运维手册](#9-运维手册)

## 1. 从打开网页到显示实时画面

```mermaid
flowchart TD
    Browser["用户浏览器"]
    Edge["Cloudflare 边缘：域名、HTTPS"]
    Tunnel["Ubuntu 服务器：cloudflared 隧道客户端"]
    Nginx["Nginx：127.0.0.1:6549"]
    Next["Node.js / Next.js：127.0.0.1:7103"]
    DB["PostgreSQL：127.0.0.1:5432"]
    Disk["服务器持久目录：上传文件"]
    GPU["用户设备：WebGPU 执行着色程序"]

    Browser -->|"HTTPS 请求"| Edge
    Edge -->|"已建立的隧道"| Tunnel
    Tunnel -->|"本机 HTTP"| Nginx
    Nginx -->|"本机 HTTP"| Next
    Next -->|"查询、事务、会话相关数据"| DB
    Next -->|"写入、读取媒体"| Disk
    Browser -->|"前端加载作品参数与着色代码"| GPU
```

用户通过 HTTPS 打开效果页。Cloudflare 将请求经现有隧道送到家庭服务器，隧道客户端将请求交给 Nginx。Nginx 再把请求转发给 Next.js。Next.js 从 PostgreSQL 读取已发布作品并返回网页、组件数据和静态资源引用。浏览器下载交互代码后，在用户设备上初始化 WebGPU、编译着色程序并绘制每一帧。用户拖动效果参数时，浏览器会更新图形处理器的参数缓冲区。远端服务器承担网页渲染、查询、鉴权和媒体存取。

### 1.1 技术栈总表

| 层次 | 实际技术 | 在项目中的职责 |
| --- | --- | --- |
| 页面和应用框架 | Next.js 15.5.29、React 19.3.1、React DOM 19.3.1、TypeScript 5.8.3 | Next.js App Router 管理网页和应用程序编程接口。React 组织界面和交互状态。TypeScript 描述数据、组件和运行时的契约。 |
| 样式和资源 | 层叠样式表、Tailwind CSS 3.4.19、PostCSS 8.5.33、Autoprefixer 10.7.0、WebP | 全局样式、媒体查询和工具类定义响应式页面。PostCSS 负责构建期样式处理。WebP 负责提供小体积预览封面。 |
| 图形渲染 | Canvas、WebGPU、WebGPU Shading Language、Three.js 0.180.0、Three.js Shading Language、OpenGL Shading Language 参考代码 | 全屏效果通过原生 WebGPU 执行。三维凝胶球通过 Three.js 实时渲染。参考着色代码用于阅读、复制与引擎移植。 |
| 服务端运行时 | Node.js 22.22.1、Next.js Route Handlers、Zod 3.25.76 | 生产进程接收请求、校验输入、分派业务操作并返回网页、结构化数据和媒体。 |
| 身份和权限 | Auth.js，即 `next-auth` 5.0.0-beta.30、Drizzle Adapter 1.11.3、JSON Web Token、Node.js Crypto | 系统提供会话、邮箱密码登录、密码派生、角色授权和资源归属检查。 |
| 关系数据库 | PostgreSQL 18.6、Postgres.js 3.4.9、Drizzle ORM 0.44.7、Drizzle Kit 0.31.11、`pg_trgm` 扩展 | PostgreSQL 保存业务数据和审计记录。驱动管理连接。Drizzle 管理模式、查询和迁移。数据库扩展负责三元组相似度检索。 |
| 媒体存储 | Ubuntu 本地持久目录、Node.js 文件系统和 SHA-256 摘要 | 当前生产实例将用户上传保存在本机。源码也支持 Amazon Simple Storage Service 兼容的对象存储。 |
| 部署和网络 | Ubuntu 26.04、Nginx 1.28.3、Cloudflare 域名解析与隧道、`cloudflared` 2026.8.2、OpenSSH | Cloudflare 提供公网入口，Ubuntu 转发和运行应用。SSH 用于部署和维护。 |
| 生命周期和运维 | systemd 用户服务、系统服务、systemd 日志、PostgreSQL 工具 | 服务负责开机启动和故障重启。日志、网络和数据库工具用于排查故障、备份和恢复。 |
| 构建和验证 | pnpm 10.32.1、Corepack、Next.js 构建、ESLint 9.39.5、Vitest 3.2.7、Playwright 1.65.1、Chromium、GitHub Actions | 锁文件固定依赖。静态检查、单元测试和真实浏览器测试覆盖不同层次。项目也提供应用于 GitHub 的持续集成工作流。 |
| 本地开发基础设施 | Docker Compose、`postgres:16-alpine`、本地 `.env` | Docker Compose 启动独立的 PostgreSQL 16 开发库。开发服务和本地测试采用各自的配置与数据。 |

版本依据为生产实例的命令输出及 `pnpm-lock.yaml` 的锁定版本。软件包清单中的版本范围用于依赖解析，部署时使用冻结锁文件确保版本一致。[依赖清单](../package.json) · [锁文件](../pnpm-lock.yaml) · [开发数据库配置](../docker-compose.yml)

## 2. 源码组织和网页前端

### 2.1 路由、服务端组件与客户端组件

| 路径 | 页面与职责 |
| --- | --- |
| `/`、`/effects` | 首页展示精选预览和效果分类。效果库提供搜索、筛选、排序和分页。 |
| `/effects/[slug]` | 页面加载当前已发布版本，展示实时画布、参数面板、算法、提示词、源代码、移植说明和出处。 |
| `/about`、`/source` | 页面介绍项目、许可证和源代码相关信息。 |
| `/login`、`/register` | 页面提供登录和注册表单。 |
| `/submit`、`/review`、`/admin` | 页面分别处理投稿、审核和管理，并由服务端检查会话和角色。 |
| `/api/...` | Route Handlers 提供独立的机器可读接口，并与服务端组件共用数据库查询和业务逻辑。 |

源码中的 `app/(public)`、`app/(auth)` 和 `app/(dashboard)` 是路由分组，括号中的名称不进入网址。`app/layout.tsx` 配置全局布局、导航和页面语言，声明 `force-dynamic`。服务端组件可以直接调用服务器内部的查询函数，并将结果传给浏览器组件。浏览器组件以 `'use client'` 声明，使用 React 状态管理参数、播放和暂停、显示质量、标签页、编辑表单和上传流程。[全局布局](../app/layout.tsx) · [效果详情页](<../app/(public)/effects/[slug]/page.tsx>) · [效果工作区](../components/effect/EffectWorkspace.tsx)

效果详情页复用同一查询来生成标题和正文。以下代码是原文件的关键摘录。`getEffect` 自身只查询已发布作品，查询结果为空时由 Next.js 返回未找到页面。

```tsx
const lookup = cache(getEffect);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return { title: (await lookup((await params).slug))?.title ?? '效果未找到' };
}
```

主题和布局主要位于 `app/globals.css`。组件根据视口宽度改变网格和控件布置。窄屏可折叠筛选和参数控件，源码区域保留局部滚动。交互组件提供按钮标签、焦点样式和键盘操作。系统启用减少动态效果时，预览默认暂停，并降低界面动效。共享中文词条集中在 `lib/i18n/zh.ts`。[全局样式](../app/globals.css) · [界面词条](../lib/i18n/zh.ts) · [验收记录](acceptance.md)

### 2.2 画布、状态和降级

`EffectWorkspace` 按效果声明生成默认参数。参数面板将更新交给 React，`EffectCanvas` 再把参数、画质和播放状态同步到引用对象。动画回调从这个引用读取最新值。高频渲染步骤运行在画布生命周期内部，界面只按间隔更新帧时间和尺寸指标。

以下摘录来自画布初始化。浏览器根据 `effect.runtime` 动态加载三维或全屏运行时。运行时提供绘制、调整尺寸、重置和清理接口。

```ts
const module =
  effect.runtime === 'scene'
    ? await import('@/runtime/scene')
    : await import('@/runtime/fullscreen');
const runtime = await module.createRuntime(target, effect, error);
```

画布首帧完成前显示封面。设备初始化失败、着色程序编译失败或设备丢失时，组件保留封面、源码和可复制的错误信息。效果配置了录屏时，错误状态也可以显示视频。页面隐藏时停止提交动画帧，组件卸载时释放资源。画布将设备像素比限制为 2，运行时再结合画质档缩放实际绘制尺寸。[画布组件](../components/effect/EffectCanvas.tsx) · [运行时接口](../runtime/types.ts) · [代码与资料标签页](../components/effect/CodeTabs.tsx)

## 3. 图形渲染实现

### 3.1 原生 WebGPU 全屏运行时

全屏运行时申请图形适配器和设备，用浏览器推荐的格式初始化画布。它为作品中的每个渲染通道创建图形渲染管线，并拼接系统入口和作品的 WebGPU Shading Language 源代码。系统生成一个覆盖画布的三角形，由片元着色器对每个像素调用作品的 `shade(uv)` 函数。它还提供四个可采样的二维纹理通道以及一张打包噪声纹理。

以下为 `runtime/fullscreen/shader.ts` 中的片元入口。`p.xy` 是当前像素坐标。除以当前渲染通道的宽高后，作品收到归一化纹理坐标，坐标原点位于左上角。

```wgsl
@fragment fn atlasFragment(@builtin(position) p: vec4f) -> @location(0) vec4f {
  return shade(p.xy / atlas.frameInfo.xy);
}
```

| 绑定或字段 | 数据含义 |
| --- | --- |
| `atlas.frameInfo` | 四个分量分别是当前渲染通道的宽度、高度、累计时间和本帧时间差。 |
| `atlas.mouseInfo` | 四个分量分别是归一化指针横坐标、纵坐标和本帧的两个方向位移。 |
| `atlas.drawInfo` | 四个分量分别是帧编号、指针按下标记、画质缩放和指针活动标记。 |
| `atlas.<uniform>` | 每个用户参数使用一个 16 字节对齐的四分量槽位。标量读取第一个分量，颜色读取前三个分量。 |
| `channel0` 到 `channel3` | 这些纹理读取其他渲染通道的输出，具体来源由作品声明。 |
| `atlasNoise` | 系统将周期性三维噪声格点打包成二维单通道纹理。 |

运行时依次执行 `A → B → C → D → Image`，只执行作品实际声明的通道。默认读取已经执行通道的当前帧输出，而读取尚未执行的通道或自身时使用历史输出。作品也可显式声明 `history: true`。每一帧结束时交换当前和历史纹理，避免在同一渲染过程里同时读取和写入同一张纹理。需要在一个通道内部重复更新的作品，可以再使用独立的迭代纹理。切换分辨率时，运行时会对需要保留的历史纹理重新采样。

```ts
export function sourceFor(pass: Pass, slot: number) {
  const channel = pass.channels[slot];
  if (!channel || channel.source === 'none') return null;
  return {
    id: channel.source,
    history:
      Boolean(channel.history) ||
      passIds.indexOf(channel.source) >= passIds.indexOf(pass.id),
  };
}
```

`GPURenderPipeline` 决定着色入口和输出格式。`GPUBindGroup` 将参数缓冲区、采样器和纹理绑定到当前通道。`GPUCommandEncoder` 记录命令，设备队列负责提交执行。画质档将画布尺寸系数设为 0.4、0.65 或 1.0，固定尺寸缓冲区使用独立的缩放比例。浏览器支持时间戳查询时，运行时读取部分帧的图形处理器耗时。浏览器帧间隔、CPU 提交耗时和 GPU 执行耗时分别统计。[全屏运行时](../runtime/fullscreen/index.ts) · [通道依赖](../runtime/fullscreen/graph.ts) · [着色程序入口](../runtime/fullscreen/shader.ts) · [GPU 计时](../runtime/fullscreen/timing.ts)

### 3.2 Three.js 三维场景

三维运行时使用 Three.js 的 `WebGPURenderer`、透视相机、`OrbitControls`、球体网格、平面、灯光和离屏渲染目标。它先将三维场景绘制到离屏纹理，然后通过正交相机和全屏平面合成到画布。凝胶球使用 Three.js Shading Language 节点表达顶点位移、粗糙度、包裹光、边缘高光和透光近似。折射率影响菲涅尔基础反射率。

```ts
const wave = sin(positionLocal.x.mul(5).add(phase)).mul(
  sin(positionLocal.z.mul(3).sub(phase.mul(0.63))),
);
material.positionNode = positionLocal.add(normalLocal.mul(wave.mul(wobble)));
const f0 = pow(ior.sub(1).div(ior.add(1)), 2);
```

当前场景运行器支持 `slime`。场景投稿中的 TypeScript 和 OpenGL Shading Language 代码是供阅读和移植的参考文本。浏览器预览执行项目内置的场景和材质，作品参数通过约定的名称更新节点变量。[三维运行器](../runtime/scene/index.ts) · [凝胶材质](../runtime/scene/slime-material.ts)

### 3.3 随站发布的效果与引擎说明

| 效果 | 运行方式 | 主要图形技术 |
| --- | --- | --- |
| 体积云 | 原生 WebGPU 全屏通道 | 着色程序沿观察射线采样云体密度，并向光源方向采样透光情况，由噪声、灭光和地平线雾塑造画面。 |
| 二维流体 | 原生 WebGPU 多通道模拟 | 速度平流、Jacobi 压力迭代、速度投影、染料更新和图像合成分开执行。鼠标可以注入速度和颜色，高档最多使用 30 次压力迭代。 |
| Slime 凝胶球 | Three.js WebGPU 三维场景 | 节点材质计算顶点波动、菲涅尔边缘、近似透光、高光和接触阴影。 |
| 海面 · Seascape | 原生 WebGPU 全屏通道 | WebGPU Shading Language 版本改编自 Alexander Alekseev（TDM）的 OpenGL Shading Language 海面，使用程序化波形和射线求交，并保留署名及非商用、相同方式共享条件。 |

每个作品携带 Unity、Unreal Engine 和 Blender 的移植说明。技术简报将目标、视觉描述、中英文提示词、参数、算法、参考实现、引擎映射、性能约束、验收条件和许可证组合成文本。简报由本地模板生成，运行链路中的内容来源是作者元数据和代码。[作品格式](../CONTENT.md) · [简报生成](../lib/brief.ts) · [原始验收与性能记录](acceptance.md)

## 4. 服务端、应用程序编程接口和数据层

### 4.1 请求处理和接口

Next.js 服务端运行于 Node.js。`app/api` 定义网址和请求方法，`lib/routes.ts` 组织输入校验、身份确认、业务操作和输出，`lib/db` 实现查询与事务。`lib/http.ts` 统一序列化错误。Zod 校验路径标识、查询参数、注册表单和效果结构。草稿可以逐步填写，正式提交和发布都会重新校验完整内容。

```ts
export const effectsGET = (req: Request) =>
  api(async () => {
    const p = searchSchema.safeParse(params(req));
    if (!p.success) throw queryError(p.error);
    return json(await listEffects(p.data), publicCache);
  });
```

| 接口 | 用途 |
| --- | --- |
| `GET /api/effects`、`GET /api/effects/[slug]`、`GET /api/facets` | 返回已发布作品的分页结果、详情和筛选计数。 |
| `GET /api/effects/[slug]/brief` | 以 `text/markdown; charset=utf-8` 提供作品技术简报。 |
| `GET /api/me` | 返回登录用户、角色和个人投稿数量。 |
| `POST /api/auth/register`、`GET/POST /api/auth/[...nextauth]` | 创建邮箱密码账号，并处理 Auth.js 的登录、退出和会话请求。 |
| `GET/POST /api/submissions`、`GET/PATCH /api/submissions/[id]` | 列出投稿、创建草稿、读取详情和保存修改。 |
| `POST /api/submissions/[id]/submit`、`POST /api/submissions/[id]/withdraw` | 提交审核或撤回符合状态要求的投稿。 |
| `GET /api/review/queue`、`POST /api/review/[id]/claim`、`POST /api/review/[id]/decision`、`POST /api/review/[id]/comments` | 查询队列、领取稿件、作出审核决定和保存评论。 |
| `POST /api/admin/submissions/[id]/publish`、`POST /api/admin/effects/[id]/archive` | 发布经审核的版本，或者对已公开作品执行归档。 |
| `GET /api/admin/users`、`PATCH /api/admin/users/[id]`、`GET /api/admin/audit` | 管理员查询用户、修改角色和查看审计记录。 |
| `POST /api/assets/presign`、`PUT /api/assets/[id]/upload`、`POST /api/assets/[id]/complete`、`GET /api/assets/[id]/file` | 申请上传、传输本地驱动的文件、确认内容和读取已确认媒体。 |

一般错误响应包含 `error.code`、`error.message` 和可选的 `error.details`。常见状态码包括 400 请求格式错误、401 缺少会话、403 权限或归属校验失败、404 资源找不到、409 状态冲突、422 数据不符合约束和 429 请求超过限制。429 响应可带 `Retry-After`，登录协议端点也会返回 Auth.js 自身的响应。通用 JSON 请求读取器将请求体限制为 1,500,000 字节。媒体上传使用单独的二进制请求处理。[完整接口说明](../API.md) · [路由实现](../lib/routes.ts) · [应用错误处理](../lib/http.ts)

### 4.2 PostgreSQL、模式和检索

当前应用通过 Postgres.js 连接生产机回环地址上的 PostgreSQL。Drizzle 将 TypeScript 模式映射到关系表。数据库连接选项设置 `prepare: false` 与 `max: 6`，后者是该驱动实例的最大连接数。当前生产库的应用角色拥有本项目数据库，操作系统中的 PostgreSQL 管理账户用于数据库管理。

```ts
export const client =
  globalDb.atlasSQL ??
  postgres(process.env.DATABASE_URL ?? 'postgres://localhost/shader_atlas', {
    prepare: false,
    max: 6,
  });

export const db = drizzle(client, { schema });
```

| 数据表 | 存储内容 |
| --- | --- |
| `users`、`accounts`、`sessions`、`verification_tokens` | 站内用户、第三方身份关联和 Auth.js 适配器所需结构。当前登录会话采用 JSON Web Token 策略。 |
| `effects`、`effect_versions` | 当前作品及其版本快照。作品用唯一标识定位，版本表用作品编号和版本号联合去重。 |
| `submissions`、`reviews`、`review_comments` | 投稿负载、工作流状态、提交者、审核者、基线版本、决定和讨论。 |
| `assets` | 媒体类型、字节数、创建者、关联投稿或效果、访问地址和文件摘要。 |
| `tags`、`effect_tags` | 标签记录，以及作品和标签的多对多关系。 |
| `audit_log`、`rate_limits` | 审计事件，以及按请求类型、用户或客户端地址划分的频率计数。 |

作品把可过滤的字段保存在独立列中，用二进制 JSON 列保存参数、通道、提示词和性能等结构化内容。检索文本包含标题、摘要、标识、标签、中英文提示词和移植说明。迁移创建了 `tsvector` 生成列和通用倒排索引。搜索组合 `websearch_to_tsquery` 全文匹配、带通配符转义的子串匹配和 `pg_trgm` 相似度匹配。子串匹配可以覆盖连续中文文本。查询使用参数绑定，并按作品家族、运行时、许可证、商用范围、难度和引擎进一步筛选。每页最多 50 条。结果可以按相关度、发布时间或登记的帧时间排序。[连接配置](../lib/db/index.ts) · [数据库模式](../lib/db/schema.ts) · [查询源码](../lib/db/queries.ts) · [数据库迁移](../migrations/0000_odd_red_ghost.sql)

以下是迁移中的索引定义摘录。第一个索引服务于全文查询，第二个索引使用三元组运算符类处理相似度查询。

```sql
CREATE INDEX "effects_search_vector_index"
    ON "effects" USING gin ("search_vector");
CREATE INDEX "effects_trgm_idx"
    ON "effects" USING gin ("search_text" gin_trgm_ops);
```

### 4.3 投稿、审核、发布和归档

作者登录后可以创建、编辑和提交自己的草稿。审核员领取待审核投稿，作者与审核员必须是不同账号。批准前，审核员要通过六项检查。管理员发布已批准的投稿后，投稿保留 `approved` 并记下 `publishedVersion`，公开作品使用独立的 `published` 状态。管理员归档作品时，作品变为 `archived`，发布查询随之排除它。

```mermaid
flowchart LR
    Draft["草稿"] --> Submitted["已提交"]
    Submitted -->|"审核员领取"| Review["审核中"]
    Submitted -->|"作者撤回"| Draft
    Review --> Changes["修改后重提"]
    Changes --> Submitted
    Review --> Approved["已批准"]
    Review --> Rejected["已拒绝"]
    Approved -->|"管理员发布"| Published["作品已发布"]
    Published -->|"管理员下架"| Archived["作品已归档"]
```

领取和发布使用数据库事务与行锁。数据库在同一时间只允许一个事务修改被锁定的记录，后续事务会根据最新状态决定是否允许操作。更新已有作品时，发布流程还要比对投稿的基线版本和作品标识。发布事务同时更新作品、写入版本快照、关联素材、登记发布版本和记录审计事件。下面是发布函数内对当前作品加锁、检查基线的原始摘录。

```ts
const [old] = await tx
  .select()
  .from(effects)
  .where(eq(effects.id, s.effectId))
  .for('update');
if (!old || old.slug !== e.slug || old.version !== s.baseVersion)
  throw conflict('效果已有更新。请基于当前版本重新投稿。');
```

审核通知当前写入服务端日志。审计记录保留操作者、目标、时间和业务元数据。源代码集中实现状态转换与角色门槛。[工作流事务](../lib/db/workflow.ts) · [角色和状态规则](../lib/auth/policy.ts) · [设计决策](../DECISIONS.md)

## 5. 身份认证、权限和安全控制

### 5.1 注册、登录和会话

生产实例开启了邮箱密码登录与自助注册。邮箱去除两端空白后按小写保存，密码长度为 12 至 128 个字符。新账号角色为 `viewer`，邮箱只作为登录标识。当前流程没有发送邮件或验证邮箱控制权的步骤。注册成功后，网页使用 Auth.js 的凭据入口建立会话。项目还提供 GitHub 和 Google 的 OAuth 提供方配置，当前生产接口只返回凭据提供方。

Node.js 的 `crypto` 模块用随机生成的 16 字节盐和 `scrypt` 派生 64 字节的密码值。数据库保存盐与派生值。登录时使用相同的盐重新派生密码，并通过 `timingSafeEqual` 比较长度一致的结果。以下摘录展示注册使用的异步派生函数。

```ts
const derive = promisify(scrypt);

export async function hashPasswordAsync(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = (await derive(password, salt, 64)) as Buffer;
  return salt + ':' + key.toString('hex');
}
```

会话采用 JSON Web Token，Auth.js 通过 Cookie 维护浏览器会话。受保护的业务函数从会话取用户编号，再从数据库读取当前角色。角色修改后的业务授权以数据库值为准。以下摘录展示后端对会话和权限的校验。[认证初始化](../lib/auth/index.ts) · [密码实现](../lib/auth/password.ts) · [注册处理器](<../app/api/auth/register/route.ts>)

```ts
export async function actor(minimum: Role = 'viewer') {
  const session = await auth();
  if (!session?.user?.id)
    throw new Fault(401, 'UNAUTHORIZED', '你需要登录后才能执行该操作。');
  const [u] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, session.user.id));
  if (!u) throw new Fault(401, 'UNAUTHORIZED', '登录会话已失效。请重新登录。');
  if (!hasRole(u.role, minimum)) throw denied();
  return u;
}
```

| 身份 | 对应操作 |
| --- | --- |
| 匿名访客 | 可以浏览已发布内容和公开媒体。 |
| 浏览者与贡献者 | 可以创建投稿、管理自己的草稿及关联素材，并按状态提交或撤回。 |
| 审核员 | 可以进入审核队列、领取他人的稿件，并处理自己领取的稿件。 |
| 管理员 | 可以发布已批准的稿件、归档作品、查询用户、修改角色和查看审计记录。 |

生产部署使用 `ENABLE_CREDENTIALS=false corepack pnpm db:seed` 初始化示例数据。这个命令保留用于归属示例的系统作者，但不给该账号设置可登录密码，也不创建共享密码的测试账号。仓库的本地种子账号机制只用于开发。生产后台的可登录管理员需要单独建立并授权。源码已提供角色管理与审计接口，首位管理员的引导方式仍属于部署管理操作。[种子实现](../scripts/seed.ts) · [角色规则](../lib/auth/policy.ts)

### 5.2 请求保护、速率限制和缓存

普通写入请求检查 `Origin`。如果浏览器提供这个请求头，其值须与当前请求的来源或配置的 `AUTH_URL` 匹配。上传和投稿操作还会检查账号与目标记录的归属。Auth.js 路由处理自己的会话协议。注册请求按客户端地址每分钟限制 5 次，受限的登录入口按客户端地址每分钟限制 10 次。投稿、评论和上传等业务也可按用户编号限制。PostgreSQL 通过一次带冲突更新的插入语句计数，并返回超过上限时所需的等待秒数。[来源校验](../lib/http.ts) · [频率计数](../lib/auth/limit.ts) · [登录接口](<../app/api/auth/[...nextauth]/route.ts>)

`middleware.ts` 为网页请求生成一个随机的一次性值，并将它放进内容安全策略的 `script-src`。Next.js 可使用这一值标记该请求生成的脚本。策略还限制嵌入页面、对象、表单提交等行为。媒体接口自己发送 `X-Content-Type-Options: nosniff`。生产反代将固定的站点名称、HTTPS 和 Cloudflare 提供的客户端地址交给应用。客户端地址用于限流等逻辑，因此该代理信任边界依赖本机回环入口与 Cloudflare 隧道。[内容安全策略](../middleware.ts) · [媒体接口](../lib/assets.ts)

公开列表、详情和筛选接口设置 `s-maxage=60, stale-while-revalidate=300`，技术简报设置 `s-maxage=300`。已确认的媒体使用一年缓存和 `immutable`。业务接口的默认响应及错误响应采用私有缓存策略。发布或归档后，业务层调用 `revalidatePath` 处理 Next.js 路径失效。Cloudflare 的缓存命中和失效分别由其边缘规则决定，响应头中的缓存时长只声明这些资源的缓存语义。[响应头定义](../lib/http.ts) · [缓存失效逻辑](../lib/routes.ts)

## 6. 媒体上传与数据持久化

用户先申请媒体编号与上传地址，再发送文件，最后请求确认。系统将媒体类型、声明字节数、创建者和投稿编号登记进 `assets`。服务器检查类别、文件扩展名、媒体类型、实际大小和常见文件头。接口接受 PNG、JPEG、WebP、MP4 和 WebM。单次申请最多支持 20,000,000 字节，封面还须是最多 300,000 字节的图片。Nginx 的请求体上限 `22m` 为 Web 请求提供外层的体积约束。

本地驱动将文件暂存在 `pending/`。确认后，系统在 `media/` 建立正式文件，并把 SHA-256 摘要写进数据库。读取端点只有在资产登记了摘要后才提供文件。**当前已确认的媒体可以通过其文件地址公开读取。** 公开条件是媒体已确认，文件接口未按关联投稿是否发布再筛一次。作品接口仍只返回已发布的作品。

```ts
const finalKey = (id: string, type: Mime) => 'media/' + id + '.' + types[type];
const stagedKey = (id: string) => 'pending/' + id;
```

生产上传目录为 `/home/chronodrake/apps/shader-atlas-data/uploads`。它与应用代码及 `.next` 构建产物分离。内置示例封面随源码放在 `public/covers`。对象存储模式可以使用 Amazon Simple Storage Service、Cloudflare R2 或其他兼容服务。项目通过 AWS SDK 和时效为 300 秒的签名上传地址接收对象，然后完成校验并写入正式媒体路径。当前生产实例使用本地驱动。文件校验覆盖基本格式和业务约束，完整媒体解码、转码和安全扫描属于额外的处理层。[存储实现](../lib/assets.ts) · [部署说明](../DEPLOY.md)

## 7. 开发、测试和构建

### 7.1 本地开发流程

开发机使用 Docker Compose 启动 PostgreSQL 16。Compose 将容器的数据库端口映射到本机回环地址，并将数据库文件写入命名卷。`pnpm setup:local` 用于首次生成本地环境配置。`pnpm db:migrate` 从 `migrations/` 执行已纳入版本管理的迁移。`pnpm db:seed` 从 `content/seed` 读取效果声明，同时读取 `content/shaders` 和参考文件。网页开发服务默认使用 `http://localhost:3000`。

```bash
pnpm install --frozen-lockfile
pnpm setup:local
docker compose up -d --wait db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

数据库定义变更后，可以用 `pnpm db:generate` 调用 Drizzle Kit 生成迁移，在成品应用数据库的副本或测试库中验证后再执行。冻结锁文件可以让开发机、构建机和生产机解析出同一组依赖。平台对应的二进制依赖应在目标平台重新安装。部署时应排除开发机的 `.env`、`node_modules`、`.next`、上传目录和 macOS 的 `._*` 元数据文件。本次部署曾出现元数据文件被种子脚本当成 JSON、被编译器当成 TypeScript 的情况，清理这些文件后导入和构建通过。[本地开发说明](../README.md) · [迁移入口](../scripts/migrate.ts) · [生产构建配置](../next.config.mjs)

### 7.2 质量验证

| 工具或命令 | 验证范围 |
| --- | --- |
| `pnpm lint` | ESLint 检查 TypeScript、React 和项目源码的静态规则。 |
| `pnpm typecheck` | TypeScript 编译器检查类型关系，命令使用 `--noEmit`。 |
| `pnpm test` | Vitest 验证数据契约、权限规则和运行时相关的单元逻辑。 |
| `pnpm test:e2e` | Playwright 驱动 Chromium，验证注册登录、公开检索、投稿审核发布，以及画布实绘和无 WebGPU 时的降级。应连接独立测试库，因为用例会写入和变更测试记录。 |
| `pnpm build` | Next.js 执行生产打包、静态检查和页面产物生成。 |
| GitHub Actions | 仓库工作流可在推送和拉取请求时运行依赖安装、静态检查、单元测试、生产构建、数据库迁移和种子验证。当前生产发布由 SSH 执行。 |

仓库还提供 `scripts/capture-covers.mjs` 捕获真实画布画面，`scripts/measure-demo.mjs` 用于测量浏览器绘制情况，`scripts/db-evidence.ts` 用于读取测试库证据。历史验收文档包含多个迭代的本地测试结论。旧迭代中的权限描述以当前源码和后续验收条目为准。[单元测试](../tests/unit/contracts.test.ts) · [渲染测试](../tests/e2e/render.spec.ts) · [业务测试](../tests/e2e/workflow.spec.ts) · [持续集成配置](../.github/workflows/ci.yml)

## 8. Ubuntu 生产部署

### 8.1 生产进程与地址

| 组件 | 当前地址或位置 | 生命周期 |
| --- | --- | --- |
| Cloudflare 公网入口 | `https://atlas.chronodrake.net` | Cloudflare 负责域名代理和公网 HTTPS。 |
| Cloudflare 隧道客户端 | Ubuntu 系统服务 `cloudflared.service` | 用户此前配置的隧道继续由 Ubuntu 客户端维持。 |
| Nginx | `127.0.0.1:6549`，站点配置在 `/etc/nginx/sites-available/shader-atlas` | Ubuntu 系统服务，配置由 `sites-enabled` 链接启用。 |
| Next.js | `127.0.0.1:7103`，代码位于 `/home/chronodrake/apps/shader-atlas` | `chronodrake` 的 systemd 用户服务 `shader-atlas.service`。 |
| PostgreSQL | `127.0.0.1:5432`，生产库 `shader_atlas` | Ubuntu 原生 PostgreSQL 18 服务，实例名为 `18/main`。 |
| 用户上传 | `/home/chronodrake/apps/shader-atlas-data/uploads` | 保存于宿主机磁盘。 |
| 机密配置 | `/home/chronodrake/apps/shader-atlas/.env` | 文件权限为 `0600`，由应用账户读取。 |

家庭主机通过 `cloudflared` 主动建立到 Cloudflare 的连接。公网用户连接 Cloudflare 的域名和 HTTPS 端点，Cloudflare 再经隧道转发给现有服务器。站点对应的发布路由使用主机名 `atlas.chronodrake.net`，服务类型选 HTTP，目标填 `127.0.0.1:6549`，路径留空。本机回源段通过回环地址使用 HTTP，访问者一侧继续使用 HTTPS。主机上的 6549、7103 和 5432 均绑定在回环接口。网站无需为这三个端口配置家庭路由器入站转发。

首次发布时，通过 SSH 上传项目源码，在 Ubuntu 上用 Corepack 调用锁定的 pnpm，初始化独立生产库，执行迁移并导入四个内置效果，最后编译和启动应用。本地开发数据库中的测试账号、测试投稿与归档测试记录均留在开发环境。旧 Minecraft 服务已经停止并取消开机启动，世界存档保留。

### 8.2 Nginx 反向代理

以下配置为生产实例实际使用的 Nginx 站点。`Host` 与 `X-Forwarded-Host` 固定为公开域名。`X-Forwarded-Proto` 与 `X-Forwarded-Port` 告诉应用访客使用 HTTPS。`CF-Connecting-IP` 由 Cloudflare 设置，Nginx 将其转成应用读取的客户端地址头。

```nginx
server {
    listen 127.0.0.1:6549;
    server_name atlas.chronodrake.net;

    client_max_body_size 22m;

    location / {
        proxy_pass http://127.0.0.1:7103;
        proxy_http_version 1.1;
        proxy_set_header Host atlas.chronodrake.net;
        proxy_set_header X-Forwarded-Host atlas.chronodrake.net;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Port 443;
        proxy_set_header X-Forwarded-For $http_cf_connecting_ip;
        proxy_set_header X-Real-IP $http_cf_connecting_ip;
    }
}
```

### 8.3 systemd 用户服务

以下服务文件为生产实例实际使用的配置。`%h` 展开为服务账户的主目录。用户服务启动 Next.js 生产服务器，进程异常退出时等待五秒重启。用户实例开启了 linger，所以系统启动后可以运行此服务。

```ini
[Unit]
Description=Shader Atlas
After=network.target

[Service]
WorkingDirectory=%h/apps/shader-atlas
EnvironmentFile=%h/apps/shader-atlas/.env
Environment=NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 7103
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

### 8.4 环境变量

| 变量 | 使用方式 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 连接字符串。生产实例使用独立数据库角色并连接本地数据库。 |
| `AUTH_SECRET` | Auth.js 使用的随机密钥。变更后原有会话可能失效。 |
| `AUTH_URL`、`AUTH_TRUST_HOST` | 生产根地址为 `https://atlas.chronodrake.net`，并信任受控反向代理提供的主机相关头。 |
| `ENABLE_CREDENTIALS`、`ENABLE_EMAIL_REGISTRATION` | 当前实例均为 `true`。可以单独关闭自助注册，同时保留既有用户的邮箱密码登录。 |
| `STORAGE_DRIVER`、`UPLOAD_DIR` | 生产实例使用 `local`，并指定应用目录之外的上传数据路径。 |
| `AUTH_GITHUB_ID`、`AUTH_GITHUB_SECRET`、`AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET` | 配置后可启用第三方 OAuth 登录。提供方登记的回调路径分别为 `/api/auth/callback/github` 和 `/api/auth/callback/google`。 |
| `S3_ENDPOINT`、`S3_REGION`、`S3_BUCKET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`、`S3_PUBLIC_URL` | 对象存储模式的端点、地区、存储桶、认证信息和公共资源根地址。 |
| `SOURCE_REPOSITORY_URL` | 可选。用于控制网页显示的源码链接。 |
| `POSTGRES_PASSWORD`、`SEED_PASSWORD` | 本地 Compose 数据库和开发种子账号使用的参数。 |

生产数据库密码、Auth.js 密钥、Cloudflare 隧道令牌和 SSH 凭据应保存在各自的受控位置。本文的配置摘录只展示结构和非秘密字段。[环境变量模板](../.env.example) · [部署说明](../DEPLOY.md)

## 9. 运维手册

### 9.1 服务状态、日志和验证

下列命令可以从本机连接服务器，然后查看三层服务状态。在 Nginx 回源层用本站主机名发起请求，能够把本机故障与公网入口故障分开定位。`journalctl -f` 持续显示日志，按 `Ctrl+C` 可以退出日志查看。

```bash
ssh home-server

systemctl --user status shader-atlas.service --no-pager
journalctl --user -u shader-atlas.service -n 100 --no-pager
systemctl status nginx cloudflared postgresql@18-main --no-pager
pg_lsclusters
pg_isready -h 127.0.0.1 -p 5432
ss -lnt
free -h
df -h

curl -fsS -H 'Host: atlas.chronodrake.net' http://127.0.0.1:6549/api/effects
curl -fsS https://atlas.chronodrake.net/api/effects
```

本次使用公网 HTTPS 验证了首页、效果列表和 Seascape 技术简报，三者都返回 200，未登录访问 `/api/me` 返回 401。效果列表返回 4 条已发布作品。直接访问 Nginx 的首页、效果详情、登录和注册页面也成功，受保护的管理接口对未登录请求返回 401。检查时应用为 `active`、`enabled`，自动重启次数为 0，应用服务控制组内存约 98 MiB，整机可用内存约 5.2 GiB。资源数值是检查时的快照。

### 9.2 版本更新和回滚

更新时保留生产环境文件、上传目录和数据库。可以在独立发布目录上传源码、安装锁定依赖并完成构建，再切换服务到新目录。当前部署的服务工作目录固定，改用发布目录时需同步检查 `WorkingDirectory`、`EnvironmentFile` 和 `ExecStart`。若沿用现有目录，生产构建会写入 `.next`，应安排维护时间或在单独目录构建，避免旧进程读取到正在替换的构建文件。

1. 记录当前发布版本，备份数据库和上传目录。
2. 上传项目的源文件、依赖锁文件、公共资源和迁移。安装依赖后执行应用构建及现有检查。
3. 对生产库执行已经审核的迁移。尽量让迁移同时兼容前一版和新版程序，以便回滚应用。
4. 切换并重启 `shader-atlas.service`。分别验证应用、Nginx 和公网入口，以及登录与受保护接口。
5. 如果新版本出现问题，将服务切回上一份已构建产物。若数据库发生了不向后兼容的变更，先在独立数据库中测试恢复，再切换数据库连接。业务内容恢复可以从 `effect_versions` 取回旧内容，通过审核发布成新的版本。

```bash
systemctl --user daemon-reload
systemctl --user restart shader-atlas.service
systemctl --user status shader-atlas.service --no-pager

sudo nginx -t
sudo systemctl reload nginx
```

应用更新通常只需重启应用进程。修订 Nginx 配置时先检查语法再重载。变更公网域名时应同步调整 Cloudflare 路由、Nginx 主机名与代理头、`AUTH_URL` 和已启用的 OAuth 回调。用户可在 Cloudflare 控制台管理公网入口。

### 9.3 备份和恢复

数据库与媒体目录需要配套备份。数据库保存媒体编号、路径和摘要，磁盘保存实际内容。可以在暂停投稿和上传的维护窗口中取得同一时间点附近的两份备份。数据库归档使用 `pg_dump` 的自定义格式，媒体归档保存上传目录。示例命令在服务器上执行。备份存放目录默认仅当前账户可访问。

```bash
umask 077
atlas_backup_dir="$(mktemp -d /home/chronodrake/atlas-backup.XXXXXXXX)"
sudo -v
sudo -u postgres pg_dump --format=custom --dbname=shader_atlas \
  > "$atlas_backup_dir/shader-atlas.dump"
tar -C /home/chronodrake/apps/shader-atlas-data \
  -czf "$atlas_backup_dir/shader-atlas-uploads.tar.gz" uploads
pg_restore --list "$atlas_backup_dir/shader-atlas.dump" >/dev/null
tar -tzf "$atlas_backup_dir/shader-atlas-uploads.tar.gz" >/dev/null
```

恢复时先将归档还原到新的数据库与临时媒体目录，并核对扩展、角色和所有权。使用隔离的应用配置验证已发布作品、登录、版本记录和已确认媒体后，再根据维护安排切换。`pg_restore --list` 只能检查归档目录可读。完整恢复测试才可以确认数据库对象和数据都能重建。当前核验确认了生产实例的位置和可访问性，尚未核验是否已有定时备份、异地副本或告警任务。[项目备份说明](../DEPLOY.md)

### 9.4 典型故障定位

| 现象 | 优先检查 |
| --- | --- |
| 域名无法解析 | 查询公开域名解析，确认对应 Cloudflare 隧道路由已经创建并与站点域名一致。 |
| 公网返回 502 | 检查隧道客户端状态，确认 Nginx 正在监听 6549，再检查 Next.js 的 7103 端口和应用日志。 |
| 首页可访问，但列表返回 500 | 检查 PostgreSQL 状态、应用账号的连接权限、数据库迁移以及应用日志。 |
| 登录后回跳到错误地址 | 核对 `AUTH_URL`、Nginx 的主机名和 HTTPS 请求头，以及已启用的 OAuth 应用回调地址。 |
| 上传返回 413 或 422 | 413 优先检查代理的请求体限制。422 查看应用返回的字段错误，核对封面大小、文件格式、实际字节数与上传申请。 |
| 页面正常，画布停留在封面 | 在用户设备上检查 HTTPS、浏览器 WebGPU 支持、硬件加速、着色器编译日志、设备丢失与画质设置。 |
| 下架内容仍可看到 | 先对比源站与公网响应，再检查 Cloudflare 或其他共享缓存是否保留旧响应。媒体采用独立缓存策略。 |

### 9.5 当前运行边界

实际部署为家庭 Ubuntu 单主机，Next.js、PostgreSQL 和本地媒体共享这台机器的磁盘与网络。Cloudflare Tunnel 提供公网入口。开发库和测试库应独立于生产库。项目文档还描述了 Vercel、自托管数据库、托管 PostgreSQL、Cloudflare Workers 与 OpenNext，以及对象存储等部署路径。当前核验的实例运行在 Ubuntu 的 Node.js 进程中，使用系统 PostgreSQL 和本地上传目录。可选 OAuth 和对象存储有源码支持，其第三方生产联调需要相应凭据与真实服务。[项目部署说明](../DEPLOY.md)

## 10. 术语全称

| 术语 | 全称与本文含义 |
| --- | --- |
| API | Application Programming Interface，应用程序编程接口。 |
| CPU 与 GPU | Central Processing Unit 是中央处理器，Graphics Processing Unit 是图形处理器。 |
| WGSL 与 GLSL | WebGPU Shading Language 是 WebGPU 着色语言，OpenGL Shading Language 是 OpenGL 着色语言。 |
| TSL | Three.js Shading Language，是 Three.js 的节点式着色表达语言。 |
| HTTP 与 HTTPS | Hypertext Transfer Protocol 是超文本传输协议，Hypertext Transfer Protocol Secure 是通过传输层安全协议保护的超文本传输协议。 |
| DNS 与 SSH | Domain Name System 是域名系统，Secure Shell 是用于加密远程管理的协议。 |
| JSON、JSONB 与 JWT | JavaScript Object Notation 是数据交换格式。PostgreSQL 的 `jsonb` 以二进制结构存储此类数据。JSON Web Token 是 Auth.js 当前使用的会话令牌格式。 |
| ORM 与 GIN | Object-Relational Mapping 是对象关系映射，Generalized Inverted Index 是 PostgreSQL 的通用倒排索引。 |
| CSP 与 CORS | Content Security Policy 是内容安全策略，Cross-Origin Resource Sharing 是跨源资源共享。前者用于约束页面加载资源，后者用于配置浏览器是否可以跨源访问资源。 |
| OAuth | OAuth 是第三方授权标准，项目通过 Auth.js 接入 GitHub 和 Google 提供方。 |
| SHA-256 | Secure Hash Algorithm 256，是生成 256 位摘要的算法。项目使用它记录文件内容的摘要。 |

