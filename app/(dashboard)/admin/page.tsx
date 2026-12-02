import Link from 'next/link';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit, effects, submissions, users } from '@/lib/db/schema';
import { pageActor } from '@/lib/auth/page';
import { Access } from '@/components/ui/Access';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { labels } from '@/lib/i18n/zh';
import { AdminActions, RoleEditor } from './AdminActions';
export const metadata = { title: '后台' };
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const a = await pageActor('admin', '/admin');
  if (!a) return <Access />;
  const args = await searchParams;
  const valid = z.string().uuid();
  const targetId = valid.safeParse(args.targetId),
    actorId = valid.safeParse(args.actorId);
  const targetType = z
    .enum(['effect', 'submission', 'user'])
    .safeParse(args.targetType);
  const [pending, people, catalog, events] = await Promise.all([
    db
      .select({ id: submissions.id, payload: submissions.payload })
      .from(submissions)
      .where(
        and(
          eq(submissions.status, 'approved'),
          isNull(submissions.publishedVersion),
        ),
      )
      .orderBy(desc(submissions.updatedAt)),
    db
      .select({
        id: users.id,
        role: users.role,
        name: users.name,
        email: users.email,
      })
      .from(users)
      .orderBy(users.email),
    db
      .select({
        id: effects.id,
        slug: effects.slug,
        title: effects.title,
        status: effects.status,
        version: effects.version,
        license: effects.license,
        commercialUse: effects.commercialUse,
        attribution: effects.attribution,
      })
      .from(effects)
      .orderBy(effects.title),
    db
      .select()
      .from(audit)
      .where(
        and(
          targetType.success
            ? eq(audit.targetType, targetType.data)
            : undefined,
          targetId.success ? eq(audit.targetId, targetId.data) : undefined,
          actorId.success ? eq(audit.actorId, actorId.data) : undefined,
        ),
      )
      .orderBy(desc(audit.createdAt))
      .limit(50),
  ]);
  const exceptions = catalog.filter(
    (e) =>
      e.license === 'OTHER' ||
      e.license === 'AUTHOR-GRANT' ||
      e.commercialUse === e.license.includes('-NC-') ||
      !e.attribution.trim(),
  );
  return (
    <div className="stack">
      <h1>后台</h1>
      <nav className="row admin-nav" aria-label="后台章节">
        <a href="#approval">待发布</a>
        <a href="#catalog">效果状态</a>
        <a href="#people">用户角色</a>
        <a href="#licenses">许可证异常</a>
        <a href="#audit">审计日志</a>
      </nav>
      <section id="approval" className="stack panel admin-section">
        <h2>待发布投稿</h2>
        {pending.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>投稿</th>
                  <th>许可证</th>
                  <th>动作</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={'/review?id=' + p.id}>
                        {String(p.payload.title)}
                      </Link>
                    </td>
                    <td>
                      <Badge>{String(p.payload.license)}</Badge>
                    </td>
                    <td>
                      <AdminActions kind="publish" id={p.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>当前没有通过审核且等待发布的投稿。</p>
        )}
      </section>
      <section id="catalog" className="stack panel admin-section">
        <h2>效果状态</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>效果</th>
                <th>状态</th>
                <th>版本</th>
                <th>许可证</th>
                <th>动作</th>
              </tr>
            </thead>
            <tbody>
              {catalog.map((e) => (
                <tr key={e.id}>
                  <td>
                    {e.status === 'published' ? (
                      <Link href={'/effects/' + e.slug}>{e.title}</Link>
                    ) : (
                      e.title
                    )}
                  </td>
                  <td>
                    <StatusBadge status={e.status} />
                  </td>
                  <td>{e.version}</td>
                  <td>
                    <Badge>{e.license}</Badge>
                  </td>
                  <td>
                    <div className="row">
                      <Link className="button" href={'/submit?edit=' + e.slug}>
                        投稿更新
                      </Link>
                      {e.status === 'published' && (
                        <AdminActions kind="archive" id={e.id} />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section id="people" className="stack panel admin-section">
        <h2>用户角色</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>账号</th>
                <th>角色</th>
                <th>动作</th>
              </tr>
            </thead>
            <tbody>
              {people.map((u) => (
                <tr key={u.id}>
                  <td>
                    {u.name}
                    <br />
                    <small>{u.email}</small>
                  </td>
                  <td>
                    <Badge>{labels.role[u.role]}</Badge>
                  </td>
                  <td>
                    <RoleEditor
                      id={u.id}
                      initial={u.role}
                      own={u.id === a.id}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section id="licenses" className="stack panel admin-section">
        <h2>许可证异常</h2>
        {exceptions.length ? (
          <ul className="list-disc pl-5">
            {exceptions.map((e) => (
              <li key={e.id}>
                <Link href={'/submit?edit=' + e.slug}>{e.title}</Link> ·{' '}
                <Badge tone="warning">{e.license}</Badge> ·{' '}
                {e.commercialUse ? '允许商用' : '限非商用'}
              </li>
            ))}
          </ul>
        ) : (
          <p>当前效果没有需要复核的许可证。</p>
        )}
      </section>
      <section id="audit" className="stack panel admin-section">
        <h2>审计日志</h2>
        <form className="fields" action="/admin#audit">
          <label className="field">
            资源类型
            <select name="targetType" defaultValue={args.targetType ?? ''}>
              <option value="">全部</option>
              <option value="effect">效果</option>
              <option value="submission">投稿</option>
              <option value="user">用户</option>
            </select>
          </label>
          <label className="field">
            资源 ID
            <input
              name="targetId"
              defaultValue={args.targetId}
              maxLength={36}
            />
          </label>
          <label className="field">
            操作者 ID
            <input name="actorId" defaultValue={args.actorId} maxLength={36} />
          </label>
          <div className="row">
            <button>筛选日志</button>
            <Link href="/admin#audit">清除筛选</Link>
          </div>
        </form>
        {events.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>时间（UTC）</th>
                  <th>动作</th>
                  <th>资源</th>
                  <th>操作者</th>
                  <th>变更</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td>
                      {e.createdAt.toISOString().slice(0, 19).replace('T', ' ')}
                    </td>
                    <td>{e.action}</td>
                    <td>
                      {e.targetType}
                      <br />
                      <code>{e.targetId}</code>
                    </td>
                    <td>
                      <code>{e.actorId}</code>
                    </td>
                    <td>
                      <code>{JSON.stringify(e.meta)}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>当前筛选条件下没有审计记录。</p>
        )}
      </section>
    </div>
  );
}
