import { revalidatePath } from 'next/cache';
import { eq, and, desc, count } from 'drizzle-orm';
import { z } from 'zod';
import { actor } from './auth';
import { rate } from './auth/limit';
import { db } from './db';
import { audit, submissions, users } from './db/schema';
import { getEffect, listEffects, facets } from './db/queries';
import * as flow from './db/workflow';
import {
  api,
  body,
  json,
  Fault,
  missing,
  publicCache,
  sameOrigin,
  uuid,
} from './http';
import { roles, checks } from './validation/effect';
import { searchSchema } from './search/params';
export interface IdContext {
  params: Promise<{ id: string }>;
}
export interface SlugContext {
  params: Promise<{ slug: string }>;
}
const params = (req: Request) =>
  Object.fromEntries(new URL(req.url).searchParams);
const queryError = (error: z.ZodError) =>
  new Fault(400, 'INVALID_QUERY', '查询参数不符合格式。请检查筛选和分页。', {
    issues: error.issues,
  });
const payload = z.record(z.unknown());
const note = z.string().max(4000);
const checklist = z
  .object({
    license: z.boolean(),
    provenance: z.boolean(),
    shaderCompiles: z.boolean(),
    paramsDocumented: z.boolean(),
    performanceMeasured: z.boolean(),
    engineNotes: z.boolean(),
  })
  .strict();
const decision = z.object({
  decision: z.enum(['approve', 'request_changes', 'reject']),
  checklist,
  comment: note,
});
const id = async (c: IdContext) => uuid((await c.params).id);
const find = async (c: SlugContext) => {
  const e = await getEffect((await c.params).slug);
  if (!e) throw missing();
  return e;
};
export const effectsGET = (req: Request) =>
  api(async () => {
    const p = searchSchema.safeParse(params(req));
    if (!p.success) throw queryError(p.error);
    return json(await listEffects(p.data), publicCache);
  });
export const effectGET = (_req: Request, c: SlugContext) =>
  api(async () => json(await find(c), publicCache));
export const briefGET = (_req: Request, c: SlugContext) =>
  api(
    async () =>
      new Response((await find(c)).aiBrief, {
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, s-maxage=300',
        },
      }),
  );
export const facetsGET = () =>
  api(async () => json(await facets(), publicCache));
export const meGET = () =>
  api(async () => {
    const user = await actor();
    const [{ submissionCount }] = await db
      .select({ submissionCount: count() })
      .from(submissions)
      .where(eq(submissions.submittedBy, user.id));
    return json({ user, role: user.role, submissionCount });
  });
export const draftsGET = (req: Request) =>
  api(async () => {
    const all = z
      .enum(['true', 'false'])
      .default('false')
      .safeParse(params(req).all);
    if (!all.success) throw queryError(all.error);
    return json(await flow.ownDrafts(await actor(), all.data === 'true'));
  });
export const draftsPOST = (req: Request) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor();
    await rate('create:' + a.id, 10, 86400);
    const v = z
      .object({
        effectId: z.string().uuid().nullish(),
        payload,
        note: note.default(''),
      })
      .parse(await body(req));
    return json(await flow.createDraft(a, v.payload, v.note, v.effectId));
  });
export const draftGET = (_req: Request, c: IdContext) =>
  api(async () => json(await flow.detail(await actor(), await id(c))));
export const draftPATCH = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor();
    await rate('patch:' + a.id, 60, 3600);
    return json(
      await flow.changeDraft(
        a,
        await id(c),
        z
          .object({ payload: payload.optional(), note: note.optional() })
          .parse(await body(req)),
      ),
    );
  });
export const authorPOST =
  (action: 'submit' | 'withdraw') => (req: Request, c: IdContext) =>
    api(async () => {
      sameOrigin(req);
      const a = await actor();
      await rate('patch:' + a.id, 60, 3600);
      return json(await flow.authorAction(a, await id(c), action));
    });
export const queueGET = () =>
  api(async () => {
    await actor('reviewer');
    return json(await flow.queue());
  });
export const claimPOST = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor('reviewer');
    await rate('claim:' + a.id, 100, 3600);
    return json(await flow.claim(a, await id(c)));
  });
export const decisionPOST = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor('reviewer');
    await rate('decision:' + a.id, 100, 3600);
    const v = decision.parse(await body(req));
    if (Object.keys(v.checklist).length !== checks.length)
      throw new Fault(422, 'VALIDATION_ERROR', '审核清单应包含六项。');
    return json(
      await flow.decide(a, await id(c), v.decision, v.checklist, v.comment),
    );
  });
export const commentsPOST = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor();
    await rate('comment:' + a.id, 30, 3600);
    const v = z
      .object({ body: z.string().trim().min(1).max(4000) })
      .parse(await body(req));
    return json(await flow.leaveComment(a, await id(c), v.body));
  });
function refresh(slug: string) {
  for (const p of [
    '/',
    '/effects',
    '/effects/' + slug,
    '/api/effects',
    '/api/effects/' + slug,
    '/api/effects/' + slug + '/brief',
    '/api/facets',
  ])
    revalidatePath(p);
}
export const publishPOST = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const v = await flow.publish(await actor('admin'), await id(c));
    refresh(v.slug);
    return json(v);
  });
export const archivePOST = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const v = await flow.archive(await actor('admin'), await id(c));
    refresh(v.slug);
    return json(v);
  });
export const usersGET = () =>
  api(async () => {
    await actor('admin');
    return json(
      await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(users.email),
    );
  });
export const rolePATCH = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor('admin');
    const v = z.object({ role: z.enum(roles) }).parse(await body(req));
    return json(await flow.changeRole(a, await id(c), v.role));
  });
export const auditGET = (req: Request) =>
  api(async () => {
    await actor('admin');
    const p = z
      .object({
        targetType: z.enum(['effect', 'user', 'submission']).optional(),
        targetId: z.string().uuid().optional(),
        actorId: z.string().uuid().optional(),
        page: z.coerce.number().int().min(1).max(10000).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      })
      .safeParse(params(req));
    if (!p.success) throw queryError(p.error);
    const { targetType, targetId, actorId, page, limit } = p.data;
    return json(
      await db
        .select()
        .from(audit)
        .where(
          and(
            targetType ? eq(audit.targetType, targetType) : undefined,
            targetId ? eq(audit.targetId, targetId) : undefined,
            actorId ? eq(audit.actorId, actorId) : undefined,
          ),
        )
        .orderBy(desc(audit.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
    );
  });
