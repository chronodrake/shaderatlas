import type { Effect, Param } from '@/lib/validation/effect';
export type Quality = 'low' | 'medium' | 'high';
export type Values = Record<string, Param['default']>;
export const qualityScale = { low: 0.4, medium: 0.65, high: 1 };
export const defaults = (e: Pick<Effect, 'params'>): Values =>
  Object.fromEntries(e.params.map((p) => [p.key, p.default]));
export interface Runtime {
  resize(w: number, h: number, quality: Quality): void;
  render(time: number, delta: number, values: Values): void;
  pointer(x: number, y: number, down: boolean): void;
  reset(): void;
  busy?(): boolean;
  gpuTime?(): number | undefined;
  dispose(): void;
}
export type RuntimeEffect = Pick<
  Effect,
  'runtime' | 'params' | 'passes' | 'scene'
>;
export function rgb(value: string) {
  return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
}
