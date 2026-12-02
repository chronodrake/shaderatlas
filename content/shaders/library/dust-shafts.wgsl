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
  let art = atlas.uDustDensity.x;
  let ray = normalize(vec3f(p.x, -p.y, 1.0));
  var light = vec3f(0.021, 0.031, 0.052);
  var transmittance = 1.0;
  for (var i = 0; i < 28; i++) {
    let z = 0.21 + f32(i) * 0.135;
    let pos = ray * z;
    let window = pos.xy + vec2f(pos.z * 0.31, pos.z * 0.2) - vec2f(0.16, 0.27);
    let frame = max(abs(window.x) - 0.34, abs(window.y) - 0.48);
    let pane = 1.0 - smoothstep(-0.025, 0.028, frame);
    let crossbar = smoothstep(0.018, 0.049, abs(window.x)) * smoothstep(0.026, 0.052, abs(window.y));
    let dust = noise(pos.xy * 135.0 + vec2f(pos.z * 46.8, t * 1.3));
    let density = (0.24 * noise(pos.xy * 5.2 + vec2f(t * 0.19)) + pow(dust, 18.0)) * art;
    let alpha = 1.0 - exp(-density * 0.135);
    light += vec3f(1.6, 0.91, 0.45) * alpha * pane * crossbar * transmittance;
    transmittance *= 1.0 - alpha;
  }
  return vec4f(film(light), 1);
}
