import {
  AmbientLight,
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RenderTarget,
  Scene,
  SphereGeometry,
  WebGPURenderer,
  Vector2,
} from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { texture, screenUV } from 'three/tsl';
import { MeshBasicNodeMaterial, OrthographicCamera } from 'three/webgpu';
import { slimeMaterial } from './slime-material';
import { qualityScale, type Runtime, type RuntimeEffect } from '../types';
export async function createRuntime(
  canvas: HTMLCanvasElement,
  effect: RuntimeEffect,
  onError: (message: string) => void,
): Promise<Runtime> {
  if (effect.scene?.kind !== 'slime')
    throw Error('该效果未配置受支持的场景材质。');
  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    alpha: false,
    trackTimestamp: true,
  });
  try {
    await renderer.init();
  } catch (e) {
    renderer.dispose();
    throw e;
  }
  if (!('device' in renderer.backend)) {
    renderer.dispose();
    throw Error('浏览器无法初始化 Three.js WebGPU 渲染器。');
  }
  const device = renderer.backend.device as GPUDevice;
  let disposed = false;
  device.addEventListener('uncapturederror', onDeviceError);
  function onDeviceError(e: GPUUncapturedErrorEvent) {
    if (!disposed) onError(e.error.message);
  }
  void device.lost.then((info) => {
    if (!disposed)
      onError(info.message || 'WebGPU 设备已断开。请重新加载页面。');
  });
  const scene = new Scene();
  scene.background = new Color('#182428');
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(3, 1.5, 4.8);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.11, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 3.5;
  controls.maxDistance = 9;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.update();
  controls.saveState();
  const { material, update } = slimeMaterial();
  const ballGeometry = new SphereGeometry(1, 128, 96);
  const sphere = new Mesh(ballGeometry, material);
  sphere.position.y = 0.2;
  scene.add(sphere);
  const floorGeometry = new PlaneGeometry(80, 80);
  const floorMaterial = new MeshStandardMaterial({
    color: '#202d2a',
    roughness: 0.86,
  });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.86;
  scene.add(floor);
  const shadowGeometry = new PlaneGeometry(3.4, 3.4);
  const shadowMaterial = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  const contactMap = makeContactTexture();
  shadowMaterial.colorNode = texture(contactMap);
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.85;
  scene.add(shadow);
  const key = new DirectionalLight('#d9eee6', 1.6);
  key.position.set(-3, 5, 3);
  scene.add(key, new AmbientLight('#b9d1cd', 0.8));
  const target = new RenderTarget(1, 1);
  const composition = new Scene(),
    screenCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  screenCamera.position.z = 1;
  const quadGeometry = new PlaneGeometry(2, 2);
  const quadMaterial = new MeshBasicNodeMaterial({
    depthTest: false,
    depthWrite: false,
  });
  quadMaterial.colorNode = texture(target.texture, screenUV);
  composition.add(new Mesh(quadGeometry, quadMaterial));
  let phase = 0,
    gpuMs: number | undefined,
    gpuPending = false;
  const resolution = new Vector2();
  return {
    resize(w, h, q) {
      const scale = Math.min(qualityScale[q], 2048 / Math.max(w, h));
      const width = Math.max(1, Math.round(w * scale)),
        height = Math.max(1, Math.round(h * scale));
      if (resolution.x === width && resolution.y === height) return;
      resolution.set(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      target.setSize(width, height);
    },
    render(time, delta, values) {
      void time;
      phase += delta * (typeof values.speed === 'number' ? values.speed : 1);
      controls.update();
      update(values, phase);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(composition, screenCamera);
      if (device.features.has('timestamp-query') && !gpuPending) {
        gpuPending = true;
        void renderer
          .resolveTimestampsAsync()
          .then((ms) => {
            gpuMs = ms;
          })
          .catch(() => {
            gpuMs = undefined;
          })
          .finally(() => {
            gpuPending = false;
          });
      }
    },
    gpuTime: () => gpuMs,
    pointer() {},
    reset() {
      phase = 0;
      controls.reset();
    },
    dispose() {
      disposed = true;
      device.removeEventListener('uncapturederror', onDeviceError);
      controls.dispose();
      [
        ballGeometry,
        floorGeometry,
        quadGeometry,
        shadowGeometry,
        material,
        floorMaterial,
        quadMaterial,
        shadowMaterial,
        contactMap,
        target,
        renderer,
      ].forEach((resource) => resource.dispose());
      device.destroy();
    },
  };
}
import { CanvasTexture } from 'three/webgpu';
function makeContactTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const shade = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    shade.addColorStop(0, 'rgba(4,10,8,.82)');
    shade.addColorStop(1, 'rgba(4,10,8,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}
