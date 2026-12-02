import { and, desc, eq, sql, count, inArray } from 'drizzle-orm';
import { db, type Tx } from './index';
import { effects, effectTags, tags, users, versions } from './schema';
import type { Effect } from '../validation/effect';
import type { Search } from '../search/params';
import { makeBrief } from '../brief';
import { invalid } from '../http';
const published = eq(effects.status, 'published');
const card = {
  slug: effects.slug,
  title: effects.title,
  family: effects.family,
  summary: effects.summary,
  runtime: effects.runtime,
  difficulty: effects.difficulty,
  engines: effects.engines,
  license: effects.license,
  commercialUse: effects.commercialUse,
  coverUrl: effects.coverUrl,
  perf: effects.perf,
  tags: effects.tags,
};
export type Card = Pick<typeof effects.$inferSelect, keyof typeof card>;
export async function featuredEffects(slugs: string[]) {
  const rows = await db
    .select(card)
    .from(effects)
    .where(and(published, inArray(effects.slug, slugs)));
  return slugs.flatMap((slug) => rows.filter((row) => row.slug === slug));
}
export async function listEffects(p: Search) {
  const query = p.q?.toLowerCase();
  const terms = query ? query.split(/\s+/).filter(Boolean) : [];
  const vector = query ? sql`websearch_to_tsquery('simple',${query})` : null;
  const contains = terms.map(
    (term) =>
      sql`${effects.searchText} LIKE ${'%' + term.replace(/[\\%_]/g, '\\$&') + '%'}`,
  );
  const keyword = query
    ? sql`(${effects.searchVector} @@ ${vector} OR (${sql.join(contains, sql` AND `)}) OR ${query} <% ${effects.searchText})`
    : undefined;
  const where = and(
    published,
    keyword,
    p.family ? eq(effects.family, p.family) : undefined,
    p.runtime ? eq(effects.runtime, p.runtime) : undefined,
    p.license ? eq(effects.license, p.license) : undefined,
    p.commercial
      ? eq(effects.commercialUse, p.commercial === 'true')
      : undefined,
    p.difficulty ? eq(effects.difficulty, p.difficulty) : undefined,
    p.engine
      ? sql`${effects.engines} @> ARRAY[${p.engine}]::text[]`
      : undefined,
  );
  const order =
    p.sort === 'frameMs'
      ? sql`(${effects.perf}->>'frameMs')::float ASC`
      : query && p.sort === 'relevance'
        ? sql`ts_rank(${effects.searchVector},${vector}) + word_similarity(${query},${effects.searchText}) DESC`
        : desc(effects.publishedAt);
  const [items, [{ total }]] = await Promise.all([
    db
      .select(card)
      .from(effects)
      .where(where)
      .orderBy(order, desc(effects.publishedAt), effects.slug)
      .limit(p.limit)
      .offset((p.page - 1) * p.limit),
    db.select({ total: count() }).from(effects).where(where),
  ]);
  return { items, total, page: p.page, limit: p.limit };
}
export async function getEffect(slug: string) {
  const [row] = await db
    .select({ effect: effects, author: users.name })
    .from(effects)
    .innerJoin(users, eq(users.id, effects.authorId))
    .where(and(eq(effects.slug, slug), published));
  if (!row) return null;
  const { searchText: _text, searchVector: _vector, ...content } = row.effect;
  void _text;
  void _vector;
  return { ...content, author: row.author };
}
export async function facets() {
  const rows = await db
    .select({
      family: effects.family,
      runtime: effects.runtime,
      license: effects.license,
      engine: effects.engines,
      difficulty: effects.difficulty,
    })
    .from(effects)
    .where(published);
  const counts = {
    family: {},
    runtime: {},
    license: {},
    engine: {},
    difficulty: {},
  } satisfies Record<string, Record<string, number>>;
  for (const row of rows)
    for (const key of Object.keys(counts) as (keyof typeof counts)[]) {
      const values = row[key];
      const bucket: Record<string, number> = counts[key];
      for (const value of Array.isArray(values) ? values : [values])
        bucket[value] = (bucket[value] ?? 0) + 1;
    }
  return counts as Record<keyof typeof counts, Record<string, number>>;
}
export function effectValues(effect: Effect) {
  const { aiBrief: _ignored, ...rest } = effect;
  void _ignored;
  const aiBrief = makeBrief(effect);
  if (aiBrief.length > 20000)
    throw invalid('生成的 AI brief 超过 20000 字符。请缩短参考实现或正文。');
  const searchText = [
    effect.slug,
    effect.title,
    effect.summary,
    ...effect.tags,
    effect.prompts.zh,
    effect.prompts.en,
    effect.prompts.negative,
    ...effect.prompts.variants,
    ...Object.entries(effect.ports).flatMap(([name, p]) => [
      name,
      ...p.pipeline,
      p.notes,
    ]),
  ]
    .join(' ')
    .toLowerCase();
  return { ...rest, engines: Object.keys(effect.ports), searchText, aiBrief };
}
export async function snapshot(
  tx: Tx,
  row: typeof effects.$inferSelect,
  actorId: string,
  changelog: string,
) {
  await tx
    .insert(versions)
    .values({
      effectId: row.id,
      version: row.version,
      snapshot: row,
      createdBy: actorId,
      changelog,
    });
  await tx.delete(effectTags).where(eq(effectTags.effectId, row.id));
  for (const slug of new Set(row.tags)) {
    await tx.insert(tags).values({ slug }).onConflictDoNothing();
    const [tag] = await tx.select().from(tags).where(eq(tags.slug, slug));
    await tx.insert(effectTags).values({ effectId: row.id, tagId: tag.id });
  }
}
