fn film(color: vec3f) -> vec3f {
  let x = max(color, vec3f(0));
  return sqrt(clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0), vec3f(1)));
}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * vec2f(atlas.frameInfo.x / atlas.frameInfo.y, 1.0);
  let t = atlas.frameInfo.z * atlas.uSpeed.x;
  let art = atlas.uGridGlow.x;
  let rayDepth = max(p.y + 0.04, 0.001);
  let q = vec2f(p.x, 0.64) / rayDepth * 1.25;
  let gridDistance = abs(fract(q - 0.5) - 0.5);
  let width = clamp(fwidth(q) * 1.4, vec2f(0.008), vec2f(0.48));
  let ink = 1.0 - smoothstep(width * 0.1, width, gridDistance);
  let ground = smoothstep(0.0, 0.19, p.y + 0.04);
  let pulse = exp(-17.0 * abs(fract(q.y * 0.12 - t * 0.28) - 0.5));
  let horizon = exp(-9.0 * abs(p.y + 0.04));
  let color = vec3f(0.018, 0.018, 0.051) + vec3f(0.19, 0.055, 0.26) * horizon
    + vec3f(0.11, 0.21, 0.85) * max(ink.y, ink.x) * ground * art
    + vec3f(0.84, 0.06, 0.43) * pulse * ground * (0.11 + ink.y);
  return vec4f(film(color), 1);
}
