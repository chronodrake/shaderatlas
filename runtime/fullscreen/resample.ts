export function resampler(device: GPUDevice, sampler: GPUSampler) {
  const pipelines = new Map<GPUTextureFormat, GPURenderPipeline>();
  const module = device.createShaderModule({
    code: `
  @group(0) @binding(0) var sourceImage: texture_2d<f32>;
  @group(0) @binding(1) var linearSampler: sampler;
  @fragment fn resample(@location(0) uv:vec2f)->@location(0) vec4f {
   return textureSampleLevel(sourceImage,linearSampler,uv,0);
  }
  struct Texel { @builtin(position) position:vec4f, @location(0) uv:vec2f }
  @vertex fn cover(@builtin(vertex_index) i:u32)->Texel {
   let uv=vec2f(f32((i<<1u)&2u),f32(i&2u));return Texel(vec4f(uv.x*2-1,1-uv.y*2,0,1),uv);
  }`,
  });
  return (
    source: GPUTexture,
    target: GPUTexture,
    encoder: GPUCommandEncoder,
  ) => {
    let pipeline = pipelines.get(target.format);
    if (!pipeline) {
      pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'cover' },
        fragment: {
          module,
          entryPoint: 'resample',
          targets: [{ format: target.format }],
        },
      });
      pipelines.set(target.format, pipeline);
    }
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: source.createView() },
        { binding: 1, resource: sampler },
      ],
    });
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: target.createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: [0, 0, 0, 0],
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
  };
}
