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
  let art = atlas.uLineWeight.x;
  let q = p * 5.2 + vec2f(t * 0.14, -t * 0.036);
  let h = fbm(q) * 2.2 + 0.2 * noise(q + 9.1);
  let layer = h * 12.5;
  let a = clamp(fwidth(layer), 0.006, 0.25);
  let nearest = abs(fract(layer + 0.5) - 0.5);
  let ink = 1.0 - smoothstep(a * art, a * (0.55 + art), nearest);
  let major = (1.0 - smoothstep(a * 0.18, a * 0.68, abs(fract(layer / 5.0 + 0.5) - 0.5)));
  let paper = mix(vec3f(0.32, 0.48, 0.37), vec3f(0.82, 0.87, 0.69), smoothstep(0.39, 1.68, h));
  return vec4f(mix(paper, vec3f(0.055, 0.23, 0.20), min(0.85, max(ink * 0.47, major * 0.85))), 1);
}
