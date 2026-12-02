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
  let art = atlas.uIntensity.x;
  let q = p * 8.5 + vec2f(sin(13.0 * p.y + t), cos(11.0 * p.x - t)) * 0.42;
  let i = floor(q);
  let f = fract(q);
  var d1 = 4.0;
  var d2 = 4.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let cell = vec2f(f32(x), f32(y));
      let rand = vec2f(hash(i + cell), hash(i + cell + 23.6));
      let offset = cell + 0.5 + 0.38 * sin(rand * 6.283 + t * vec2f(0.79, 1.11)) - f;
      let d = dot(offset, offset);
      d2 = min(d2, max(d1, d));
      d1 = min(d1, d);
    }
  }
  let web = exp(-13.0 * (d2 - d1));
  let floorColor = vec3f(0.015, 0.18, 0.25) * (0.7 + 0.3 * fbm(q * 0.45));
  let light = vec3f(0.16, 0.90, 0.84) * web * art;
  return vec4f(film((floorColor + light) * exp(-0.8 * dot(p, p))), 1);
}
