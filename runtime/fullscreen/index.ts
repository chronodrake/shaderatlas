import type { Pass } from '@/lib/validation/effect';
import {
  qualityScale,
  rgb,
  type Quality,
  type Runtime,
  type RuntimeEffect,
  type Values,
} from '../types';
import { ordered, sourceFor, type PassId } from './graph';
import { header, vertex } from './shader';
import { gpuTimer } from './timing';
import { resampler } from './resample';
import { noiseAtlas } from './noise';
interface Pair {
  current: GPUTexture;
  history: GPUTexture;
  width: number;
  height: number;
}
interface Layer {
  config: Pass;
  pipeline: GPURenderPipeline;
  uniform: GPUBuffer;
  pair?: Pair;
  iterate?: GPUTexture;
}
const usage = () =>
  GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
function draw(
  encoder: GPUCommandEncoder,
  target: GPUTexture,
  pipeline: GPURenderPipeline,
  group: GPUBindGroup,
  timestampWrites?: GPURenderPassTimestampWrites,
) {
  const command = encoder.beginRenderPass({
    timestampWrites,
    colorAttachments: [
      {
        view: target.createView(),
        loadOp: 'clear',
        storeOp: 'store',
        clearValue: [0, 0, 0, 0],
      },
    ],
  });
  command.setPipeline(pipeline);
  command.setBindGroup(0, group);
  command.draw(3);
  command.end();
}
export async function createRuntime(
  canvas: HTMLCanvasElement,
  effect: RuntimeEffect,
  onError: (error: string) => void,
): Promise<Runtime> {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter)
    throw Error('浏览器找不到可用的 WebGPU 设备。请检查浏览器的硬件加速设置。');
  const device = await adapter.requestDevice({
    requiredFeatures: adapter.features.has('timestamp-query')
      ? ['timestamp-query']
      : [],
  });
  const timer = gpuTimer(device);
  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    device.destroy();
    throw Error('浏览器无法创建 WebGPU 画布。请重新打开页面。');
  }
  const display = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format: display, alphaMode: 'opaque' });
  let disposed = false;
  device.addEventListener('uncapturederror', (e) => {
    if (!disposed) onError(e.error.message);
  });
  void device.lost.then((info) => {
    if (!disposed)
      onError(info.message || 'WebGPU 设备已断开。请重新加载页面。');
  });
  const layers = new Map<PassId, Layer>();
  const fallback = device.createTexture({
    size: [1, 1],
    format: 'rgba8unorm',
    usage: usage(),
  });
  const sampler = device.createSampler({
    minFilter: 'linear',
    magFilter: 'linear',
  });
  const resample = resampler(device, sampler);
  const noise = noiseAtlas(device);
  const layerLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.FRAGMENT,
        buffer: { type: 'uniform' },
      },
      {
        binding: 1,
        visibility: GPUShaderStage.FRAGMENT,
        sampler: { type: 'filtering' },
      },
      ...[2, 3, 4, 5, 6].map((binding) => ({
        binding,
        visibility: GPUShaderStage.FRAGMENT,
        texture: { sampleType: 'float' as const },
      })),
    ],
  });
  const layout = device.createPipelineLayout({
    bindGroupLayouts: [layerLayout],
  });
  const prologue = header(effect.params);
  let present: GPURenderPipeline;
  try {
    for (const config of ordered(effect.passes ?? [])) {
      device.pushErrorScope('validation');
      const module = device.createShaderModule({
        label: config.id,
        code: prologue + config.wgsl,
      });
      const [info, validation] = await Promise.all([
        module.getCompilationInfo(),
        device.popErrorScope(),
      ]);
      const errors = info.messages.filter((m) => m.type === 'error');
      if (errors.length) {
        const prefix = prologue.split('\n').length - 1;
        throw Error(
          errors
            .map(
              (e) =>
                config.id +
                ' · ' +
                (e.lineNum > prefix
                  ? '第 ' + (e.lineNum - prefix) + ' 行'
                  : '运行时接口') +
                ' · ' +
                e.message,
            )
            .join('\n'),
        );
      }
      if (validation) throw Error(config.id + ' · ' + validation.message);
      const pipeline = await device.createRenderPipelineAsync({
        layout,
        vertex: { module, entryPoint: 'atlasVertex' },
        fragment: {
          module,
          entryPoint: 'atlasFragment',
          targets: [{ format: config.format }],
        },
      });
      const uniform = device.createBuffer({
        size: 16 * (3 + effect.params.length),
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      layers.set(config.id, { config, pipeline, uniform });
    }
    const module = device.createShaderModule({
      code:
        vertex +
        `
   @group(0) @binding(0) var sourceImage: texture_2d<f32>;
   @fragment fn displayImage(@builtin(position) p:vec4f)->@location(0) vec4f {
     return vec4f(textureLoad(sourceImage, vec2i(p.xy), 0).rgb, 1);
   }`,
    });
    present = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'atlasVertex' },
      fragment: {
        module,
        entryPoint: 'displayImage',
        targets: [{ format: display }],
      },
    });
  } catch (e) {
    disposed = true;
    ctx.unconfigure();
    device.destroy();
    throw e;
  }
  const finalLayer = layers.get('Image');
  if (!finalLayer) {
    disposed = true;
    ctx.unconfigure();
    device.destroy();
    throw Error('全屏效果缺少 Image pass。');
  }
  const image: Layer = finalLayer;
  let frame = 0,
    width = 0,
    height = 0,
    level: Quality = 'medium';
  let mx = 0,
    my = 0,
    dx = 0,
    dy = 0,
    down = false,
    hasPointer = false;
  function texture(w: number, h: number, format: GPUTextureFormat) {
    return device.createTexture({ size: [w, h], format, usage: usage() });
  }
  function clear(texture: GPUTexture, encoder: GPUCommandEncoder) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: texture.createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: [0, 0, 0, 0],
        },
      ],
    });
    pass.end();
  }
  function resize(w: number, h: number, quality: Quality) {
    level = quality;
    const cap = Math.min(2048, device.limits.maxTextureDimension2D);
    const scale = Math.min(qualityScale[quality], cap / Math.max(w, h));
    width = Math.max(1, Math.round(w * scale));
    height = Math.max(1, Math.round(h * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    let transfer: GPUCommandEncoder | undefined;
    const retired: GPUTexture[] = [];
    const bufferScale = { low: 0.5, medium: 0.75, high: 1 }[quality];
    for (const layer of layers.values()) {
      const { id, size, format, iterations } = layer.config;
      const fixed =
        size === 'viewport' ? 0 : Math.max(16, Math.round(size * bufferScale));
      const w = id === 'Image' || !fixed ? width : fixed,
        h = id === 'Image' || !fixed ? height : fixed;
      if (layer.pair?.width === w && layer.pair.height === h) continue;
      const previous = layer.pair;
      layer.iterate?.destroy();
      layer.pair = {
        width: w,
        height: h,
        current: texture(w, h, format),
        history: texture(w, h, format),
      };
      if (previous) {
        if (id !== 'Image' || layers.size > 1) {
          transfer ??= device.createCommandEncoder();
          resample(previous.history, layer.pair.history, transfer);
        }
        retired.push(previous.current, previous.history);
      }
      if ((iterations ?? 1) > 1) layer.iterate = texture(w, h, format);
    }
    if (transfer) device.queue.submit([transfer.finish()]);
    for (const t of retired) t.destroy();
  }
  let inFlight = 0;
  function render(time: number, delta: number, values: Values) {
    if (disposed || !image.pair) return;
    const encoder = device.createCommandEncoder();
    const measure = frame % 12 === 0 && timer?.available() ? timer : null;
    let first = true;
    const iterationsByQuality = { low: 20, medium: 25, high: 30 };
    for (const layer of layers.values()) {
      const { pair, config, pipeline, uniform } = layer;
      if (!pair) continue;
      const data = new Float32Array(4 * (3 + effect.params.length));
      data.set([pair.width, pair.height, time, delta], 0);
      data.set([mx, my, dx, dy], 4);
      data.set(
        [frame, down ? 1 : 0, qualityScale[level], hasPointer ? 1 : 0],
        8,
      );
      effect.params.forEach((param, i) => {
        const v = values[param.key] ?? param.default;
        data.set(
          typeof v === 'number' ? [v] : typeof v === 'string' ? rgb(v) : v,
          12 + i * 4,
        );
      });
      device.queue.writeBuffer(uniform, 0, data);
      let output = pair.current;
      let iterationInput = pair.history;
      const iterations = layer.iterate
        ? Math.min(config.iterations ?? 1, iterationsByQuality[level])
        : 1;
      for (let i = 0; i < iterations; i++) {
        const bound = [0, 1, 2, 3].map((slot) => {
          const source = sourceFor(config, slot);
          if (!source) return fallback;
          if (layer.iterate && source.id === config.id) return iterationInput;
          return (
            layers.get(source.id)?.pair?.[
              source.history ? 'history' : 'current'
            ] ?? fallback
          );
        });
        const group = device.createBindGroup({
          layout: layerLayout,
          entries: [
            { binding: 0, resource: { buffer: uniform } },
            { binding: 1, resource: sampler },
            { binding: 6, resource: noise },
            ...bound.map((t, i) => ({
              binding: i + 2,
              resource: t.createView(),
            })),
          ],
        });
        output =
          layer.iterate && (iterations - i) % 2 === 0
            ? layer.iterate
            : pair.current;
        draw(
          encoder,
          output,
          pipeline,
          group,
          first ? measure?.start : undefined,
        );
        first = false;
        iterationInput = output;
      }
    }
    const group = device.createBindGroup({
      layout: present.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: image.pair.current.createView() }],
    });
    draw(encoder, ctx!.getCurrentTexture(), present, group, measure?.end);
    measure?.resolve(encoder);
    device.queue.submit([encoder.finish()]);
    measure?.read();
    inFlight++;
    void device.queue
      .onSubmittedWorkDone()
      .catch(() => undefined)
      .finally(() => {
        inFlight--;
      });
    for (const { pair } of layers.values())
      if (pair) [pair.current, pair.history] = [pair.history, pair.current];
    frame++;
    dx = 0;
    dy = 0;
  }
  return {
    resize,
    render,
    busy: () => inFlight >= 2,
    gpuTime: () => timer?.latest(),
    pointer(x, y, pressed) {
      if (hasPointer) {
        dx += x - mx;
        dy += y - my;
      }
      mx = x;
      my = y;
      down = pressed;
      hasPointer = true;
    },
    reset() {
      const encoder = device.createCommandEncoder();
      for (const { pair, iterate } of layers.values()) {
        if (pair) {
          clear(pair.current, encoder);
          clear(pair.history, encoder);
        }
        if (iterate) clear(iterate, encoder);
      }
      device.queue.submit([encoder.finish()]);
      frame = 0;
      dx = 0;
      dy = 0;
      hasPointer = false;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      ctx.unconfigure();
      device.destroy();
    },
  };
}
