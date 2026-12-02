export function gpuTimer(device: GPUDevice) {
  if (!device.features.has('timestamp-query')) return null;
  const queries = device.createQuerySet({ type: 'timestamp', count: 2 });
  const resolved = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
  });
  const readback = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  let busy = false;
  let result: number | undefined;
  return {
    available: () => !busy,
    start: { querySet: queries, beginningOfPassWriteIndex: 0 },
    end: { querySet: queries, endOfPassWriteIndex: 1 },
    resolve(encoder: GPUCommandEncoder) {
      encoder.resolveQuerySet(queries, 0, 2, resolved, 0);
      encoder.copyBufferToBuffer(resolved, 0, readback, 0, 16);
    },
    read() {
      busy = true;
      void readback
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          const [begin, end] = new BigUint64Array(readback.getMappedRange());
          result = Number(end - begin) / 1_000_000;
          readback.unmap();
        })
        .catch(() => {
          result = undefined;
        })
        .finally(() => {
          busy = false;
        });
    },
    latest: () => result,
  };
}
