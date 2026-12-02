import './globals.css';
import { headers } from 'next/headers';
import Link from 'next/link';
import { auth, signOut } from '@/lib/auth';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { Toast } from '@/components/ui/Toast';
import { SiteNav } from '@/components/ui/SiteNav';
import { hasRole } from '@/lib/auth/policy';
export const metadata = {
  title: { default: 'Shader Atlas', template: '%s · Shader Atlas' },
  description: 'WebGPU 效果和引擎移植参考。',
};
export const dynamic = 'force-dynamic';
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await headers();
  const session = await auth();
  const [account] = session?.user?.id
    ? await db
        .select({ role: users.role, name: users.name })
        .from(users)
        .where(eq(users.id, session.user.id))
    : [];
  const source = process.env.SOURCE_REPOSITORY_URL;
  return (
    <html lang="zh-CN">
      <body>
        <header className="site">
          <div className="site-inner">
            <Link href="/" className="brand">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path
                  d="m12 3 9 5-9 5-9-5 9-5Z M3 12l9 5 9-5 M3 16l9 5 9-5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
              Shader Atlas
            </Link>
            <SiteNav
              review={Boolean(account && hasRole(account.role, 'reviewer'))}
              admin={account?.role === 'admin'}
            />
            <div className="site-account">
              {account ? (
                <form
                  action={async () => {
                    'use server';
                    await signOut({ redirectTo: '/' });
                  }}
                >
                  <button className="sm" aria-label="退出登录">
                    <span className="long-account">退出登录</span>
                    <span className="short-account" aria-hidden="true">
                      退出
                    </span>
                  </button>
                </form>
              ) : (
                <Link className="button primary login-link" href="/login">
                  登录
                </Link>
              )}
            </div>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site">
          <div className="site-inner">
            <Link href="/about">许可证与投稿规则</Link>
            <Link href="/submit">投稿</Link>
            <a href={source || '/source'}>源码</a>
          </div>
        </footer>
        <Toast />
      </body>
    </html>
  );
}
