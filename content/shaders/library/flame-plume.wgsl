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

fn film(color: vec3f) -> vec3f {
  let x = max(color, vec3f(0));
  return sqrt(clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0), vec3f(1)));
}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * vec2f(atlas.frameInfo.x / atlas.frameInfo.y, 1.0);
  let t = atlas.frameInfo.z * atlas.uSpeed.x;
  let art = atlas.uHeat.x;
  let y = clamp(1.0 - uv.y, 0, 1);
  let trail = vec2f(p.x * 5.8, y * 3.8 - t * 2.5);
  let warp = (fbm(trail * 1.3) - 0.42) * y * 0.46;
  let spread = max(0.08, 0.28 - 0.21 * y);
  let shape = exp(-pow((p.x + warp) / spread, 2.0) * 2.1);
  let flow = fbm(trail + vec2f(warp * 9.0, 0.0));
  let heat = max(0.0, shape * (1.30 - y) * art + (flow - 0.42) * 1.23 - 0.22);
  let core = smoothstep(0.02, 0.62, heat);
  let color = vec3f(0.019, 0.009, 0.02) + vec3f(0.91, 0.08, 0.009) * heat * 1.5
    + vec3f(1.0, 0.67, 0.25) * pow(core, 2.5) * 1.4;
  return vec4f(film(color), 1);
}
