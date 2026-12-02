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
  let art = atlas.uCorrosion.x;
  let q = p * 7.0;
  let n = fbm(q + vec2f(fbm(q + 8.0), fbm(q - 5.0)) * 2.4);
  let patina = smoothstep(0.78 - art, 0.92 - art, n);
  let border = 1.0 - smoothstep(0.0, 0.12, abs(n - (0.86 - art)));
  let warm = vec3f(0.72, 0.23, 0.075) * (0.5 + noise(q * 12.0) * 0.5);
  let oxide = mix(vec3f(0.018, 0.11, 0.09), vec3f(0.055, 0.57, 0.39), fbm(q * 3.0));
  let reflection = exp(-11.0 * pow(p.x - 0.8 * cos(t * 0.48) + p.y * 0.75, 2.0));
  let color = mix(warm + reflection * vec3f(0.82, 0.42, 0.2), oxide, patina) * (1.0 - 0.48 * border);
  return vec4f(film(color), 1);
}
