// Port of the user-supplied orbiting terrain shader.
fn hash(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}

fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = smoothstep(vec2f(0.0), vec2f(1.0), fract(p));
  return mix(
    mix(hash(i), hash(i + vec2f(1.0, 0.0)), f.x),
    mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0)), f.x),
    f.y,
  );
}

fn rotate(p: vec2f, angle: f32) -> vec2f {
  let s = sin(angle);
  let c = cos(angle);
  return vec2f(c * p.x + s * p.y, -s * p.x + c * p.y);
}

fn fbm(p: vec2f) -> f32 {
  let p1 = rotate(p, 0.6) * 2.03;
  let p2 = rotate(p1, 0.9) * 2.01;
  let p3 = rotate(p2, 1.2) * 1.97;
  let p4 = rotate(p3, 0.4) * 2.02;
  return noise(p) * 0.5 + noise(p1) * 0.25 + noise(p2) * 0.1 +
    noise(p3) * 0.028125 + noise(p4) * 0.006875;
}

fn terrain(p: vec2f) -> f32 {
  let n = fbm(p * 0.55);
  let h = fbm(p * 0.08) + 0.35 * fbm(p * 0.22) - 0.12 * n * n + 0.06 * fbm(p * 1.3);
  return mix(h, smoothstep(0.0, 1.0, h) * 0.75 + h * 0.25, 0.35) * 26.0 - 10.0;
}

fn normal(p: vec3f) -> vec3f {
  let epsilon = 0.004;
  let h = terrain(p.xz);
  return normalize(vec3f(h - terrain(p.xz + vec2f(epsilon, 0.0)), epsilon,
    h - terrain(p.xz + vec2f(0.0, epsilon))));
}

const SUN = vec3f(0.5698, 0.4558, 0.6838);

fn sky(ray: vec3f, time: f32) -> vec3f {
  var color = mix(vec3f(0.62, 0.76, 0.90), vec3f(0.88, 0.92, 0.97),
    pow(max(ray.y + 0.1, 0.0), 0.55));
  color += vec3f(1.0, 0.9, 0.75) * pow(max(dot(ray, SUN), 0.0), 10.0) * 0.1;
  color = mix(color, vec3f(0.95, 0.97, 1.0), pow(max(ray.y, 0.0), 0.35) * 0.15);
  if (ray.y > 0.02) {
    let uv = ray.xz / max(ray.y, 0.01) * 0.35 + vec2f(time * 0.12, 0.0);
    let clouds = smoothstep(0.30, 0.65, fbm(uv * 1.4));
    color = mix(color, vec3f(1.0), clouds * 0.95);
  }
  return color;
}

fn shade(uv: vec2f) -> vec4f {
  let aspect = atlas.frameInfo.x / atlas.frameInfo.y;
  let point = (uv - 0.5) * vec2f(aspect, -1.0);
  let time = atlas.frameInfo.z * atlas.uSpeed.x;
  let angle = time * 0.012;
  let origin = vec3f(sin(angle) * 80.0, 22.0, cos(angle) * 80.0);
  let forward = normalize(vec3f(0.0, 4.0, 0.0) - origin);
  let right = normalize(cross(vec3f(0.0, 1.0, 0.0), forward));
  let up = cross(forward, right);
  let ray = normalize(forward + right * point.x + up * point.y);
  let background = sky(ray, time);
  var color = background;
  var distance = 0.0;
  let steps = u32(mix(48.0, 110.0, atlas.drawInfo.z));
  for (var i = 0u; i < steps && distance < 320.0; i++) {
    let p = origin + ray * distance;
    let h = terrain(p.xz);
    let surface = (p.y - h) * 0.7;
    if (surface < 0.002) {
      let n = normal(p);
      let diffuse = smoothstep(-0.1, 1.0, max(dot(n, SUN), 0.0));
      let snowline = atlas.uSnowline.x;
      let snowHigh = smoothstep(6.0, 13.0, h - snowline);
      let snowMid = smoothstep(2.0, 7.0, h - snowline);
      let rock = mix(vec3f(0.55, 0.48, 0.42), vec3f(0.38, 0.34, 0.30), fbm(p.xz * 0.45));
      let snow = mix(vec3f(0.97, 0.98, 1.0), vec3f(0.86, 0.90, 0.96), fbm(p.xz * 0.6) * 0.25);
      let material = mix(mix(rock, snow, snowMid), snow, snowHigh * 0.6);
      let light = mix(vec3f(0.72, 0.78, 0.88), vec3f(1.0), diffuse) * (diffuse * 0.7 + 0.4);
      color = material * light + vec3f(1.0, 0.92, 0.78) * diffuse * 0.1;
      color *= 0.55 + 0.45 * smoothstep(-4.0, 2.0, h);
      color = mix(color, background, (1.0 - exp(-distance * 0.025)) * 0.42);
      color += pow(max(dot(reflect(-SUN, n), -ray), 0.0), 18.0) * 0.12 * snowHigh;
      break;
    }
    distance += surface * 0.78;
  }
  color = pow(color, vec3f(0.9));
  color /= 1.0 + color * 0.12;
  let haze = pow(max(ray.y + 0.15, 0.0), 0.4) * 0.08;
  return vec4f(mix(color, vec3f(0.94, 0.96, 1.0), haze), 1.0);
}
