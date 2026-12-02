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
  let art = atlas.uScatter.x;
  let r2 = dot(p * vec2f(1.0, 1.42), p * vec2f(1.0, 1.42));
  let thick = sqrt(max(0.0, 1.0 - r2 * 4.0));
  let n = normalize(vec3f(p * vec2f(2.0, -2.84), thick + 0.01));
  let light = normalize(vec3f(sin(t * 0.64), 0.55, 0.38));
  let lambert = max(dot(n, light), 0.0);
  let scattering = exp(-thick * 2.5) * max(0.0, (dot(n, light) + 0.65)) * art;
  let fine = fbm(p * 115.0);
  let base = vec3f(0.54, 0.215, 0.126) * (0.82 + fine * 0.33);
  let spec = pow(max(dot(n, normalize(light + vec3f(0, 0, 1))), 0.0), 26.0);
  let skin = base * (0.17 + lambert * 0.64) + vec3f(1, 0.13, 0.05) * scattering * 0.57
    + vec3f(0.32, 0.23, 0.18) * spec;
  return vec4f(film(mix(vec3f(0.012, 0.019, 0.028), skin, 1.0 - smoothstep(0.244, 0.25, r2))), 1);
}
