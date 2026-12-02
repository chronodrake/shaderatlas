fn hash(q: vec2f) -> f32 {
  let p = fract(q * vec2f(0.1031, 0.11369));
  return fract(dot(p, p.yx + 19.19) * (p.x + p.y));
}

fn noise(q: vec2f) -> f32 {
  let i = floor(q);
  let f = smoothstep(vec2f(0), vec2f(1), fract(q));
  return mix(mix(hash(i), hash(i + vec2f(1,0)), f.x),
             mix(hash(i + vec2f(0,1)), hash(i + 1.0), f.x), f.y);
}

fn fbm(q: vec2f) -> f32 {
  var p = q;
  var sum = 0.0;
  var scale = 0.52;
  for (var octave = 0; octave < 4; octave++) {
    sum += noise(p) * scale;
    p = mat2x2f(1.68, 1.15, -1.15, 1.68) * p + 3.7;
    scale *= 0.48;
  }
  return sum;
}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * vec2f(atlas.frameInfo.x / atlas.frameInfo.y, 1.0);
  let t = atlas.frameInfo.z * atlas.uSpeed.x;
  let art = atlas.uGranulation.x;
  let paper = 0.92 + noise(p * 260.0) * 0.08;
  let q = p * 3.4;
  let warp = fbm(q * 3.5) - 0.45;
  let stagger = cos(t * 0.25) * 0.065;
  let blue = length((p - vec2f(-0.22, -0.06)) * vec2f(0.93, 1.22)) + 0.47 * warp;
  let ochre = length((p - vec2f(0.27 + stagger, 0.085)) * vec2f(0.68, 1.37)) + 0.43 * (fbm(q * 4.4 + 8.5) - 0.45);
  let spots = noise(q * 49.0) * 0.39 * art;
  let a = (1.0 - smoothstep(0.36, 0.51, blue)) * (0.69 + spots) + exp(-42.0 * abs(blue - 0.49)) * 0.22;
  let b = (1.0 - smoothstep(0.28, 0.43, ochre)) * (0.62 + spots) + exp(-46.0 * abs(ochre - 0.41)) * 0.18;
  let transmittance = exp(-vec3f(2.5, 1.15, 0.38) * a - vec3f(0.24, 0.94, 2.13) * b);
  return vec4f(vec3f(0.97, 0.94, 0.86) * transmittance * paper, 1);
}
