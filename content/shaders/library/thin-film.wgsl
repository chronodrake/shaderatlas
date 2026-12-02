fn film(color: vec3f) -> vec3f {
  let x = max(color, vec3f(0));
  return sqrt(clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0), vec3f(1)));
}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * vec2f(atlas.frameInfo.x / atlas.frameInfo.y, 1.0);
  let t = atlas.frameInfo.z * atlas.uSpeed.x;
  let art = atlas.uThickness.x;
  let st = p * vec2f(1.55, 2.0);
  let r = length(st);
  let surface = sqrt(max(0.001, 1.0 - r * r));
  let ridge = sin(st.y * 7.4 + 0.23 * sin(t * 0.65)) * cos(st.x * 3.2 - t * 0.55);
  let phase = art * (0.52 + surface + ridge * 0.21) * 21.0;
  let rgb = 0.5 + 0.5 * cos(phase * vec3f(0.79, 1.0, 1.22) + vec3f(0.2, 0.6, 1.1));
  let edge = pow(1.0 - surface, 2.0);
  let tint = rgb * (0.21 + edge * 0.68) + vec3f(0.06, 0.075, 0.11);
  let mask = 1.0 - smoothstep(0.95, 1.0, r);
  return vec4f(film(mix(vec3f(0.009, 0.014, 0.035), tint, mask)), 1);
}
