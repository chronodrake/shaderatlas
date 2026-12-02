'use client';
import { useRouter } from 'next/navigation';

export function QueueSelect({
  id,
  entries,
}: {
  id?: string;
  entries: { id: string; title: string; status: string }[];
}) {
  const router = useRouter();
  return (
    <label className="field mobile-only">
      选择投稿
      <select
        key={id}
        defaultValue={entries.some((entry) => entry.id === id) ? id : ''}
        onChange={(event) => router.push('/review?id=' + event.target.value)}
      >
        <option value="" disabled>
          选择队列中的投稿
        </option>
        {entries.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.title} · {entry.status}
          </option>
        ))}
      </select>
    </label>
  );
}
