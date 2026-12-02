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
  let art = atlas.uMixing.x;
  let flow = vec2f(p.x * 3.4, p.y * 2.4 - t * 0.29);
  let warp = vec2f(fbm(flow * 2.1 + 3.6), fbm(flow * 2.3 + 12.6)) - 0.45;
  let plume = flow + warp * art * 2.8;
  let fiber = fbm(plume * vec2f(4.2, 1.85) + vec2f(fbm(plume * 7.4) * art, 0));
  let curtain = exp(-abs(p.x + warp.x * art * 0.44) * (1.9 + max(0.0, -p.y * 3.6)));
  let pigment = max(0.0, (fiber + 0.2) * curtain - 0.24) * (0.65 + 0.55 * art);
  let background = mix(vec3f(0.82, 0.92, 0.98), vec3f(0.45, 0.66, 0.79), dot(p, p) * 0.6);
  let color = background * exp(-vec3f(5.9, 3.7, 1.6) * pigment);
  return vec4f(clamp(color, vec3f(0), vec3f(1)), 1);
}
