# 新增效果

在投稿页新建草稿。标识用数字、小写字母和连字符。发布后保留原标识。填写视觉描述、两种语言的提示词、负面词、至少两个变体、可观察的验收条件和三种引擎的适配说明。记录许可证、作者、来源及参考 GPU、分辨率、质量档和帧时间的测试条件。预算须使用 budget 类型。

## 全屏

每个 WGSL 文件定义 `fn shade(uv: vec2f) -> vec4f`。运行时拼接 `runtime/fullscreen/shader.ts` 中的统一入口。UV 原点位于左上角。参数写在 `atlas.<uniform>`，向量取 xy 或 xyz，颜色取 rgb。系统字段如下。

| 字段 | 内容 |
|---|---|
| `atlas.frameInfo` | Pass 的宽、高、时间秒数与帧步长秒数。 |
| `atlas.mouseInfo` | 指针的归一化 X、Y 与本帧归一化位移。 |
| `atlas.drawInfo` | 帧号、按下标记、质量缩放与指针活动标记。 |
| `atlasNoise` | 32³ 周期噪声格点以含边缘的 272×136 R8 二维纹理打包。 |
| `channel0…channel3` | 2D 纹理，用 `atlasSampler` 采样。 |

按 A、B、C、D、Image 执行。还没执行或读自身的 pass 读取历史图，已执行的读当前图。通道可以留空，也可以设置显式的 `history: true`。Image 使用页面画布尺寸，Buffer 支持 viewport 或固定尺寸。固定尺寸按质量档按比例变化，调整时保留重采样的历史。只有 `iterations` 大于 1 的 pass 会在内部迭代中把自身通道重定向到上一次迭代。

## 场景

目前内置场景为 `slime`。仓库的材质和场景入口在 `runtime/scene`。扩展时应注册新的场景类型、运行器与参数映射，并提供 GLSL 或 TSL 参考。投稿中的参考文件用于展示和移植。

## 种子文件

编辑 `content/seed/*.json` 与 `content/shaders/`。种子脚本读取 `wgslFile`、`glslFile` 及 `scene.codeFile`，把源文本保存进数据库。封面放 `public/covers/`，采用 16:9 WebP，单张小于 300 KB。已有数据库运行 `pnpm db:seed` 更新种子。运行服务后可用 `node scripts/capture-covers.mjs` 获取真实画布封面，该脚本需要 Playwright Chromium 与 cwebp。

发布前用浏览器预览并调节关键参数。请验证代码、出处、参数、性能条件、引擎说明和许可证，再由独立审核员走检查清单。



## 从源码投稿

在「投稿」的「基本信息」或「代码与资源」中选择 .wgsl、.glsl、.frag、.fs 或 .fsh 文件。你也可以展开「粘贴源码」，选择语言并读取文本。系统读取源码后，可选择「手动填写」或「AI 填写投稿」。单个文件最多 48,000 字符。WGSL 须提供 fn shade(uv: vec2f) -> vec4f。手动上传 GLSL 会填入参考代码。AI 可以尝试移植独立的单 pass GLSL。

在「视觉与参数」可点击「分析坐标」。每条绑定用 axis 指向坐标，并用 param 指向已有的标量参数键。inverse 为 true 时，增大参数值会降低美学坐标值。

在「代码与资源」可从当前全屏效果生成 WebGPU 封面，也可以上传封面。提交前请预览效果，并核对生成的代码、移植说明、署名与授权。
