// Seascape by Alexander Alekseev (TDM), 2014.
// Adapted to WGSL by Shader Atlas. CC BY-NC-SA 3.0 Unported.
// https://creativecommons.org/licenses/by-nc-sa/3.0/

const PI = 3.14159265;
const SEA_BASE = vec3f(0.0, 0.09, 0.18);
const WATER_COLOR = vec3f(0.8, 0.9, 0.6) * 0.6;
const OCTAVE = mat2x2f(vec2f(1.6, 1.2), vec2f(-1.2, 1.6));

fn fromEuler(angle: vec3f) -> mat3x3f {
  let s = sin(angle);
  let c = cos(angle);
  return mat3x3f(
    vec3f(c.x*c.z + s.x*s.y*s.z, c.x*s.y*s.z + c.z*s.x, -c.y*s.z),
    vec3f(-c.y*s.x, c.x*c.y, s.y),
    vec3f(c.z*s.x*s.y + c.x*s.z, s.x*s.z - c.x*c.z*s.y, c.y*c.z)
  );
}

fn hash(point: vec2f) -> f32 {
  return fract(sin(dot(point, vec2f(127.1, 311.7))) * 43758.5453123);
}

fn noise(point: vec2f) -> f32 {
  let base = floor(point);
  let f = fract(point);
  let u = f*f*(3.0 - 2.0*f);
  let a = mix(hash(base), hash(base + vec2f(1, 0)), u.x);
  let b = mix(hash(base + vec2f(0, 1)), hash(base + vec2f(1, 1)), u.x);
  return mix(a, b, u.y) * 2.0 - 1.0;
}

fn skyColor(direction: vec3f) -> vec3f {
  let t = 1.0 - (max(direction.y, 0.0)*0.8 + 0.2)*0.8;
  return vec3f(t*t, t, 0.6 + t*0.4) * 1.1;
}

fn seaOctave(uv: vec2f, choppy: f32) -> f32 {
  let distorted = uv + vec2f(noise(uv));
  let wave = 1.0 - abs(sin(distorted));
  let crests = mix(wave, abs(cos(distorted)), wave);
  return pow(max(1.0 - pow(crests.x * crests.y, 0.65), 0.0), choppy);
}

fn seaMap(point: vec3f, phase: f32, layers: i32) -> f32 {
  var frequency = atlas.uFrequency.x;
  var amplitude = atlas.uHeight.x;
  var choppy = atlas.uChoppy.x;
  var uv = point.xz * vec2f(0.75, 1.0);
  var height = 0.0;
  for (var i = 0; i < layers; i++) {
    let offset = vec2f(phase);
    let crest = seaOctave((uv + offset) * frequency, choppy)
      + seaOctave((uv - offset) * frequency, choppy);
    height += crest * amplitude;
    uv = uv * OCTAVE;
    frequency *= 1.9;
    amplitude *= 0.22;
    choppy = mix(choppy, 1.0, 0.2);
  }
  return point.y - height;
}

fn traceSea(origin: vec3f, ray: vec3f, phase: f32) -> f32 {
  var near = 0.0;
  var far = 1000.0;
  var high = seaMap(origin + ray * far, phase, 3);
  if (high > 0.0) { return far; }
  var low = seaMap(origin, phase, 3);
  if (low <= 0.0) { return near; }
  var middle = near;
  for (var i = 0; i < 32; i++) {
    middle = mix(near, far, low / max(low - high, 1e-6));
    let height = seaMap(origin + ray * middle, phase, 3);
    if (abs(height) < 0.001) { break; }
    if (height < 0.0) {
      far = middle;
      high = height;
    } else {
      near = middle;
      low = height;
    }
  }
  return middle;
}

fn seaNormal(point: vec3f, epsilon: f32, phase: f32) -> vec3f {
  let center = seaMap(point, phase, 5);
  return normalize(vec3f(
    seaMap(point + vec3f(epsilon, 0, 0), phase, 5) - center,
    epsilon,
    seaMap(point + vec3f(0, 0, epsilon), phase, 5) - center
  ));
}

fn seaColor(point: vec3f, normal: vec3f, ray: vec3f, distanceSquared: f32) -> vec3f {
  let light = normalize(vec3f(0, 1, 0.8));
  let fresnel = min(pow(clamp(1.0 - dot(normal, -ray), 0.0, 1.0), 3.0), 0.5);
  let reflected = skyColor(reflect(ray, normal));
  let diffuse = pow(dot(normal, light)*0.4 + 0.6, 80.0);
  let refracted = SEA_BASE + diffuse * WATER_COLOR * 0.12;
  let attenuation = max(1.0 - distanceSquared * 0.001, 0.0);
  let specPower = 600.0 * inverseSqrt(max(distanceSquared, 1e-4));
  let specular = pow(max(dot(reflect(ray, normal), light), 0.0), specPower)
    * ((specPower + 8.0) / (PI * 8.0));
  return mix(refracted, reflected, fresnel)
    + WATER_COLOR * (point.y - atlas.uHeight.x) * 0.18 * attenuation
    + vec3f(specular);
}

fn shade(screenUV: vec2f) -> vec4f {
  let phase = 1.0 + atlas.frameInfo.z * atlas.uSpeed.x;
  let pointerOffset = select(0.0, atlas.mouseInfo.x * 6.0, atlas.drawInfo.w > 0.5);
  let time = atlas.frameInfo.z * 0.3 + pointerOffset;
  let aspect = atlas.frameInfo.x / max(atlas.frameInfo.y, 1.0);
  let uv = vec2f((screenUV.x*2.0 - 1.0)*aspect, 1.0 - screenUV.y*2.0);
  let angle = vec3f(sin(time*3.0)*0.1, sin(time)*0.2 + 0.3, time);
  let origin = vec3f(0.0, atlas.uCameraHeight.x, time*5.0);
  let baseRay = normalize(vec3f(uv, -2.0));
  let ray = normalize(baseRay + vec3f(0, 0, length(uv)*0.14)) * fromEuler(angle);
  let sky = skyColor(ray);
  var color = sky;
  if (ray.y < 0.0) {
    let distance = traceSea(origin, ray, phase);
    let point = origin + ray * distance;
    let distanceSquared = distance*distance;
    let epsilon = max(distanceSquared * 0.1 / atlas.frameInfo.x, 1e-4);
    let normal = seaNormal(point, epsilon, phase);
    let horizon = pow(1.0 - smoothstep(-0.02, 0.0, ray.y), 0.2);
    color = mix(sky, seaColor(point, normal, ray, distanceSquared), horizon);
  }
  return vec4f(pow(max(color * atlas.uExposure.x, vec3f(0.0)), vec3f(0.65)), 1.0);
}
