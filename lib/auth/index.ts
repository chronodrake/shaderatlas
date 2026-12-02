import NextAuth from 'next-auth';
import type { Provider } from 'next-auth/providers';
import Credentials from 'next-auth/providers/credentials';
import GitHub from 'next-auth/providers/github';
import Google from 'next-auth/providers/google';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db';
import { users, accounts, sessions, verificationTokens } from '../db/schema';
import { Fault, denied } from '../http';
import { hasRole } from './policy';
import { verifyPassword } from './password';
import { credentialEmail } from './credentials';
import type { Role } from '../validation/effect';
export const credentialsEnabled = process.env.ENABLE_CREDENTIALS === 'true';
export const githubEnabled = Boolean(
  process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET,
);
export const googleEnabled = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);
const providers: Provider[] = [];
if (githubEnabled) providers.push(GitHub);
if (googleEnabled) providers.push(Google);
if (credentialsEnabled)
  providers.push(
    Credentials({
      credentials: { email: { type: 'email' }, password: { type: 'password' } },
      async authorize(raw) {
        const parsed = z
          .object({
            email: credentialEmail,
            password: z.string().min(1).max(128),
          })
          .safeParse(raw);
        if (!parsed.success) return null;
        const [u] = await db
          .select()
          .from(users)
          .where(eq(users.email, parsed.data.email))
          .limit(1);
        return verifyPassword(parsed.data.password, u?.passwordHash) && u
          ? { id: u.id, email: u.email, name: u.name, image: u.image }
          : null;
      },
    }),
  );
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  callbacks: {
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
export async function actor(minimum: Role = 'viewer') {
  const session = await auth();
  if (!session?.user?.id)
    throw new Fault(401, 'UNAUTHORIZED', '你需要登录后才能执行该操作。');
  const [u] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, session.user.id));
  if (!u) throw new Fault(401, 'UNAUTHORIZED', '登录会话已失效。请重新登录。');
  if (!hasRole(u.role, minimum)) throw denied();
  return u;
}
