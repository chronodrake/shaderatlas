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
  let art = atlas.uAmplitude.x;
  var slope = vec2f(0);
  for (var i = 0; i < 3; i++) {
    let k = f32(i);
    let center = vec2f(0.5 * sin(k * 2.8), 0.34 * cos(k * 4.0));
    let ray = p - center;
    let radius = length(ray);
    let phase = 33.0 * radius - 4.5 * t + k;
    slope += ray / max(0.014, radius) * cos(phase) * exp(-3.8 * radius) * art;
  }
  let normal = normalize(vec3f(slope * 5.0, 1.0));
  let fresnel = pow(1.0 - max(0.0, dot(normal, normalize(vec3f(0.6, -0.1, 0.6)))), 2.7);
  let gloss = pow(max(0.0, dot(normal, normalize(vec3f(-0.42, -0.31, 0.9)))), 30.0);
  let tiles = 0.87 + 0.13 * hash(floor((p + slope * 0.15) * 12.0));
  let water = vec3f(0.022, 0.22, 0.28) * tiles;
  return vec4f(film(mix(water, vec3f(0.42, 0.69, 0.92), fresnel) + gloss * vec3f(0.87, 0.78, 0.62) * 0.35), 1);
}
