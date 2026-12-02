import { createRuntime } from '@/runtime/fullscreen';
import { defaults, type RuntimeEffect } from '@/runtime/types';

export async function captureCover(effect: RuntimeEffect): Promise<File> {
  const canvas = document.createElement('canvas');
  let failure: string | undefined;
  const runtime = await createRuntime(canvas, effect, (error) => {
    failure = error;
  });
  try {
    runtime.resize(640, 360, 'high');
    runtime.render(1, 1 / 60, defaults(effect));
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.82),
    );
    if (!blob || failure) throw Error(failure ?? '浏览器未能生成效果封面。');
    return new File([blob], 'shader-cover.webp', { type: blob.type });
  } finally {
    runtime.dispose();
  }
}
