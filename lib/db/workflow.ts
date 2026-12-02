import { and, eq, asc, desc, inArray, sql } from 'drizzle-orm';
import { db, type Tx } from './index';
import {
  assets,
  audit,
  comments,
  effects,
  reviews,
  submissions,
  users,
} from './schema';
import { effectValues, snapshot } from './queries';
import { canRead, editable, hasRole, transitions } from '../auth/policy';
import { conflict, denied, invalid, missing } from '../http';
import {
  effectSchema,
  type Actor,
  type Role,
  type Status,
  type checks,
} from '../validation/effect';
type Submission = typeof submissions.$inferSelect;
export type ReviewChecklist = Record<(typeof checks)[number], boolean>;
export const record = (
  tx: Tx,
  a: Actor,
  action: string,
  targetType: string,
  targetId: string,
  meta: unknown,
) =>
  tx
    .insert(audit)
    .values({ actorId: a.id, action, targetType, targetId, meta });
export async function createDraft(
  a: Actor,
  payload: Record<string, unknown>,
  note: string,
  effectId?: string | null,
) {
  return db.transaction(async (tx) => {
    let baseVersion: number | null = null;
    if (effectId) {
      const [e] = await tx
        .select()
        .from(effects)
        .where(eq(effects.id, effectId));
      if (!e) throw missing();
      if (e.authorId !== a.id && a.role !== 'admin') throw denied();
      baseVersion = e.version;
    }
    const [row] = await tx
      .insert(submissions)
      .values({ submittedBy: a.id, payload, note, effectId, baseVersion })
      .returning();
    await record(tx, a, 'create_draft', 'submission', row.id, { to: 'draft' });
    return { id: row.id, status: row.status };
  });
}
export async function ownDrafts(a: Actor, all = false) {
  if (all && !hasRole(a.role, 'reviewer')) throw denied();
  return db
    .select()
    .from(submissions)
    .where(all ? undefined : eq(submissions.submittedBy, a.id))
    .orderBy(desc(submissions.updatedAt));
}
export async function detail(a: Actor, id: string) {
  const [s] = await db.select().from(submissions).where(eq(submissions.id, id));
  if (!s) throw missing();
  if (
    !canRead(a, s) &&
    !(hasRole(a.role, 'reviewer') && s.status === 'submitted')
  )
    throw denied();
  const [author] = await db
    .select({ name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, s.submittedBy));
  const [base] = s.effectId
    ? await db.select().from(effects).where(eq(effects.id, s.effectId))
    : [];
  return {
    ...s,
    author,
    base,
    comments: await commentList(db, id),
    reviews: await db
      .select()
      .from(reviews)
      .where(eq(reviews.submissionId, id))
      .orderBy(asc(reviews.createdAt)),
  };
}
const commentList = (tx: Tx | typeof db, id: string) =>
  tx
    .select({
      id: comments.id,
      body: comments.body,
      author: users.name,
      createdAt: comments.createdAt,
    })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.submissionId, id))
    .orderBy(asc(comments.createdAt));
async function lock(tx: Tx, id: string) {
  const [s] = await tx
    .select()
    .from(submissions)
    .where(eq(submissions.id, id))
    .for('update');
  if (!s) throw missing();
  return s;
}
export async function changeDraft(
  a: Actor,
  id: string,
  input: { payload?: Record<string, unknown>; note?: string },
) {
  return db.transaction(async (tx) => {
    const s = await lock(tx, id);
    if (s.submittedBy !== a.id) throw denied();
    if (!editable(s.status)) throw conflict();
    const [row] = await tx
      .update(submissions)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(submissions.id, id))
      .returning();
    return row;
  });
}
async function move(
  tx: Tx,
  a: Actor,
  s: Submission,
  to: Status,
  patch: Partial<Submission> = {},
) {
  if (!transitions[s.status].includes(to)) throw conflict();
  const [row] = await tx
    .update(submissions)
    .set({ ...patch, status: to, updatedAt: new Date() })
    .where(eq(submissions.id, s.id))
    .returning();
  await record(tx, a, 'submission_status', 'submission', s.id, {
    from: s.status,
    to,
  });
  return row;
}
export async function authorAction(
  a: Actor,
  id: string,
  action: 'submit' | 'withdraw',
) {
  const row = await db.transaction(async (tx) => {
    const s = await lock(tx, id);
    if (s.submittedBy !== a.id) throw denied();
    if (action === 'withdraw') return move(tx, a, s, 'draft');
    if (!editable(s.status)) throw conflict();
    const parsed = effectSchema.parse(s.payload);
    for (const [kind, url] of [
      ['cover', parsed.coverUrl],
      ['video', parsed.videoUrl],
    ] as const) {
      if (!url) continue;
      const local = url.match(/^\/api\/assets\/([a-f0-9-]{36})\/file$/i);
      if (url.startsWith('/api/') && !local)
        throw invalid('资源地址必须指向已确认的媒体文件。');
      if (!local) continue;
      const [asset] = await tx.select().from(assets).where(eq(assets.url, url));
      if (!asset?.hash || asset.kind !== kind)
        throw invalid('上传的媒体必须经过确认，且类型须与字段一致。');
      if (asset.createdBy !== a.id && asset.effectId === null) throw denied();
    }
    const { aiBrief } = effectValues(parsed);
    if (s.effectId) {
      const [e] = await tx
        .select()
        .from(effects)
        .where(eq(effects.id, s.effectId));
      if (e?.slug !== parsed.slug) throw invalid('效果发布后不能修改标识。');
    }
    return move(tx, a, s, 'submitted', {
      payload: { ...parsed, aiBrief },
      reviewerId: null,
    });
  });
  if (action === 'submit') console.info('[通知] 投稿已提交审核。', id);
  return row;
}
export async function queue() {
  return db
    .select({
      id: submissions.id,
      status: submissions.status,
      reviewerId: submissions.reviewerId,
      submittedBy: submissions.submittedBy,
      author: users.name,
      title: sql<string>`${submissions.payload}->>'title'`,
      license: sql<string>`${submissions.payload}->>'license'`,
      summary: sql<string>`${submissions.payload}->>'summary'`,
      updatedAt: submissions.updatedAt,
    })
    .from(submissions)
    .innerJoin(users, eq(users.id, submissions.submittedBy))
    .where(inArray(submissions.status, ['submitted', 'in_review']))
    .orderBy(asc(submissions.updatedAt));
}
export async function claim(a: Actor, id: string) {
  if (!hasRole(a.role, 'reviewer')) throw denied();
  return db.transaction(async (tx) => {
    const s = await lock(tx, id);
    if (s.submittedBy === a.id) throw denied();
    return move(tx, a, s, 'in_review', { reviewerId: a.id });
  });
}
export async function decide(
  a: Actor,
  id: string,
  decision: 'approve' | 'request_changes' | 'reject',
  checklist: ReviewChecklist,
  comment: string,
) {
  if (!hasRole(a.role, 'reviewer')) throw denied();
  const row = await db.transaction(async (tx) => {
    const s = await lock(tx, id);
    if (s.submittedBy === a.id || s.reviewerId !== a.id) throw denied();
    if (decision === 'approve' && !Object.values(checklist).every(Boolean))
      throw invalid('六项检查全部通过后才能批准投稿。');
    const next = {
      approve: 'approved',
      request_changes: 'changes_requested',
      reject: 'rejected',
    } as const;
    const result = await move(tx, a, s, next[decision]);
    await tx
      .insert(reviews)
      .values({
        submissionId: id,
        reviewerId: a.id,
        decision,
        checklist,
        comment,
      });
    return result;
  });
  console.info('[通知] 投稿审核已产生决定。', id, decision);
  return row;
}
export async function leaveComment(a: Actor, id: string, body: string) {
  return db.transaction(async (tx) => {
    const s = await lock(tx, id);
    if (!canRead(a, s)) throw denied();
    await tx
      .insert(comments)
      .values({ submissionId: id, authorId: a.id, body });
    return commentList(tx, id);
  });
}
export async function publish(a: Actor, id: string) {
  if (a.role !== 'admin') throw denied();
  return db.transaction(async (tx) => {
    const s = await lock(tx, id);
    if (s.status !== 'approved' || s.publishedVersion !== null)
      throw conflict();
    const e = effectSchema.parse(s.payload);
    if (!e.attribution.trim()) throw invalid('投稿必须提供出处。');
    const values = effectValues(e);
    const dates = {
      publishedAt: new Date(),
      updatedAt: new Date(),
      status: 'published' as const,
    };
    let row: typeof effects.$inferSelect;
    if (s.effectId) {
      const [old] = await tx
        .select()
        .from(effects)
        .where(eq(effects.id, s.effectId))
        .for('update');
      if (!old || old.slug !== e.slug || old.version !== s.baseVersion)
        throw conflict('效果已有更新。请基于当前版本重新投稿。');
      [row] = await tx
        .update(effects)
        .set({ ...values, ...dates, version: old.version + 1 })
        .where(eq(effects.id, old.id))
        .returning();
      if (
        old.license !== row.license ||
        old.commercialUse !== row.commercialUse
      )
        await record(tx, a, 'license_change', 'effect', row.id, {
          from: { license: old.license, commercialUse: old.commercialUse },
          to: { license: row.license, commercialUse: row.commercialUse },
        });
    } else {
      const [created] = await tx
        .insert(effects)
        .values({ ...values, ...dates, authorId: s.submittedBy })
        .onConflictDoNothing({ target: effects.slug })
        .returning();
      if (!created) throw conflict('该效果标识已被使用。请提交一个新的标识。');
      row = created;
    }
    await snapshot(tx, row, a.id, s.note || '审核投稿发布');
    await tx
      .update(assets)
      .set({ effectId: row.id })
      .where(eq(assets.submissionId, id));
    await tx
      .update(submissions)
      .set({
        effectId: row.id,
        publishedVersion: row.version,
        updatedAt: new Date(),
      })
      .where(eq(submissions.id, id));
    await record(tx, a, 'publish', 'effect', row.id, {
      submissionId: id,
      version: row.version,
      status: 'published',
    });
    return {
      id: row.id,
      slug: row.slug,
      status: row.status,
      version: row.version,
    };
  });
}
export async function archive(a: Actor, id: string) {
  if (a.role !== 'admin') throw denied();
  return db.transaction(async (tx) => {
    const [e] = await tx
      .select()
      .from(effects)
      .where(eq(effects.id, id))
      .for('update');
    if (!e) throw missing();
    if (e.status !== 'published') throw conflict();
    await tx
      .update(effects)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(effects.id, id));
    await record(tx, a, 'archive', 'effect', id, {
      from: 'published',
      to: 'archived',
    });
    return { id, slug: e.slug, status: 'archived' };
  });
}
export async function changeRole(a: Actor, id: string, role: Role) {
  if (a.role !== 'admin') throw denied();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(904228)`);
    const [current] = await tx.select().from(users).where(eq(users.id, a.id));
    if (current?.role !== 'admin') throw denied();
    const [u] = await tx
      .select()
      .from(users)
      .where(eq(users.id, id))
      .for('update');
    if (!u) throw missing();
    if (id === a.id && role === 'viewer') throw denied();
    if (u.role === 'admin' && role !== 'admin') {
      const [other] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'admin'), sql`${users.id} <> ${id}`))
        .limit(1);
      if (!other) throw conflict('系统必须保留至少一个管理员。');
    }
    await tx
      .update(users)
      .set({ role, updatedAt: new Date() })
      .where(eq(users.id, id));
    if (u.role !== role)
      await record(tx, a, 'role_change', 'user', id, {
        from: u.role,
        to: role,
      });
    return { id, role };
  });
}
