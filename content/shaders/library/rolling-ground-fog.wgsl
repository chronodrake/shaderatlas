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
  let art = atlas.uFogDensity.x;
  let ray = normalize(vec3f(p.x, -p.y - 0.08, 1.0));
  let depth = select(13.0, min(13.0, 0.78 / max(0.005, -ray.y)), ray.y < 0.0);
  let sky = mix(vec3f(0.13, 0.16, 0.28), vec3f(0.92, 0.52, 0.36), exp(-8.0 * abs(ray.y)));
  let ground = vec3f(0.025, 0.031, 0.063) * (0.5 + noise(ray.xz * depth) * 0.5);
  let background = select(sky, ground, depth < 12.99);
  var color = vec3f(0);
  var transmittance = 1.0;
  for (var i = 0; i < 32; i++) {
    let dist = depth * (f32(i) + 0.5) / 32.0;
    let pos = vec3f(0, 0.78, 0) + ray * dist;
    let fogNoise = fbm(pos.xz * 0.92 + vec2f(-t * 0.54, t * 0.11));
    let density = art * exp(-max(pos.y, 0.0) * 3.3) * smoothstep(0.18, 0.73, fogNoise);
    let alpha = 1.0 - exp(-density * depth / 32.0);
    color += transmittance * alpha * mix(vec3f(0.25, 0.22, 0.42), vec3f(0.79, 0.51, 0.48), clamp(ray.x * 0.9 + 0.45, 0.0, 1.0));
    transmittance *= 1.0 - alpha;
  }
  return vec4f(film(color + background * transmittance), 1);
}
