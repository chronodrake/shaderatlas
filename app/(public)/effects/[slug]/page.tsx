import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getEffect } from '@/lib/db/queries';
import { effectSchema } from '@/lib/validation/effect';
import { EffectWorkspace } from '@/components/effect/EffectWorkspace';
import { Badge } from '@/components/ui/Badge';
import { PerfBadge } from '@/components/effect/PerfBadge';
import { familyLabel, labels } from '@/lib/i18n/zh';
import type { Tab } from '@/components/effect/CodeTabs';
import { cache } from 'react';
const lookup = cache(getEffect);
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return { title: (await lookup((await params).slug))?.title ?? '效果未找到' };
}
export default async function EffectPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const row = await lookup((await params).slug);
  if (!row) notFound();
  const e = effectSchema.parse(row),
    { tab } = await searchParams;
  const initial =
    tab &&
    ['overview', 'prompts', 'algorithm', 'code', 'ports', 'source'].includes(
      tab,
    )
      ? (tab as Tab)
      : 'overview';
  return (
    <article className="stack">
      <div className="crumb">
        <Link href="/effects">效果库</Link> /{' '}
        <Link href={'/effects?family=' + e.family}>
          {familyLabel(e.family)}
        </Link>
      </div>
      <div className="spread detail-header">
        <h1>{e.title}</h1>
        <div className="row">
          {e.slug === 'seascape' ? (
            <Badge>Alexander Alekseev（TDM）</Badge>
          ) : (
            row.author && <Badge>{row.author}</Badge>
          )}
          <Badge>{e.license}</Badge>
          {!e.commercialUse && <Badge tone="warning">限非商用</Badge>}
          <Badge>{labels.runtime[e.runtime]}</Badge>
          <Badge tone={e.perf.kind === 'budget' ? 'warning' : 'neutral'}>
            <PerfBadge value={e.perf} />
          </Badge>
        </div>
      </div>
      <EffectWorkspace
        key={e.slug}
        effect={e}
        author={row.author ?? '作者未署名'}
        version={row.version}
        initial={initial}
        publicView
      />
    </article>
  );
}
