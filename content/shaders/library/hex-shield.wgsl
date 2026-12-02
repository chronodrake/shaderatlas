fn film(color: vec3f) -> vec3f {
  let x = max(color, vec3f(0));
  return sqrt(clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0), vec3f(1)));
}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * vec2f(atlas.frameInfo.x / atlas.frameInfo.y, 1.0);
  let t = atlas.frameInfo.z * atlas.uSpeed.x;
  let art = atlas.uEdgeGlow.x;
  let q = p * 15.0;
  let spacing = vec2f(1.0, 1.7320508);
  let a = q - spacing * round(q / spacing);
  let b = q - spacing * (round(q / spacing - 0.5) + 0.5);
  let c = select(b, a, dot(a, a) < dot(b, b));
  let cell = q - c;
  let g = abs(c);
  let radius = max(g.x, dot(g, vec2f(0.5, 0.8660254)));
  let border = smoothstep(0.43, 0.497, radius);
  let wave = exp(-16.0 * abs(length(cell) * 0.17 - fract(t * 0.37) * 2.75));
  let field = exp(-1.2 * length(p * vec2f(0.9, 1.3)));
  let color = vec3f(0.008, 0.03, 0.08) + vec3f(0.035, 0.28, 0.59) * border * field * art
    + vec3f(0.12, 0.78, 1.2) * wave * (border * art + 0.19);
  return vec4f(film(color), 1);
}
