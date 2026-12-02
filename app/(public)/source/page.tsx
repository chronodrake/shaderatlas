import { listEffects } from '@/lib/db/queries';
export const metadata = { title: '源码' };
export default async function Source() {
  const { items } = await listEffects({ page: 1, limit: 50, sort: 'newest' });
  return (
    <article className="stack prose-page">
      <h1>源码</h1>
      <ul className="panel source-list">
        {items.map((e) => (
          <li key={e.slug}>
            <a href={'/effects/' + e.slug + '?tab=code'}>{e.title}源码</a>
          </li>
        ))}
      </ul>
    </article>
  );
}
