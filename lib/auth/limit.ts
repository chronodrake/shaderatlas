import { sql } from 'drizzle-orm';
import { db } from '../db';
import { Fault } from '../http';
export async function rate(key: string, max: number, seconds: number) {
  const [row] = await db.execute<{ hits: number; retry: number }>(sql`
 INSERT INTO rate_limits(key,hits,expires) VALUES(${key},1,now()+${seconds}*interval '1 second')
 ON CONFLICT(key) DO UPDATE SET
 hits=CASE WHEN rate_limits.expires<=now() THEN 1 ELSE LEAST(rate_limits.hits+1,${max + 1}) END,
 expires=CASE WHEN rate_limits.expires<=now() THEN excluded.expires ELSE rate_limits.expires END
 RETURNING hits, greatest(1,ceil(extract(epoch from expires-now())))::int AS retry`);
  if (row.hits > max)
    throw new Fault(
      429,
      'RATE_LIMITED',
      '系统已限制请求次数。请在等待时间结束后重试。',
      undefined,
      { 'Retry-After': String(row.retry) },
    );
}
