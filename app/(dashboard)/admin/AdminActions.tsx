'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { labels } from '@/lib/i18n/zh';
import { roles, type Role } from '@/lib/validation/effect';
import { errorText, write } from '@/components/ui/api-client';
export function AdminActions({
  kind,
  id,
}: {
  kind: 'publish' | 'archive';
  id: string;
}) {
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const publish = kind === 'publish';
  async function run() {
    const copy = publish
      ? '发布后，任何人均可浏览此版本并复制源码。'
      : '下架后公开页面返回 404，效果保留在后台。';
    if (!window.confirm(copy)) return;
    setBusy(true);
    setMessage('');
    try {
      await write(
        publish
          ? '/api/admin/submissions/' + id + '/publish'
          : '/api/admin/effects/' + id + '/archive',
      );
      setMessage(publish ? '效果已发布。' : '效果已下架。');
      window.location.reload();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      {message && <p role="status">{message}</p>}
      <div>
        <button
          className={publish ? 'primary' : 'danger'}
          type="button"
          disabled={busy}
          onClick={() => void run()}
        >
          {publish ? '发布效果' : '下架效果'}
        </button>
      </div>
    </div>
  );
}
export function RoleEditor({
  id,
  initial,
  own,
}: {
  id: string;
  initial: Role;
  own: boolean;
}) {
  const router = useRouter();
  const [role, setRole] = useState(initial),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (role === initial) return;
    if (!window.confirm('保存后，该账号的访问权限将立即更新。')) return;
    setBusy(true);
    setMessage('');
    try {
      await write('/api/admin/users/' + id, { role }, 'PATCH');
      setMessage('账号角色已更新。');
      router.refresh();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={save}>
      {message && <p role="status">{message}</p>}
      <div className="row">
        <select
          aria-label="新角色"
          className="!w-auto"
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
        >
          {roles
            .filter((r) => !own || r !== 'viewer')
            .map((r) => (
              <option key={r} value={r}>
                {labels.role[r]}
              </option>
            ))}
        </select>
        <button disabled={busy}>保存角色</button>
      </div>
    </form>
  );
}
