import { passIds, type Pass } from '@/lib/validation/effect';
export type PassId = Pass['id'];
export const ordered = (passes: Pass[]) =>
  [...passes].sort((a, b) => passIds.indexOf(a.id) - passIds.indexOf(b.id));
export function sourceFor(pass: Pass, slot: number) {
  const channel = pass.channels[slot];
  if (!channel || channel.source === 'none') return null;
  return {
    id: channel.source,
    history:
      Boolean(channel.history) ||
      passIds.indexOf(channel.source) >= passIds.indexOf(pass.id),
  };
}
