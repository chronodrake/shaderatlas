import type { Effect } from '@/lib/validation/effect';
export function PerfBadge({ value }: { value: Effect['perf'] }) {
  return (
    <span
      className="numeric"
      title={value.gpu + ' · ' + value.resolution + ' · ' + value.notes}
    >
      {value.kind === 'budget' ? '预算 ' : ''}
      {value.frameMs.toFixed(1)} ms
    </span>
  );
}
