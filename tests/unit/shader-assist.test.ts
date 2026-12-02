import { afterEach, describe, expect, it, vi } from 'vitest';
import { assist } from '../../lib/ai/shader-assist';
import { axisParamValue, axisValue } from '../../lib/shader-import';
import { axisNames, type Param } from '../../lib/validation/effect';

const param: Param = {
  key: 'glow',
  uniform: 'uGlow',
  label: '光晕',
  group: 'light',
  type: 'float',
  min: 0,
  max: 4,
  step: 0.01,
  default: 1,
};
const source =
  'fn shade(uv: vec2f) -> vec4f { return vec4f(uv, atlas.uGlow.x, 1); }';
const aestheticAxes = Object.fromEntries(axisNames.map((axis) => [axis, 0.5]));
const controls = [
  { axis: 'lowHighKey', param: 'glow' },
  { axis: 'matteMirror', param: 'invented' },
];
const port = { pipeline: ['Example'], notes: '使用视口坐标。' };

function response(content: unknown) {
  return Response.json({
    choices: [{ message: { content: JSON.stringify(content) } }],
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('着色器投稿辅助', () => {
  it('原样保留 WGSL 算法，连接真实 uniform，并补齐可用的调色参数', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'testing');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        response({
          title: '示例',
          slug: 'demo',
          summary: 'UV 可视化。',
          family: 'procedural',
          difficulty: 'beginner',
          tags: ['uv'],
          visual: { short: '显示 UV。', long: '画面显示 UV。', traits: [] },
          prompts: {
            zh: '画面显示 UV。',
            en: 'Show UV.',
            negative: '避免闪烁。',
            variants: ['水平。', '垂直。'],
          },
          pseudocode: '着色器读取 UV。',
          ports: {
            unity: port,
            unreal: { ...port, notes: [port.notes] },
            blender: port,
          },
          goal: '效果显示 UV。',
          acceptance: ['颜色随 UV 变化。'],
          params: [param],
          aestheticAxes,
          controls,
        }),
      ),
    );
    const result = await assist({ mode: 'fill', language: 'wgsl', source });
    expect(result).toMatchObject({
      patch: {
        params: expect.arrayContaining([
          param,
          expect.objectContaining({ key: 'atlasWarmth' }),
        ]),
        visual: {
          aestheticAxes,
          axisControls: [
            { axis: 'lowHighKey', param: 'glow' },
            { axis: 'monoColor', param: 'atlasSaturation' },
            { axis: 'coldWarm', param: 'atlasWarmth' },
          ],
        },
        passes: [
          expect.objectContaining({
            wgsl: expect.stringContaining(
              'return vec4f(uv, atlas.uGlow.x, 1);',
            ),
          }),
        ],
      },
    });
  });

  it('只分析坐标时忽略不存在的参数，拒绝越界坐标', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'testing');
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(response({ aestheticAxes, controls }))
        .mockResolvedValueOnce(
          response({
            aestheticAxes: { ...aestheticAxes, coldWarm: 3 },
            controls,
          }),
        ),
    );
    const input = {
      mode: 'axes' as const,
      description: '',
      sources: [source],
      params: [param],
    };
    await expect(assist(input)).resolves.toEqual({
      aestheticAxes,
      axisControls: [controls[0]],
    });
    await expect(assist(input)).rejects.toMatchObject({
      status: 502,
      code: 'AI_OUTPUT',
    });
  });

  it('把原始坐标固定在默认画面，支持双向映射和反向绑定', () => {
    expect(axisValue(1, param, 0.5)).toBe(0.5);
    expect(axisParamValue(0.5, param, 0.5)).toBe(1);
    expect(axisParamValue(-2, param, 0.5)).toBe(0);
    expect(axisParamValue(2, param, 0.5)).toBe(4);
    expect(axisParamValue(-2, param, 0.5, true)).toBe(4);
    expect(axisValue(0, param, 0.5, true)).toBe(2);
  });
});
