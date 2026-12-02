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
  let art = atlas.uVeinWidth.x;
  let q = p * 4.7;
  let warp = fbm(q * 2.8) + 0.26 * fbm(q * 8.0);
  let vein = abs(sin(q.x + 0.74 * q.y + warp * 6.8));
  let side = abs(sin(q.x * 1.5 - q.y * 1.75 - warp * 4.5));
  let mask = 1.0 - smoothstep(art * 0.21, art, vein);
  let thin = (1.0 - smoothstep(0.025, art * 0.65, side)) * 0.52;
  let stone = mix(vec3f(0.64, 0.77, 0.71), vec3f(0.95, 0.92, 0.82), noise(q * 19.0));
  let mineral = mix(vec3f(0.015, 0.16, 0.14), vec3f(0.17, 0.62, 0.39), fbm(q * 1.4));
  let glow = exp(-3.7 * pow(p.x - 0.45 * sin(t * 0.38) + p.y * 0.55, 2.0)) * 0.095;
  return vec4f(clamp(mix(stone, mineral, max(mask, thin)) + glow, vec3f(0), vec3f(1)), 1);
}
