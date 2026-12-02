# Shader Atlas

Shader Atlas 是技术美术和游戏团队的 WebGPU 效果工作台。库中有 27 个效果，包含体积云、二维流体、Slime 凝胶球、Seascape、雪山地形和常用材质、体积与屏幕空间效果。效果页提供交互参数、可下载源码、提示词、引擎移植说明和 Markdown AI brief。投稿经独立审核后由管理员发布。

## 本地启动

准备 Node.js 22、pnpm 10、Docker Desktop 或 Docker Engine，以及支持 WebGPU 的桌面 Chromium。Docker Desktop 使用默认设置即可。首次启动时等引擎就绪。

```sh
pnpm install --frozen-lockfile
pnpm setup:local
docker compose up -d --wait db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

打开 [http://localhost:3000](http://localhost:3000)。如果修改域名或端口，要同步修改 `AUTH_URL`。项目会自动创建本地 `.env` 并生成密钥。已有 `.env` 时跳过 `pnpm setup:local`。本机 5432 若已被占用，可同步更改 Compose 映射与 `DATABASE_URL`。

当 Docker Hub 超时时，可以从 Docker Official Images 的 Google 缓存取得同名镜像。以下命令只在当前机器添加镜像标签。

```sh
docker pull mirror.gcr.io/library/postgres:16-alpine
docker tag mirror.gcr.io/library/postgres:16-alpine postgres:16-alpine
docker compose up -d --wait db
```

### 本地账号

用户可在「登录」页打开「注册账号」，输入邮箱和至少 12 个字符的密码。注册后系统直接登录，账号默认为浏览者。管理员可在后台调整角色。邮箱只用作登录标识，无需配置邮件服务。现有数据库可运行 `pnpm db:seed` 导入各新增效果。

四个种子账号共用本机 `.env` 中的 `SEED_PASSWORD`。修改该值后重新运行 `pnpm db:seed` 可更新密码。

| 账号 | 角色 |
|---|---|
| `contributor@shader-atlas.test` | 贡献者 |
| `reviewer@shader-atlas.test` | 审核员 |
| `admin@shader-atlas.test` | 系统管理员 |
| `viewer@shader-atlas.test` | 浏览者 |

所有已登录账号都可以在投稿页创建草稿、上传素材并提交审核。使用独立浏览器会话切换审核员和管理员，可体验领取、审核、发布与下架。

## 环境变量

所有变量的示例在 [.env.example](.env.example)。`DATABASE_URL` 连接 Postgres。`POSTGRES_PASSWORD` 用于 Compose 新建本地卷。`AUTH_SECRET` 签发会话。`AUTH_URL` 是站点根地址。`AUTH_TRUST_HOST` 用于受信任的反向代理。`ENABLE_CREDENTIALS=true` 启用邮箱密码登录。把 `ENABLE_EMAIL_REGISTRATION` 设为 `false` 可关闭新账号注册，同时保留已有账号的邮箱登录。`SEED_PASSWORD` 供种子脚本读取。

GitHub 和 Google 分别通过 `AUTH_GITHUB_ID/SECRET`、`AUTH_GOOGLE_ID/SECRET` 启用。对应回调路径为 `/api/auth/callback/github` 和 `/api/auth/callback/google`。设置 `SOURCE_REPOSITORY_URL` 可将页脚源码链接指向远程仓库。

`STORAGE_DRIVER=local` 将媒体存到 `UPLOAD_DIR`。S3 或 R2 使用 `STORAGE_DRIVER=s3` 和 `S3_*` 变量。通知默认输出到服务端控制台。

## DeepSeek 投稿辅助

在项目本地 `.env` 配置 `DEEPSEEK_API_KEY` 并重启服务。模型默认用 `deepseek-flash`，可通过 `DEEPSEEK_MODEL` 改用 DeepSeek 账号支持的模型。部署时在服务器环境配置相同变量。

登录后打开「投稿」，上传 `.wgsl`、`.glsl` 或 `.frag` 文件，选择「手动填写」或「AI 填写投稿」。AI 会填写说明、参数、移植建议、美学坐标和适用的参数绑定。支持 WebGPU 的浏览器会尝试渲染并保存封面。在「视觉与参数」也能单独分析坐标。在「许可证与提交」核对署名和授权，再预览或提交审核。

## 验证与构建

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

运行生产构建后可用 `pnpm start`。迁移由 `pnpm db:migrate` 执行。数据库模式变化后用 `pnpm db:generate` 生成迁移并审阅 SQL。

端到端测试针对已经启动的本地服务。请使用本地测试数据库和种子账号。测试会新建、发布和归档测试投稿，并恢复临时更改的用户角色。

```sh
pnpm exec playwright install chromium
pnpm test:e2e
ATLAS_UI_SCREENSHOTS=1 pnpm test:e2e
ATLAS_TEST_DEEPSEEK=1 pnpm test:e2e tests/e2e/shader-assist.spec.ts
```

`TEST_BASE_URL` 可指定服务地址。`PLAYWRIGHT_EXECUTABLE_PATH` 可使用已有 Chromium。WebGPU 测试在 adapter 不可用时跳过，降级测试仍运行。实测记录和逐项验收见 [docs/acceptance.md](docs/acceptance.md)。优化后的三个视口截图位于 [docs/screenshots/ui-polish](docs/screenshots/ui-polish/)。

## 内容和部署

新增效果见 [CONTENT.md](CONTENT.md)。接口及差异见 [API.md](API.md)。自定行为见 [DECISIONS.md](DECISIONS.md)。生产环境、备份、回滚见 [DEPLOY.md](DEPLOY.md)。

## 已知限制

- AI 可适配独立的单 pass GLSL 和 WGSL 片元着色器。依赖外部纹理、多 pass 或自定义运行时的效果需要手动配置。美学坐标由源码推断。缺少对应数值参数的轴用于描述。
- 新增效果的帧时间预算为设计目标。跨显卡实测需在目标设备分别进行。
- 雪山地形沿用所提供的 GLSL 设计并移植为 WGSL。当前授权范围待确认，商用标记为关闭。

- Seascape 的原作、WGSL 改编和封面采用 CC BY-NC-SA 3.0，限非商用。原作者为 Alexander Alekseev（TDM）。
- 种子同时记录目标预算和 Apple M4 观测。体积云在 Apple M4 上的高档 GPU 时间中位数为 30.47 ms。RTX 3060、目标集显和不同浏览器仍需单独复测。
- 场景投稿使用现有的 Slime 材质和可调参数。新的场景运行方式需在仓库中注册。
- 当前 S3 驱动和 OAuth 通过环境变量配置。未用外部生产账号或对象存储进行联调。
- 上传检查媒体签名、大小和扩展名。部署侧可接入完整媒体扫描。审核通知写入本机控制台。
- 种子提供实拍封面。可选循环录屏未随种子交付。移动端提供浏览、搜索、播放和复制。

