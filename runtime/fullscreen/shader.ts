import type { Param } from '@/lib/validation/effect';
export const vertex = `
@vertex fn atlasVertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let x = f32((i << 1u) & 2u);
  let y = f32(i & 2u);
  return vec4f(x * 2.0 - 1.0, 1.0 - y * 2.0, 0, 1);
}`;
export function header(params: Param[]) {
  return `struct AtlasUniforms {
  frameInfo: vec4f,
  mouseInfo: vec4f,
  drawInfo: vec4f,
${params.map((p) => '  ' + p.uniform + ': vec4f,').join('\n')}
}
@group(0) @binding(0) var<uniform> atlas: AtlasUniforms;
@group(0) @binding(1) var atlasSampler: sampler;
@group(0) @binding(2) var channel0: texture_2d<f32>;
@group(0) @binding(3) var channel1: texture_2d<f32>;
@group(0) @binding(4) var channel2: texture_2d<f32>;
@group(0) @binding(5) var channel3: texture_2d<f32>;
@group(0) @binding(6) var atlasNoise: texture_2d<f32>;
${vertex}
@fragment fn atlasFragment(@builtin(position) p:vec4f)->@location(0) vec4f {
 return shade(p.xy / atlas.frameInfo.xy);
}
`;
}
