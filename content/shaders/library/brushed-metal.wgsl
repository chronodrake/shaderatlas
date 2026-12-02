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
  let art = atlas.uReflectivity.x;
  let brushed = noise(vec2f(p.x * 9.0, p.y * 580.0));
  let grain = noise(p * vec2f(75.0, 740.0));
  let bend = p.x + p.y * 0.33 - sin(t * 0.45) * 0.45;
  let spec = exp(-25.0 * bend * bend) * (0.63 + 0.37 * brushed);
  let rim = exp(-4.0 * abs(bend + 0.48));
  let color = vec3f(0.07, 0.095, 0.125) * (0.65 + 0.35 * grain)
    + art * (vec3f(0.85, 1.0, 1.16) * spec + vec3f(0.10, 0.14, 0.22) * rim);
  return vec4f(film(color * (1.0 - 0.45 * length(p))), 1);
}
