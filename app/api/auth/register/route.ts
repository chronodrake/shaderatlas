import { sql } from 'drizzle-orm';

import {
  registrationEnabled,
  registrationSchema,
} from '@/lib/auth/credentials';
import { rate } from '@/lib/auth/limit';
import { hashPasswordAsync } from '@/lib/auth/password';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { api, body, conflict, denied, invalid, sameOrigin } from '@/lib/http';

export function POST(req: Request) {
  return api(async () => {
    if (!registrationEnabled) throw denied();
    sameOrigin(req);
    const ip = (
      req.headers.get('x-forwarded-for') ??
      req.headers.get('x-real-ip') ??
      'local'
    )
      .split(',')
      .at(-1)
      ?.trim()
      .slice(0, 100);
    await rate('register:' + ip, 5, 60);

    const input = registrationSchema.safeParse(await body(req));
    if (!input.success) throw invalid(input.error.issues[0].message);
    const { email, password } = input.data;
    const unavailable = '此邮箱已被使用或保留。请换一个邮箱，或登录已有账号。';
    if (email.endsWith('@shader-atlas.test')) throw conflict(unavailable);
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1);
    if (existing) throw conflict(unavailable);

    const passwordHash = await hashPasswordAsync(password);
    const [account] = await db
      .insert(users)
      .values({ email, passwordHash, role: 'viewer' })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email, role: users.role });
    if (!account) throw conflict(unavailable);
    return Response.json(account, {
      status: 201,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  });
}
