import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { client, db } from '../lib/db';
async function evidence() {
  const [row] = await db.execute(sql`select
 current_setting('server_version') as postgres,
 (select count(*) from effects where status='published') as published,
 (select count(*) from effect_versions) as versions,
 (select count(*) from users) as users,
 (select count(*) from tags) as tags,
 (select count(*) from effect_tags) as effect_tags,
 (select count(*) from pg_extension where extname='pg_trgm') as pg_trgm,
 (select count(*) from pg_indexes where indexname like 'effects_%') as effect_indexes,
 (select count(*) from audit_log) as audit_entries`);
  console.log(JSON.stringify(row));
}
evidence()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.end());
