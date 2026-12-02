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
  let art = atlas.uRefraction.x;
  let q = vec2f(p.x * 12.0, p.y * 8.0);
  let column = floor(q.x);
  let drift = hash(vec2f(column, 3.0));
  let row = q.y - t * (0.8 + drift * 0.7) + drift * 4.0;
  let stagger = hash(vec2f(column, floor(row)));
  let local = vec2f((fract(q.x) - 0.5 - (stagger - 0.5) * 0.4) * 2.8, (fract(row) - 0.5) * 1.75);
  let drop = exp(-18.0 * dot(local, local));
  let tail = exp(-95.0 * local.x * local.x) * smoothstep(-0.88, -0.18, local.y) * (1.0 - smoothstep(-0.18, 0.04, local.y));
  let bend = p - local * (drop * 0.17 + tail * 0.05) * art;
  var lights = vec3f(0.012, 0.025, 0.075);
  for (var i = 0; i < 12; i++) {
    let seed = f32(i);
    let center = vec2f(hash(vec2f(seed, 1.0)) * 1.8 - 0.9, hash(vec2f(seed, 7.0)) - 0.45);
    let delta = bend - center;
    let color = mix(vec3f(0.09, 0.31, 0.78), vec3f(0.97, 0.28, 0.07), hash(vec2f(seed, 3.0)));
    lights += color * exp(-dot(delta, delta) * (42.0 + seed * 4.0)) * 0.56;
  }
  return vec4f(film(lights * (0.9 - 0.35 * tail) + vec3f(0.27, 0.5, 0.65) * drop * art * 0.14), 1);
}
