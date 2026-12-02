import Link from 'next/link';
import { pageActor } from '@/lib/auth/page';
import { detail, queue } from '@/lib/db/workflow';
import { Access } from '@/components/ui/Access';
import { labels } from '@/lib/i18n/zh';
import { effectSchema } from '@/lib/validation/effect';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { QueueSelect } from './QueueSelect';
import { ReviewPreview } from './ReviewPreview';
import { Comments } from '@/components/ui/Comments';
import { ReviewActions } from './ReviewActions';
import { Fault } from '@/lib/http';
import { z } from 'zod';
export const metadata = { title: '审核' };
export default async function Review({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const a = await pageActor('reviewer', '/review');
  if (!a) return <Access />;
  const entries = await queue(),
    q = await searchParams;
  const id = q.id ?? entries[0]?.id;
  const selected =
    id && z.string().uuid().safeParse(id).success
      ? await detail(a, id).catch((e) => {
          if (e instanceof Fault && (e.status === 403 || e.status === 404))
            return null;
          throw e;
        })
      : null;
  const content = effectSchema.safeParse(selected?.payload);
  const base = selected?.base;
  const changes =
    base && selected
      ? Object.entries(selected.payload).filter(
          ([k, v]) =>
            k !== 'aiBrief' &&
            JSON.stringify(base[k as keyof typeof base]) !== JSON.stringify(v),
        )
      : [];
  return (
    <div className="stack">
      <h1>审核</h1>
      <div className="work-grid review-grid">
        <aside className="stack sticky-side">
          <h2>审核队列</h2>
          {entries.length ? (
            <>
              <QueueSelect
                id={id}
                entries={entries.map((entry) => ({
                  id: entry.id,
                  title: entry.title,
                  status: labels.status[entry.status],
                }))}
              />
              <nav className="work-list desktop-only" aria-label="审核队列">
                {entries.map((entry) => (
                  <Link
                    className="work-item"
                    href={'/review?id=' + entry.id}
                    aria-current={entry.id === id}
                    key={entry.id}
                  >
                    <div className="spread">
                      <strong>{entry.title}</strong>
                      <StatusBadge status={entry.status} />
                    </div>
                    <div className="row muted">
                      {entry.author} <Badge>{entry.license}</Badge>
                    </div>
                    <p className="muted">{entry.summary}</p>
                    <time
                      className="muted"
                      dateTime={entry.updatedAt.toISOString()}
                    >
                      {entry.updatedAt
                        .toISOString()
                        .slice(0, 16)
                        .replace('T', ' ')}{' '}
                      UTC
                    </time>
                  </Link>
                ))}
              </nav>
            </>
          ) : (
            <>
              <p>队列中没有待审核的投稿。</p>
              <div>
                <Link className="button" href="/review">
                  刷新队列
                </Link>
              </div>
            </>
          )}
        </aside>
        {selected ? (
          <section className="stack" key={selected.id}>
            <section
              className={
                'stack panel' +
                (selected.status === 'in_review' && a.id === selected.reviewerId
                  ? ' submit-form'
                  : '')
              }
            >
              <div className="spread">
                <h2>{content.data?.title ?? '投稿记录'}</h2>
                <StatusBadge status={selected.status} />
              </div>
              <div className="row muted">
                <span>{selected.author.name ?? selected.author.email}</span>
                {content.success && <Badge>{content.data.license}</Badge>}
              </div>
              {selected.note && <p>{selected.note}</p>}
              <ReviewActions
                id={selected.id}
                status={selected.status}
                own={a.id === selected.submittedBy}
                assigned={a.id === selected.reviewerId}
              />
            </section>
            {content.success && (
              <ReviewPreview
                effect={content.data}
                author={selected.author.name ?? selected.author.email}
                version={(base?.version ?? 0) + 1}
              />
            )}
            <section className="stack panel">
              <h2>版本差异</h2>
              {base ? (
                changes.length ? (
                  <div className="table-scroll">
                    <table className="diff-table">
                      <thead>
                        <tr>
                          <th>字段</th>
                          <th>当前版本</th>
                          <th>投稿版本</th>
                        </tr>
                      </thead>
                      <tbody>
                        {changes.map(([k, v]) => (
                          <tr key={k}>
                            <th>{k}</th>
                            <td>
                              <pre>
                                {JSON.stringify(
                                  base[k as keyof typeof base],
                                  null,
                                  2,
                                )}
                              </pre>
                            </td>
                            <td>
                              <pre>{JSON.stringify(v, null, 2)}</pre>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>投稿内容与当前效果一致。</p>
                )
              ) : (
                <p>该投稿对应一个新效果。</p>
              )}
            </section>
            <Comments
              id={selected.id}
              initial={selected.comments}
              panel
              writable={
                a.id === selected.reviewerId ||
                a.id === selected.submittedBy ||
                a.role === 'admin'
              }
            />
            {selected.reviews.length > 0 && (
              <section className="stack panel">
                <h2>审核记录</h2>
                {selected.reviews.map((record) => (
                  <p key={record.id}>{record.comment}</p>
                ))}
              </section>
            )}
          </section>
        ) : id ? (
          <p className="message">此投稿已移出队列或由另一位审核员领取。</p>
        ) : null}
      </div>
    </div>
  );
}
