# Shader Atlas v0.1.0 验收记录

验收日期为 2026-11-26。运行环境为 macOS Apple M4、Chromium、Next.js 15.5.29 与 Docker Desktop 中的 PostgreSQL 16.16。

| 07 检查项 | 结果 | 可复现证据 |
|---|---|---|
| 工程与空库 | 通过 | `docker compose up -d --wait db` 返回 Healthy。空库 `pnpm db:migrate` 完成。重复种子前后均为 3 个发布效果、3 个版本、4 个用户、11 个标签与 11 条关联。执行 `pnpm exec tsx scripts/db-evidence.ts` 读取实际库。 |
| 依赖与静态检查 | 通过 | `pnpm install --frozen-lockfile`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。Vitest 的 5 项测试通过。生产构建的 Playwright 共 8 项通过，用时 16.0 秒。 |
| 站点 | 通过 | 首页、效果库、三个效果、登录、投稿、审核、后台、许可证说明均由生产构建提供。移动端用 390×844 视口测试搜索、打开和复制。 |
| 数据与 API | 通过 | Playwright 查询三种 slug、中文标题、标签、引擎词、组合筛选、分页、排序、facets 与 brief。Postgres 中有 `pg_trgm` 扩展和 11 个效果表索引。 |
| 错误和限流 | 通过 | 用例覆盖 200、400、401、403、404、409、422、429；限流检查 `Retry-After`。生产构建带 CSP nonce。 |
| 登录与权限 | 通过 | 浏览者投稿被拒，贡献者审核被拒，审核员管理用户被拒，自审被拒。会话可刷新和退出。角色变更后原会话即时失去对应授权。 |
| 投稿与审核 | 通过 | 浏览器创建草稿、重新打开、上传并确认 WebP、预览、提交、撤回和重提。审核员领取、检查清单、发表评论和批准。另有退回、重新提交和拒绝用例。 |
| 发布与下架 | 通过 | 管理员发布后验证公开 API 与版本号。投稿保持 approved。下架后公开页面与 API 均返回 404。审计包含发布、下架和角色变更。 |
| 体积云 | 已实绘 | Chromium 编译并绘制 WGSL。改变云量后画面变化。截图可见层积、逆光和地平线雾。64 次主步进和 6 次向光采样保持在高档。 |
| 二维流体 | 已实绘 | Chromium 绘制 A、B、C、D、Image。指针路径注入速度与颜色。质量变化重采样历史，B 在每帧执行 20–30 次 Jacobi。 |
| Slime | 已实绘 | Three.js WebGPURenderer 显示凝胶球。测试改变厚度，截图可见边光、冷色透光、高光和接触影。实现包含 OrbitControls 与 TSL 顶点扰动。 |
| 降级与诊断 | 通过 | 测试模拟无 WebGPU，确认封面和复制。通过投稿预览编译错误 WGSL，确认作者源第 2 行与可复制日志。 |
| 源码与 brief | 通过 | 三个页面验证复制代码、提示词和当前 brief。GLSL fragment 及 Slime vertex 通过 glslangValidator。 |
| 文案与视觉 | 通过 | 用下方命令扫描 `app/`、`components/`；无命中。人工抽查截图里的可见动作、状态提示、表单标签与暗色布局。 |
| 本地与对象存储 | 本地通过 | 端到端测试覆盖本地预签、PUT、确认、公开图片和提交归属。S3 兼容接入已实现，真实 S3 或 R2 的签名与 CORS 仍需联调。 |
| 部署与外部服务 | 待联调 | 本地生产构建通过。Vercel、Cloudflare、真实 OAuth 和生产 CDN 的缓存命中与清除仍需部署验证。 |
| 目标 GPU 性能 | 部分通过 | 数据包含 Apple M4 观测和目标预算。体积云单独复测的 GPU 时间中位数为 30.47 ms，单次最高为 41.67 ms。RTX 3060 与目标集成显卡尚未测。 |

## 画布实测

在 Apple M4、Chromium、1920×1080、质量高、默认参数下单独运行生产构建，预热后读取三次 GPU 时间，以中位数记录。GPU 时间为运行时 timestamp query，浏览器帧间隔另行显示。

| 效果 | GPU 时间 | 条件 |
|---|---:|---|
| 体积云 | 30.47 ms | 64 次主步进，每次光积分 6 点，邻近样点共用积分。 |
| 二维流体 | 2.26 ms | 512×512 速度网格、1024×1024 染料、30 次压力迭代。 |
| Slime | 4.96 ms | 约 24,320 个球体三角形，以及场景目标和合成。 |

可在站点启动后运行 `node scripts/measure-demo.mjs` 重测。实测样本较少，浏览器版本、温度和后台负载均会影响结果。

## 截图

- [首页](screenshots/home.png)
- [体积云](screenshots/volumetric-cloud.png)
- [二维流体](screenshots/fluid-2d.png)
- [Slime 凝胶球](screenshots/slime-gel.png)
- [投稿表单](screenshots/submit-edit.png)
- [已提交投稿](screenshots/submit.png)
- [审核](screenshots/review.png)
- [WebGPU 降级](screenshots/webgpu-fallback.png)
- [编译错误](screenshots/shader-error.png)

```sh
rg -n --glob '*.tsx' '强大|丝滑|一站式|赋能|下一代|重新定义|无缝|极致|开启|探索|发现|欢迎来到|让我们一起|了解更多|阅读更多|查看详情|开始使用|立即体验|进入|Oops|——|AI 驱动|智能生成' app components
```

返回码为 1，输出为空。界面中的许可说明、测试条件和危险操作后果保留。


## 前端界面优化

本轮在 Apple M4 的 Chromium 上使用生产构建和独立的本地 Postgres 测试库。空库迁移与种子导入完成。编译、lint、类型检查、5 项单元测试和 9 项 Playwright 测试通过。Playwright 用时 20.7 秒，三个 WebGPU 实绘用例均运行。

| 检查项 | 证据 |
|---|---|
| 全局样式 | 三个视口使用统一的深色表面、薄荷色强调、系统字体和 64px 导航。键盘测试验证复制按钮具有 2px 焦点环。 |
| 首页和效果库 | 首页显示中档实时预览和三张种子效果封面。测试确认首页隐藏帧时间与渲染尺寸。效果库测试覆盖键盘搜索、保留查询的排序与移除条件。 |
| 效果详情 | 测试验证三个效果的画布实绘、帧时间、参数或指针响应，以及无 WebGPU 时的封面降级。复制反馈维持按钮和工具栏的边界，按钮在 1.5 秒后复位，浮层在 3 秒后消失。方向键和 End 可切换标签页。 |
| 投稿 | 浏览器从空白四步表单填写内容，保存并重开草稿，再上传封面、预览、提交、撤回和重提。参数、坐标和通道使用高级折叠区。投稿入口和默认字符提示的检索没有命中。 |
| 审核和后台 | 测试完成领取、核对清单、评论、批准、发布和下架。审核预览默认折叠并可展开。截图展示桌面队列和手机选择框，以及后台章节导航和状态胶囊。 |
| 390px 视口 | 截图脚本在七个页面上均检查 `document.documentElement.scrollWidth === 390`。宽表格和源码保留局部滚动。 |
| 界面文案 | 重新执行上面的禁用词扫描，输出为空。抽查截图和表单标签、许可与性能说明、危险操作确认。 |

以下 21 张截图来自生产构建。详情页以体积云为例，三种效果均在浏览器中验证。

| 页面 | 1440 × 900 | 1024 × 768 | 390 × 844 |
|---|---|---|---|
| 首页 | [截图](screenshots/ui-polish/home-1440x900.png) | [截图](screenshots/ui-polish/home-1024x768.png) | [截图](screenshots/ui-polish/home-390x844.png) |
| 效果库 | [截图](screenshots/ui-polish/effects-1440x900.png) | [截图](screenshots/ui-polish/effects-1024x768.png) | [截图](screenshots/ui-polish/effects-390x844.png) |
| 效果详情 | [截图](screenshots/ui-polish/detail-1440x900.png) | [截图](screenshots/ui-polish/detail-1024x768.png) | [截图](screenshots/ui-polish/detail-390x844.png) |
| 投稿 | [截图](screenshots/ui-polish/submit-1440x900.png) | [截图](screenshots/ui-polish/submit-1024x768.png) | [截图](screenshots/ui-polish/submit-390x844.png) |
| 审核 | [截图](screenshots/ui-polish/review-1440x900.png) | [截图](screenshots/ui-polish/review-1024x768.png) | [截图](screenshots/ui-polish/review-390x844.png) |
| 后台 | [截图](screenshots/ui-polish/admin-1440x900.png) | [截图](screenshots/ui-polish/admin-1024x768.png) | [截图](screenshots/ui-polish/admin-390x844.png) |
| 登录 | [截图](screenshots/ui-polish/login-1440x900.png) | [截图](screenshots/ui-polish/login-1024x768.png) | [截图](screenshots/ui-polish/login-390x844.png) |

## 蓝白界面、Seascape 与邮箱注册

2026-11-30 使用 Chromium 和独立 PostgreSQL 测试库验证。空库迁移完成，种子脚本导入四个效果并可重复执行。lint、类型检查、5 项单元测试、生产构建和 11 项端到端测试通过。

- Seascape 在 WebGPU 中实绘。暂停后修改浪高，帧图像仍随参数变化。原作 GLSL 与 WGSL 改编可在「代码」页查看。详情页、AI brief 与封面标注 CC BY-NC-SA 3.0。Apple M4 在 1920×1080 高档实测三次的 GPU 时间中位数为 14.05 ms。
- 新账号无需邮件验证即可建立会话。浏览器测试覆盖注册、退出、重新登录和浏览者权限。接口测试覆盖无效密码、重复邮箱与保留域名。
- 首页、效果库、Seascape、登录和注册在 390px 宽度下无整页横向滚动。系统启用减少动态效果时，首页卡片停止入场动画。

[桌面首页](screenshots/blue/home.png) · [手机首页](screenshots/blue/home-mobile.png) · [Seascape](screenshots/blue/seascape.png) · [邮箱注册](screenshots/blue/registration.png)

## 登录账号投稿权限

独立 PostgreSQL 测试库的 11 项端到端测试通过。邮箱注册的新账号可以保存草稿。现有浏览者账号可以上传封面、保存、提交、撤回和重新提交。测试也验证了未登录写入返回 401，访问其他作者的投稿或为其上传素材返回 403。

## DeepSeek 投稿辅助与效果库扩充

2026-12-02 在本地 Docker PostgreSQL 与 Microsoft Edge 的 WebGPU 环境验证。空库完成迁移，连续两次播种后仍有 27 个已发布效果。lint、TypeScript 类型检查、9 项单元测试、生产构建和 13 项 Playwright 测试通过。

- 浏览器逐一加载新增的 23 个效果，确认每个页面都有 WebGPU 首帧和可加载封面。暂停雪山演示后，调整美学坐标会改变画面，重置后恢复默认值。
- 使用真实 DeepSeek API 导入独立 GLSL 片元着色器，生成 WGSL、参数和美学坐标，保存从 GPU 画面生成的封面，预览后调节冷暖并比对画面，再提交和撤回投稿。
- 浏览器回归测试覆盖登录、邮箱注册、浏览者投稿、审核批准、管理员发布和下架。禁用词扫描没有匹配。

[效果库](screenshots/shader-library/effects.png) · [雪山地形](screenshots/shader-library/snowy-ridge.png) · [水下焦散](screenshots/shader-library/water-caustics.png) · [极光幕](screenshots/shader-library/volumetric-aurora.png) · [着色器导入](screenshots/shader-library/shader-import.png)
