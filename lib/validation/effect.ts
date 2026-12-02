import { z } from 'zod';
import { labels } from '../i18n/zh';
export const roles = ['viewer', 'contributor', 'reviewer', 'admin'] as const;
export const statuses = [
  'draft',
  'submitted',
  'in_review',
  'changes_requested',
  'approved',
  'rejected',
] as const;
export const families = [
  'volumetric',
  'fluid',
  'softbody',
  'material',
  'post',
  'procedural',
] as const;
export const licenses = [
  'CC0-1.0',
  'MIT',
  'Apache-2.0',
  'CC-BY-4.0',
  'CC-BY-NC-SA-3.0',
  'CC-BY-NC-SA-4.0',
  'AUTHOR-GRANT',
  'OTHER',
] as const;
export const difficulties = ['beginner', 'intermediate', 'advanced'] as const;
export const runtimes = ['fullscreen', 'scene'] as const;
export const passIds = ['A', 'B', 'C', 'D', 'Image'] as const;
export const engines = ['unity', 'ue', 'blender'] as const;
export const checks = [
  'license',
  'provenance',
  'shaderCompiles',
  'paramsDocumented',
  'performanceMeasured',
  'engineNotes',
] as const;
const short = z.string().trim().min(1).max(300);
const prose = z.string().trim().min(1).max(8000);
const code = z.string().trim().min(1).max(96000);
const http = z
  .string()
  .url()
  .regex(/^https?:\/\//);
const media = z.union([http, z.string().regex(/^\/(?!\/)[\w/.-]+$/)]);
export const slugSchema = z
  .string()
  .min(1)
  .max(90)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, '标识只允许小写字母、数字和连字符。');
const ident = z
  .string()
  .max(64)
  .regex(/^[A-Za-z][A-Za-z0-9_]*$/);
export const paramSchema = z
  .object({
    key: ident,
    label: short,
    type: z.enum(['float', 'int', 'color', 'vec2', 'vec3']),
    uniform: ident,
    group: short,
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
    default: z.union([z.number(), z.string(), z.array(z.number())]),
  })
  .superRefine((p, c) => {
    const v = p.default;
    const fail = (message: string) =>
      c.addIssue({ code: 'custom', message, path: ['default'] });
    if (p.type === 'color') {
      if (typeof v !== 'string' || !/^#[a-f0-9]{6}$/i.test(v))
        fail('颜色必须使用六位十六进制值。');
      return;
    }
    if (p.min === undefined || p.max === undefined || p.max <= p.min)
      fail('参数上限必须大于下限。');
    if (p.type === 'vec2' || p.type === 'vec3') {
      if (!Array.isArray(v) || v.length !== Number(p.type.slice(3)))
        fail('向量的分量数量必须与类型一致。');
    } else if (
      typeof v !== 'number' ||
      (p.type === 'int' && !Number.isInteger(v))
    )
      fail('默认值必须符合数值类型。');
    for (const n of Array.isArray(v) ? v : [v])
      if (
        typeof n !== 'number' ||
        n < (p.min ?? -Infinity) ||
        n > (p.max ?? Infinity)
      )
        fail('默认值必须在参数范围内。');
  });
export const channelSchema = z.object({
  source: z.union([z.enum(passIds), z.literal('none')]),
  history: z.boolean().optional(),
});
const pass = z.object({
  id: z.enum(passIds),
  kind: z.enum(['buffer', 'image']),
  format: z.enum(['rgba16float', 'rgba8unorm']),
  size: z.union([z.literal('viewport'), z.number().int().min(16).max(2048)]),
  channels: z.array(channelSchema).max(4),
  iterations: z.number().int().min(1).max(40).optional(),
  wgsl: code,
  glsl: code.optional(),
});
const port = z.object({
  pipeline: z.array(short).min(1),
  notes: prose,
  snippet: code.nullable().optional(),
});
export const axisNames = Object.keys(
  labels.axis,
) as (keyof typeof labels.axis)[];
export const axisControlSchema = z.object({
  axis: z.custom<keyof typeof labels.axis>(
    (value) => typeof value === 'string' && Object.hasOwn(labels.axis, value),
    '美学坐标必须使用已定义的轴。',
  ),
  param: ident,
  inverse: z.boolean().optional(),
});
export type AxisControl = z.infer<typeof axisControlSchema>;
export const contentSchema = z.object({
  slug: slugSchema,
  title: short,
  family: z.enum(families),
  summary: short,
  runtime: z.enum(runtimes),
  difficulty: z.enum(difficulties),
  license: z.enum(licenses),
  commercialUse: z.boolean(),
  sourceUrl: http.nullable(),
  attribution: prose,
  coverUrl: media,
  videoUrl: media.nullable().optional(),
  tags: z.array(slugSchema).max(24),
  visual: z.object({
    short,
    long: prose,
    traits: z.array(short),
    aestheticAxes: z.record(z.number().min(-2).max(2)),
    axisControls: z.array(axisControlSchema).max(axisNames.length).optional(),
  }),
  prompts: z.object({
    zh: prose,
    en: prose,
    negative: prose,
    variants: z.array(short).min(2),
  }),
  params: z.array(paramSchema).min(1).max(32),
  passes: z.array(pass).max(5).optional().nullable(),
  scene: z
    .object({ kind: z.literal('slime'), code, glsl: code })
    .nullable()
    .optional(),
  pseudocode: prose,
  ports: z.object({ unity: port, ue: port, blender: port }),
  perf: z.object({
    gpu: short,
    resolution: short,
    quality: z.enum(['low', 'medium', 'high']),
    frameMs: z.number().positive(),
    notes: prose,
    kind: z.enum(['measured', 'budget']),
    observation: z
      .object({
        gpu: short,
        resolution: short,
        quality: z.enum(['low', 'medium', 'high']),
        gpuMs: z.number().positive(),
        notes: prose,
      })
      .optional(),
  }),
  goal: prose,
  acceptance: z.array(short).min(1),
  aiBrief: z.string().trim().min(1).max(20000).optional(),
});
export const effectSchema = contentSchema.superRefine((e, c) => {
  const fail = (path: string, message: string) =>
    c.addIssue({ code: 'custom', path: [path], message });
  if (
    !['OTHER', 'AUTHOR-GRANT'].includes(e.license) &&
    e.commercialUse === e.license.includes('-NC-')
  )
    fail('commercialUse', '商用选项必须与许可证一致。');
  const controls = e.visual.axisControls ?? [];
  if (
    new Set(controls.map((control) => control.axis)).size !== controls.length ||
    controls.some(
      ({ axis, param }) =>
        !Object.hasOwn(e.visual.aestheticAxes, axis) ||
        !e.params.some(
          (p) => p.key === param && (p.type === 'float' || p.type === 'int'),
        ),
    )
  )
    fail('visual.axisControls', '每个美学轴须唯一，并绑定已有的数值参数。');
  const ps = e.passes ?? [],
    ids = ps.map((p) => p.id);
  if (
    (e.runtime === 'fullscreen' && (!ids.includes('Image') || e.scene)) ||
    (e.runtime === 'scene' && (!e.scene || ps.length))
  )
    fail('runtime', '全屏效果需要 Image pass，场景效果需要场景定义。');
  if (
    new Set(ids).size !== ids.length ||
    ps.some(
      (p) =>
        p.channels.some(
          (ch) => ch.source !== 'none' && !ids.includes(ch.source),
        ) || (p.kind === 'image') !== (p.id === 'Image'),
    )
  )
    fail('passes', '每个 pass 必须唯一，且通道必须指向已有的 pass。');
  if (
    new Set(e.params.map((p) => p.key)).size !== e.params.length ||
    new Set(e.params.map((p) => p.uniform)).size !== e.params.length
  )
    fail('params', '参数键和 uniform 名称必须唯一。');
});
export type Effect = z.infer<typeof effectSchema>;
export type Param = Effect['params'][number];
export type Pass = NonNullable<Effect['passes']>[number];
export type Role = (typeof roles)[number];
export type Status = (typeof statuses)[number];
export type Actor = {
  id: string;
  name: string | null;
  email: string;
  role: Role;
};
