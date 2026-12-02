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
  let art = atlas.uEmission.x;
  let st = uv * vec2f(640, 360);
  let star = select(0.0, pow(hash(floor(st)), 18.0), hash(floor(st) + 30.0) > 0.982);
  var color = mix(vec3f(0.013, 0.027, 0.084), vec3f(0.031, 0.072, 0.12), uv.y) + star * 0.52;
  var transmittance = 1.0;
  for (var i = 0; i < 15; i++) {
    let z = f32(i) / 14.0;
    let x = p.x * (2.0 + z) + z * 0.72;
    let wav = sin(x * 5.0 + z * 5.2 - t * 0.55) * 0.082 + noise(vec2f(x * 4.0, z + t * 0.17)) * 0.14;
    let high = p.y - (wav - 0.03 + z * 0.14);
    let strip = smoothstep(0.04, 0.0 + 0.05, high + 0.04);
    let profile = exp(-20.0 * abs(high)) + exp(-6.5 * abs(high + 0.12)) * 0.39;
    let density = profile * (0.2 + 0.8 * noise(vec2f(x * 17.0, z * 5.0 - t * 0.3))) * (0.85 + strip * 0.15);
    let alpha = density * 0.14;
    let aurora = mix(vec3f(0.45, 0.15, 0.9), vec3f(0.04, 0.91, 0.55), smoothstep(-0.23, 0.05, high));
    color += aurora * alpha * transmittance * art;
    transmittance *= 1.0 - alpha;
  }
  return vec4f(film(color), 1);
}
