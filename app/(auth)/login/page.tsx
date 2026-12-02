import Link from 'next/link';
import {
  accountDestination,
  registrationEnabled,
} from '@/lib/auth/credentials';
import { AccountFrame } from '../AccountFrame';
import {
  credentialsEnabled,
  githubEnabled,
  googleEnabled,
  signIn,
} from '@/lib/auth';
import { LoginForm } from './LoginForm';
export const metadata = { title: '登录' };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const p = await searchParams;
  const next = accountDestination(p.next);
  return (
    <AccountFrame>
      <h1>登录</h1>
      {p.error && (
        <p role="alert" className="message">
          服务未能完成登录。请确认账号和授权后重试。
        </p>
      )}
      {credentialsEnabled && <LoginForm next={next} />}
      {registrationEnabled && (
        <Link href={'/register?next=' + encodeURIComponent(next)}>
          注册账号
        </Link>
      )}
      {githubEnabled && (
        <form
          action={async () => {
            'use server';
            await signIn('github', { redirectTo: next });
          }}
        >
          <button>使用 GitHub 登录</button>
        </form>
      )}
      {googleEnabled && (
        <form
          action={async () => {
            'use server';
            await signIn('google', { redirectTo: next });
          }}
        >
          <button>使用 Google 登录</button>
        </form>
      )}
      {!credentialsEnabled && !githubEnabled && !googleEnabled && (
        <p>当前站点没有配置登录方式。请联系管理员。</p>
      )}
    </AccountFrame>
  );
}
