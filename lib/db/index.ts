import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema';
const globalDb = globalThis as typeof globalThis & {
  atlasSQL?: ReturnType<typeof postgres>;
};
export const client =
  globalDb.atlasSQL ??
  postgres(process.env.DATABASE_URL ?? 'postgres://localhost/shader_atlas', {
    prepare: false,
    max: 6,
  });
if (process.env.NODE_ENV !== 'production') globalDb.atlasSQL = client;
export const db = drizzle(client, { schema });
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
