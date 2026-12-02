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
  let art = atlas.uRelief.x;
  let depth = 1.0 / max(0.06, p.y + 0.16);
  let q = vec2f(p.x * depth, depth * 0.54);
  let phase = 2.9 * q.y + q.x * 1.4 + fbm(q * 0.81) * 4.2;
  let hills = sin(phase);
  let slope = clamp(cos(phase) * art, -1.0, 1.0);
  let fine = 0.5 + 0.5 * sin(phase * 10.4 + noise(q * 8.0) * 2.0 - 0.5 * t);
  let ripples = mix(0.86, 1.0, fine * exp(-depth * 0.08));
  let sand = mix(vec3f(0.36, 0.11, 0.05), vec3f(1.03, 0.58, 0.235), 0.45 + 0.48 * slope) * ripples;
  let sky = mix(vec3f(0.62, 0.34, 0.25), vec3f(0.95, 0.69, 0.44), exp(-2.7 * abs(p.y + 0.17)));
  let silhouette = smoothstep(-0.18, -0.155, p.y + 0.036 * hills * art);
  return vec4f(film(mix(sky, mix(sand, sky, 1.0 - exp(-depth * 0.13)), silhouette)), 1);
}
