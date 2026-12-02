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
  let art = atlas.uSheen.x;
  let q = p * 38.0;
  let cell = floor(q);
  let f = fract(q) - 0.5;
  let warpOnTop = (i32(cell.x + cell.y) & 1) == 0;
  let across = select(f.y, f.x, warpOnTop);
  let along = select(f.x, f.y, warpOnTop);
  let body = sqrt(max(0.002, 1.0 - 3.85 * across * across));
  let filaments = noise(vec2f(across * 32.0 + hash(cell) * 3.0, along * 5.0));
  let warp = vec3f(0.035, 0.105, 0.24);
  let weft = vec3f(0.07, 0.27, 0.30);
  let base = select(weft, warp, warpOnTop) * body * (0.73 + 0.42 * filaments);
  let beam = exp(-5.0 * pow(p.x + p.y * 0.45 - cos(t * 0.59) * 0.32, 2.0));
  let light = vec3f(0.31, 0.47, 0.61) * pow(body, 3.2) * beam * art;
  return vec4f(film(base + light), 1);
}
