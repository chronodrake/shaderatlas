import Link from 'next/link';
import type { Card } from '@/lib/db/queries';
import { familyLabel } from '@/lib/i18n/zh';
import { PerfBadge } from './PerfBadge';
export function EffectCard({ effect: e }: { effect: Card }) {
  return (
    <Link
      href={'/effects/' + e.slug}
      className="card"
      aria-label={'打开效果：' + e.title}
    >
      <div className="card-media">
        <img src={e.coverUrl} alt="" width="480" height="270" />
      </div>
      <div className="card-content">
        <h3>{e.title}</h3>
        <p>{e.summary}</p>
        <div className="card-meta">
          <span>{familyLabel(e.family)}</span>
          <PerfBadge value={e.perf} />
          <span>{e.license}</span>
        </div>
      </div>
    </Link>
  );
}
