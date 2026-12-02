import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  boolean,
  bigint,
  index,
  primaryKey,
  uniqueIndex,
  customType,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  roles,
  statuses,
  licenses,
  difficulties,
  runtimes,
  type Effect,
} from '../validation/effect';
const id = () => uuid('id').defaultRandom().primaryKey();
const time = (key: string) =>
  timestamp(key, { withTimezone: true, mode: 'date' });
const created = () => time('created_at').defaultNow().notNull();
const updated = () => time('updated_at').defaultNow().notNull();
export const role = pgEnum('role', roles),
  status = pgEnum('submission_status', statuses),
  license = pgEnum('license', licenses),
  difficulty = pgEnum('difficulty', difficulties),
  runtime = pgEnum('runtime', runtimes),
  effectStatus = pgEnum('effect_status', ['draft', 'published', 'archived']),
  assetKind = pgEnum('asset_kind', ['cover', 'video', 'attachment']);
export const users = pgTable('users', {
  id: id(),
  name: text(),
  email: text().notNull().unique(),
  emailVerified: time('email_verified'),
  image: text('avatar_url'),
  role: role().default('viewer').notNull(),
  passwordHash: text('password_hash'),
  createdAt: created(),
  updatedAt: updated(),
});
const user = (name: string) => uuid(name).references(() => users.id);
export const accounts = pgTable(
  'accounts',
  {
    userId: user('user_id').notNull(),
    type: text().notNull(),
    provider: text().notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    refresh_token: text(),
    access_token: text(),
    expires_at: integer(),
    token_type: text(),
    scope: text(),
    id_token: text(),
    session_state: text(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);
export const sessions = pgTable('sessions', {
  sessionToken: text('session_token').primaryKey(),
  userId: user('user_id').notNull(),
  expires: time('expires').notNull(),
});
export const verificationTokens = pgTable(
  'verification_tokens',
  {
    identifier: text().notNull(),
    token: text().notNull(),
    expires: time('expires').notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);
const vector = customType<{ data: string }>({ dataType: () => 'tsvector' });
export const effects = pgTable(
  'effects',
  {
    id: id(),
    slug: text().notNull().unique(),
    title: text().notNull(),
    family: text().notNull(),
    summary: text().notNull(),
    status: effectStatus().notNull().default('draft'),
    runtime: runtime().notNull(),
    difficulty: difficulty().notNull(),
    engines: text().array().notNull(),
    license: license('license_spdx').notNull(),
    commercialUse: boolean('commercial_use').notNull(),
    sourceUrl: text('source_url'),
    attribution: text().notNull(),
    coverUrl: text('cover_url').notNull(),
    videoUrl: text('video_url'),
    visual: jsonb().$type<Effect['visual']>().notNull(),
    prompts: jsonb().$type<Effect['prompts']>().notNull(),
    params: jsonb().$type<Effect['params']>().notNull(),
    passes: jsonb().$type<Effect['passes']>(),
    scene: jsonb().$type<Effect['scene']>(),
    pseudocode: text().notNull(),
    ports: jsonb().$type<Effect['ports']>().notNull(),
    perf: jsonb().$type<Effect['perf']>().notNull(),
    tags: text().array().notNull(),
    goal: text().notNull(),
    acceptance: text().array().notNull(),
    aiBrief: text('ai_brief').notNull(),
    authorId: user('author_id').notNull(),
    publishedAt: time('published_at'),
    version: integer().notNull().default(1),
    searchText: text('search_text').notNull(),
    searchVector: vector('search_vector').generatedAlwaysAs(
      sql`to_tsvector('simple'::regconfig,search_text)`,
    ),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index().on(t.status, t.publishedAt.desc()),
    index().on(t.family),
    index().on(t.runtime),
    index().on(t.difficulty),
    index().on(t.license),
    index().on(t.commercialUse),
    index().using('gin', t.engines),
    index().using('gin', t.searchVector),
    index('effects_trgm_idx').using('gin', t.searchText.op('gin_trgm_ops')),
  ],
);
const effect = (name: string) => uuid(name).references(() => effects.id);
export const versions = pgTable(
  'effect_versions',
  {
    id: id(),
    effectId: effect('effect_id').notNull(),
    version: integer().notNull(),
    snapshot: jsonb().notNull(),
    changelog: text().notNull(),
    createdBy: user('created_by').notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex().on(t.effectId, t.version)],
);
export const submissions = pgTable(
  'submissions',
  {
    id: id(),
    effectId: effect('effect_id'),
    submittedBy: user('submitted_by').notNull(),
    status: status().notNull().default('draft'),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    note: text().notNull().default(''),
    reviewerId: user('reviewer_id'),
    publishedVersion: integer('published_version'),
    baseVersion: integer('base_version'),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index().on(t.status, t.updatedAt),
    index().on(t.submittedBy, t.updatedAt),
  ],
);
const submission = (name: string) =>
  uuid(name).references(() => submissions.id);
export const reviews = pgTable(
  'reviews',
  {
    id: id(),
    submissionId: submission('submission_id').notNull(),
    reviewerId: user('reviewer_id').notNull(),
    decision: text().notNull(),
    checklist: jsonb().notNull(),
    comment: text().notNull(),
    createdAt: created(),
  },
  (t) => [index().on(t.submissionId)],
);
export const comments = pgTable('review_comments', {
  id: id(),
  submissionId: submission('submission_id').notNull(),
  authorId: user('author_id').notNull(),
  body: text().notNull(),
  createdAt: created(),
});
export const assets = pgTable('assets', {
  id: id(),
  effectId: effect('effect_id'),
  submissionId: submission('submission_id'),
  kind: assetKind().notNull(),
  url: text().notNull(),
  bytes: bigint({ mode: 'number' }).notNull(),
  contentType: text('content_type').notNull(),
  hash: text(),
  createdBy: user('created_by').notNull(),
  createdAt: created(),
});
export const tags = pgTable('tags', {
  id: id(),
  slug: text().unique().notNull(),
});
export const effectTags = pgTable(
  'effect_tags',
  {
    effectId: effect('effect_id').notNull(),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id),
  },
  (t) => [primaryKey({ columns: [t.effectId, t.tagId] })],
);
export const audit = pgTable(
  'audit_log',
  {
    id: id(),
    actorId: user('actor_id').notNull(),
    action: text().notNull(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    meta: jsonb().notNull(),
    createdAt: created(),
  },
  (t) => [index().on(t.targetType, t.targetId, t.createdAt)],
);
export const limits = pgTable('rate_limits', {
  key: text().primaryKey(),
  hits: integer().notNull(),
  expires: time('expires').notNull(),
});
