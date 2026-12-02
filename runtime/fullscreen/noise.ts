// Padded slices let a 2D sampler filter a periodic 32³ lattice.
const dimension = 32;
const stride = dimension + 2;
export function noiseAtlas(device: GPUDevice) {
  const width = stride * 8,
    height = stride * 4;
  const pitch = Math.ceil(width / 256) * 256;
  const data = new Uint8Array(pitch * height);
  function hash(x: number, y: number, z: number) {
    let n =
      (Math.imul(x, 374761393) +
        Math.imul(y, 668265263) +
        Math.imul(z, 1446655711)) |
      0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return (n ^ (n >>> 16)) & 255;
  }
  for (let z = 0; z < dimension; z++) {
    const left = (z % 8) * stride,
      top = Math.floor(z / 8) * stride;
    for (let y = 0; y < stride; y++)
      for (let x = 0; x < stride; x++) {
        data[(top + y) * pitch + left + x] = hash(
          (x - 1) & 31,
          (y - 1) & 31,
          z,
        );
      }
  }
  const texture = device.createTexture({
    size: [width, height],
    format: 'r8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture },
    data,
    { bytesPerRow: pitch, rowsPerImage: height },
    [width, height],
  );
  return texture.createView();
}
