'use client';
import { useState, type FormEvent } from 'react';
import { write, errorText } from './api-client';
export type Comment = {
  id: string;
  author: string | null;
  body: string;
  createdAt: Date | string;
};
export function Comments({
  id,
  initial,
  writable = true,
  panel = false,
}: {
  id: string;
  initial: Comment[];
  writable?: boolean;
  panel?: boolean;
}) {
  const [list, setList] = useState(initial),
    [status, setStatus] = useState(''),
    [value, setValue] = useState(''),
    [busy, setBusy] = useState(false);
  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      setList(
        await write<Comment[]>('/api/review/' + id + '/comments', {
          body: value,
        }),
      );
      setValue('');
      setStatus('评论已保存。');
    } catch (err) {
      setStatus(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={panel ? 'stack panel' : 'stack'}>
      <h2>评论</h2>
      {list.length ? (
        <ul className="stack">
          {list.map((c) => (
            <li key={c.id}>
              <strong>{c.author ?? '成员'}</strong>{' '}
              <time
                className="muted"
                dateTime={new Date(c.createdAt).toISOString()}
              >
                {new Date(c.createdAt)
                  .toISOString()
                  .slice(0, 16)
                  .replace('T', ' ') + ' UTC'}
              </time>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p>此投稿尚无评论。</p>
      )}
      {writable && (
        <form className="stack" onSubmit={send}>
          {status && <p role="status">{status}</p>}
          <label className="field">
            评论内容
            <textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
              maxLength={4000}
            />
          </label>
          <div>
            <button disabled={busy}>发表评论</button>
          </div>
        </form>
      )}
    </section>
  );
}
