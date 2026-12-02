fn film(color: vec3f) -> vec3f {
  let x = max(color, vec3f(0));
  return sqrt(clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0), vec3f(1)));
}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * vec2f(atlas.frameInfo.x / atlas.frameInfo.y, 1.0);
  let t = atlas.frameInfo.z * atlas.uSpeed.x;
  let art = atlas.uScanStrength.x;
  let q = p * (1.0 + 0.18 * dot(p, p));
  let box = max(abs(q.x) - 0.74, abs(q.y) - 0.42);
  let mask = 1.0 - smoothstep(-0.013, 0.0, box);
  let fr = sin(q.y * 1000.0 + 4.0 * t);
  let scanline = mix(1.0, 0.69 + 0.31 * fr, art * clamp(1.6 - fwidth(q.y) * 150.0, 0, 1));
  let stripe = u32(floor(uv.x * atlas.frameInfo.x)) % 3u;
  let triad = vec3f(select(0.73, 1.0, stripe == 0u), select(0.73, 1.0, stripe == 1u), select(0.73, 1.0, stripe == 2u));
  let signal = exp(-32.0 * abs(q.y - 0.12 * sin(q.x * 12.0 - t * 3.0) * cos(q.x * 7.0 + t)));
  let sweep = exp(-19.0 * abs(q.y + 0.46 - fract(t * 0.3) * 0.92));
  let grid = (1.0 - smoothstep(0.01, 0.07, abs(fract(q.x * 9.0 + 0.5) - 0.5))) * 0.045;
  let color = vec3f(0.025, 0.19, 0.15) * (0.39 + grid) + vec3f(0.11, 0.85, 0.59) * (signal + 0.13 * sweep);
  return vec4f(film(vec3f(0.005) + color * triad * scanline * mask), 1);
}
