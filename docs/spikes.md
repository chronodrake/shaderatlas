# 实测技术记录

- Chromium 1223 缓存版本在 Apple Silicon macOS 上返回 WebGPU adapter。浏览器实际显示了体积云、流体、Slime。封面从运行时画布导出为 960×540 WebP。
- Slime 采用 Three.js r180 的 WebGPURenderer 和 TSL 材质。场景绘制到 RenderTarget，再呈现到画布。光照是写入节点的方向光与包裹光，环境和接触影用于验证遮挡与透明。
- 原生管线用 Chromium 的 WGSL 编译器验证了 Image 单 pass 和 A、B、C、D、Image 反馈图。流体的 B 使用 pass 内压力迭代，帧间采样规则由测试覆盖。
- GLSL 参考用 `glslangValidator -S frag` 校验，Slime 顶点版用 `glslangValidator -l -S vert -DVERTEX content/shaders/slime.glsl` 校验。参考版和运行逻辑分别验证。
- RTX 3060 与目标集显的 1080p 数据仍需在目标机器测量。种子卡显示有条件的帧时间预算。浏览器的 CPU 提交耗时、帧间隔与可用的 GPU 时间单独显示。Apple M4 在 1920×1080 高档下观测的 GPU 时间中位数为云 30.47 ms、流体 2.26 ms、Slime 4.96 ms。云使用二维打包噪声、共享向光积分和 GPU 提交上限。
- Edge、Safari 和 Firefox 的硬件驱动组合仍需覆盖。端到端测试模拟 WebGPU 不可用，并验证封面和复制操作。

