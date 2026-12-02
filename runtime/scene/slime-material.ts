import { Color, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  cameraPosition,
  dot,
  float,
  max,
  mix,
  normalize,
  positionLocal,
  positionWorld,
  normalLocal,
  normalWorld,
  pow,
  sin,
  uniform,
  vec3,
} from 'three/tsl';
import type { Values } from '../types';

export function slimeMaterial() {
  const baseColor = uniform(new Color('#7fe3c4'));
  const subsurfaceColor = uniform(new Color('#2aa886'));
  const thickness = uniform(0.6);
  const roughness = uniform(0.25);
  const ior = uniform(1.33);
  const wobble = uniform(0.08);
  const rimPower = uniform(3);
  const phase = uniform(0);
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  const wave = sin(positionLocal.x.mul(5).add(phase)).mul(
    sin(positionLocal.z.mul(3).sub(phase.mul(0.63))),
  );
  material.positionNode = positionLocal.add(normalLocal.mul(wave.mul(wobble)));
  const n = normalize(
    normalWorld.add(vec3(wave.mul(0.08), 0, wave.mul(-0.08))),
  );
  const v = normalize(cameraPosition.sub(positionWorld));
  const light = normalize(vec3(-0.65, 0.9, 0.75));
  const fill = normalize(vec3(0.5, 0.25, -1));
  const facing = dot(n, v).clamp(0, 1);
  const diffuse = dot(n, light).clamp(0, 1);
  const rim = pow(float(1).sub(facing), rimPower);
  const f0 = pow(ior.sub(1).div(ior.add(1)), 2);
  const wrapped = dot(n, fill).mul(0.5).add(0.5).clamp(0, 1);
  const sss = wrapped.mul(thickness).mul(float(0.4).add(facing.mul(0.6)));
  const half = normalize(light.add(v));
  const specular = pow(
    max(dot(n, half), 0.001),
    mix(float(98), float(8), roughness),
  ).mul(float(0.8).sub(roughness.mul(0.38)));
  const bounce = pow(max(dot(n, normalize(fill.add(v))), 0.001), 12).mul(0.24);
  const diffuseColor = baseColor.mul(diffuse.mul(0.53).add(0.13));
  const transmissionColor = subsurfaceColor.mul(sss.mul(1.21));
  material.colorNode = diffuseColor
    .add(transmissionColor)
    .add(vec3(0.64, 0.91, 1).mul(rim.mul(0.86).add(f0.mul(0.7))))
    .add(vec3(1, 0.94, 0.85).mul(specular))
    .add(vec3(0.49, 0.77, 0.85).mul(bounce));
  material.opacityNode = float(0.4)
    .add(thickness.mul(0.29))
    .add(rim.mul(0.28))
    .clamp(0, 0.98);
  return {
    material,
    update(values: Values, time: number) {
      const color = (key: string, fallback: string) =>
        typeof values[key] === 'string' ? values[key] : fallback;
      const number = (key: string, fallback: number) =>
        typeof values[key] === 'number' ? values[key] : fallback;
      baseColor.value.set(color('baseColor', '#7fe3c4'));
      subsurfaceColor.value.set(color('subsurfaceColor', '#2aa886'));
      thickness.value = number('thickness', 0.6);
      roughness.value = number('roughness', 0.25);
      ior.value = number('ior', 1.33);
      wobble.value = number('wobble', 0.08);
      rimPower.value = number('rimPower', 3);
      phase.value = time;
    },
  };
}
