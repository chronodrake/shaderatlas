import { providerConfigured } from '@/lib/ai/shader-assist';
import { db } from '@/lib/db';
import { effects } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { pageActor } from '@/lib/auth/page';
import { ownDrafts, detail } from '@/lib/db/workflow';
import { effectSchema } from '@/lib/validation/effect';
import { Access } from '@/components/ui/Access';
import { SubmissionEditor } from './SubmissionEditor';
export const metadata = { title: '投稿' };
export default async function Submit({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; edit?: string }>;
}) {
  const a = await pageActor('viewer', '/submit');
  if (!a) return <Access />;
  const p = await searchParams;
  const drafts = await ownDrafts(a);
  const selected = drafts.find((d) => d.id === p.id);
  const [found] = p.edit
    ? await db.select().from(effects).where(eq(effects.slug, p.edit)).limit(1)
    : [];
  const base =
    found && (found.authorId === a.id || a.role === 'admin')
      ? found
      : undefined;
  const input = selected ? await detail(a, selected.id) : undefined;
  return (
    <div className="stack">
      <h1>投稿</h1>
      <SubmissionEditor
        key={selected?.id ?? p.edit ?? 'new'}
        submission={input}
        baseEffect={base ? effectSchema.parse(base) : undefined}
        effectId={selected?.effectId ?? base?.id}
        author={a.name ?? a.email}
        aiConfigured={providerConfigured()}
        drafts={drafts.map((d) => ({
          id: d.id,
          status: d.status,
          updatedAt: d.updatedAt.toISOString(),
          title: typeof d.payload.title === 'string' ? d.payload.title : '',
        }))}
      />
    </div>
  );
}
