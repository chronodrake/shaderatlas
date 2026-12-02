'use client';
import { useId, useState, type FormEvent } from 'react';
import { useHydrated } from '@/components/ui/use-hydrated';
import { getCsrfToken } from 'next-auth/react';
import { errorText, write } from '@/components/ui/api-client';

async function loginWithCredentials(email: string, password: string, next: string) {
  const csrfToken = await getCsrfToken();
  if (!csrfToken) throw new Error('无法建立登录请求。请刷新页面后重试。');
  const response = await fetch('/api/auth/callback/credentials', {
    method: 'POST',
    headers: { 'X-Auth-Return-Redirect': '1' },
    body: new URLSearchParams({ email, password, csrfToken, callbackUrl: next }),
  });
  if (response.status === 429) {
    const wait = Number(response.headers.get('Retry-After'));
    throw new Error(
      Number.isSafeInteger(wait) && wait > 0
        ? `登录尝试次数过多。请在 ${wait} 秒后重试。`
        : '登录尝试次数过多。请一分钟后重试。',
    );
  }
  if (!response.ok) throw new Error('服务器未能完成登录。请稍后重试。');
  const data = await response.json();
  if (typeof data?.url !== 'string') {
    throw new Error('服务器未能完成登录。请稍后重试。');
  }
  const destination = new URL(data.url, window.location.origin);
  const error = destination.searchParams.get('error');
  if (error === 'CredentialsSignin') {
    throw new Error('邮箱或密码不匹配。请检查后重试。');
  }
  if (error || destination.origin !== window.location.origin) {
    throw new Error('服务器未能完成登录。请稍后重试。');
  }
  window.location.assign(destination.href);
}

export function LoginForm({
  next,
  register = false,
}: {
  next: string;
  register?: boolean;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  const passwordHint = useId();
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const email = String(fd.get('email') ?? '')
      .trim()
      .toLowerCase();
    const password = String(fd.get('password') ?? '');
    let accountCreated = false;
    try {
      if (register) {
        await write('/api/auth/register', { email, password });
        accountCreated = true;
      }
      await loginWithCredentials(email, password, next);
    } catch (error) {
      setError(
        accountCreated
          ? '账号已创建。请前往登录页重试。' + errorText(error)
          : errorText(error),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={login} className="stack">
      {error && (
        <p role="alert" className="message">
          {error}
        </p>
      )}
      <label className="field">
        邮箱{' '}
        <input
          type="email"
          name="email"
          autoComplete="username"
          maxLength={254}
          disabled={!hydrated}
          required
        />
      </label>
      <label className="field">
        密码{' '}
        <input
          type="password"
          name="password"
          autoComplete={register ? 'new-password' : 'current-password'}
          aria-describedby={register ? passwordHint : undefined}
          minLength={register ? 12 : undefined}
          maxLength={128}
          disabled={!hydrated}
          required
        />
      </label>
      {register && <small id={passwordHint}>密码至少需要 12 个字符。</small>}
      <div>
        <button className="primary" disabled={!hydrated || busy}>
          {register ? '注册账号' : '登录账号'}
        </button>
      </div>
    </form>
  );
}
