import type { ReactNode } from 'react';
import type { Status } from '@/lib/validation/effect';
import { labels } from '@/lib/i18n/zh';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'warning' | 'danger';
}) {
  return <span className={'badge ' + tone}>{children}</span>;
}

export function StatusBadge({
  status,
}: {
  status: Status | 'published' | 'archived';
}) {
  const tone = {
    draft: 'neutral',
    submitted: 'warning',
    in_review: 'warning',
    changes_requested: 'warning',
    approved: 'accent',
    rejected: 'danger',
    published: 'accent',
    archived: 'neutral',
  } as const;
  return <Badge tone={tone[status]}>{labels.status[status]}</Badge>;
}
