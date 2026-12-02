fn film(color: vec3f) -> vec3f {
  let x = max(color, vec3f(0));
  return sqrt(clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0), vec3f(1)));
}

fn shade(uv: vec2f) -> vec4f {
  let p = (uv - 0.5) * vec2f(atlas.frameInfo.x / atlas.frameInfo.y, 1.0);
  let t = atlas.frameInfo.z * atlas.uSpeed.x;
  let art = atlas.uDispersion.x;
  let radial = p * dot(p, p) * art * 0.29;
  var color = vec3f(0);
  for (var channel = 0u; channel < 3u; channel++) {
    let q = p + radial * (f32(channel) - 1.0);
    let radius = max(abs(q.x) * 0.84 + abs(q.y) * 0.53, abs(q.y));
    let ring = exp(-180.0 * abs(radius - 0.29 - 0.038 * sin(t)));
    let outer = exp(-100.0 * abs(radius - 0.4 + 0.02 * sin(t)));
    let line = exp(-66.0 * abs(sin(18.0 * q.x + 5.0 * q.y))) * exp(-4.0 * radius);
    color[channel] = 0.025 + ring + outer * 0.66 + line * 0.52;
  }
  return vec4f(film(color), 1);
}
