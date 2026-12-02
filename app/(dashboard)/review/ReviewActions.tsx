'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { labels } from '@/lib/i18n/zh';
import { checks, type Status } from '@/lib/validation/effect';
import { errorText, write } from '@/components/ui/api-client';
export function ReviewActions({
  id,
  status,
  own,
  assigned,
}: {
  id: string;
  status: Status;
  own: boolean;
  assigned: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [comment, setComment] = useState('');
  const [list, setList] = useState({
    license: false,
    provenance: false,
    shaderCompiles: false,
    paramsDocumented: false,
    performanceMeasured: false,
    engineNotes: false,
  });
  const complete = Object.values(list).every(Boolean);
  async function run(
    action: 'claim' | 'approve' | 'request_changes' | 'reject',
  ) {
    if (
      action === 'reject' &&
      !window.confirm('拒绝后，此投稿将关闭。作者需要新建投稿才能再次提交。')
    )
      return;
    setBusy(true);
    setMessage('');
    try {
      if (action === 'claim') await write('/api/review/' + id + '/claim');
      else
        await write('/api/review/' + id + '/decision', {
          decision: action,
          checklist: list,
          comment,
        });
      setMessage(
        {
          claim: '你已领取该投稿。',
          approve: '投稿已通过审核。',
          request_changes: '投稿已退回给作者。',
          reject: '投稿已拒绝。',
        }[action],
      );
      router.refresh();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="stack">
      {message && (
        <p role="status" className="message">
          {message}
        </p>
      )}
      {status === 'submitted' &&
        (own ? (
          <p>你不能领取自己的投稿。</p>
        ) : (
          <div>
            <button
              className="primary"
              disabled={busy}
              onClick={() => void run('claim')}
            >
              领取投稿
            </button>
          </div>
        ))}
      {status === 'in_review' && assigned && (
        <>
          <h2>检查清单</h2>
          {!complete && (
            <p className="message">六项检查全部通过后，系统才允许批准投稿。</p>
          )}
          <fieldset className="fields review-checks" disabled={busy}>
            {checks.map((k) => (
              <label key={k} className="check-tile">
                <input
                  type="checkbox"
                  checked={list[k]}
                  onChange={(e) => setList({ ...list, [k]: e.target.checked })}
                />
                {labels.check[k]}
              </label>
            ))}
          </fieldset>
          <label className="field">
            审核意见
            <textarea
              maxLength={4000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </label>
          <div className="row action-bar review-actions">
            <button
              className="primary"
              disabled={busy || !complete}
              onClick={() => void run('approve')}
            >
              通过审核
            </button>
            <button disabled={busy} onClick={() => void run('request_changes')}>
              退回修改
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={() => void run('reject')}
            >
              拒绝投稿
            </button>
          </div>
        </>
      )}
    </section>
  );
}
