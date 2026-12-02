import 'dotenv/config';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { db, client } from '../lib/db';
migrate(db, { migrationsFolder: 'migrations' })
  .then(() => console.log('迁移已完成。'))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.end());
