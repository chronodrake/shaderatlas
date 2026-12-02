import type { AxisControl, Param, Pass } from './validation/effect';

const grade = [
  {
    key: 'atlasExposure',
    uniform: 'uAtlasExposure',
    label: '曝光',
    axis: 'lowHighKey',
  },
  {
    key: 'atlasSaturation',
    uniform: 'uAtlasSaturation',
    label: '饱和度',
    axis: 'monoColor',
  },
  {
    key: 'atlasWarmth',
    uniform: 'uAtlasWarmth',
    label: '冷暖',
    axis: 'coldWarm',
  },
] as const;

export const gradeControls: AxisControl[] = grade.map(({ axis, key }) => ({
  axis,
  param: key,
}));
export const gradeParams: Param[] = grade.map(({ key, uniform, label }) => ({
  key,
  uniform,
  label,
  group: 'color',
  type: 'float',
  default: 0,
  min: -2,
  max: 2,
  step: 0.05,
}));

export const shadeEntry = /\bfn\s+shade\s*\(/;
export function withGrade(wgsl: string) {
  return (
    wgsl.replace(/\bshade\b/g, 'atlasUngradedShade') +
    `
fn shade(uv: vec2f) -> vec4f {
  let source = atlasUngradedShade(uv);
  let luma = dot(source.rgb, vec3f(0.2126, 0.7152, 0.0722));
  let saturation = max(0.0, 1.0 + atlas.uAtlasSaturation.x * 0.5);
  let whiteBalance = exp2(vec3f(0.24, 0.0, -0.24) * atlas.uAtlasWarmth.x);
  let exposure = exp2(atlas.uAtlasExposure.x * 0.5);
  return vec4f(max(vec3f(0.0), mix(vec3f(luma), source.rgb, saturation) * whiteBalance * exposure), source.a);
}
`
  );
}

export function imagePass(wgsl: string, glsl?: string): Pass {
  return {
    id: 'Image',
    kind: 'image',
    size: 'viewport',
    format: 'rgba16float',
    channels: [],
    wgsl,
    glsl,
  };
}

export function axisValue(
  value: number,
  param: Param,
  score: number,
  inverse = false,
) {
  const start = Number(param.default);
  const bounds = inverse ? [param.max!, param.min!] : [param.min!, param.max!];
  if (value === start) return score;
  const side = value > start !== inverse ? 1 : 0;
  const length = bounds[side] - start;
  return length === 0
    ? score
    : score + ((value - start) / length) * ((side ? 2 : -2) - score);
}

export function axisParamValue(
  value: number,
  param: Param,
  score: number,
  inverse = false,
) {
  const start = Number(param.default);
  const target = value >= score !== inverse ? param.max! : param.min!;
  const distance = value >= score ? 2 - score : score + 2;
  const result =
    distance === 0
      ? start
      : start + (Math.abs(value - score) / distance) * (target - start);
  const step = param.step ?? (param.type === 'int' ? 1 : 0.01);
  const min = param.min!;
  return Math.max(
    min,
    Math.min(
      param.max!,
      Number((min + Math.round((result - min) / step) * step).toFixed(8)),
    ),
  );
}
