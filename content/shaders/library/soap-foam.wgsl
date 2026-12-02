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
  let art = atlas.uFilmGlow.x;
  let q = p * 16.0 + vec2f(0.22 * t, -0.12 * t);
  let i = floor(q);
  let f = fract(q);
  var first = 9.0;
  var second = 9.0;
  var normal = vec2f(0);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let cell = vec2f(f32(x), f32(y));
      let j = vec2f(hash(i + cell), hash(i + cell + 23.3));
      let v = cell + 0.5 + sin(j * 6.283 + t * 0.2) * 0.37 - f;
      let dist = dot(v, v);
      if (dist < first) { second = first; first = dist; normal = v; }
      else { second = min(second, dist); }
    }
  }
  let a = clamp(fwidth(second - first), 0.02, 0.21);
  let edge = 1.0 - smoothstep(0.01, 0.042 + a, second - first);
  let gloss = exp(-12.0 * dot(normal + vec2f(-0.18, -0.24), normal + vec2f(-0.18, -0.24)));
  let body = vec3f(0.045, 0.17, 0.23) * (0.77 + 0.23 * fbm(q * 0.4));
  return vec4f(film(body + vec3f(0.31, 0.62, 0.76) * (edge * art + gloss * 0.14)), 1);
}
