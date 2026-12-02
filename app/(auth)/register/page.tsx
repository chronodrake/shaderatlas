import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  accountDestination,
  registrationEnabled,
} from '@/lib/auth/credentials';
import { AccountFrame } from '../AccountFrame';
import { LoginForm } from '../login/LoginForm';

export const metadata = { title: '注册' };

export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (!registrationEnabled) notFound();
  const next = accountDestination((await searchParams).next);
  return (
    <AccountFrame>
      <h1>注册</h1>
      <LoginForm next={next} register />
      <Link href={'/login?next=' + encodeURIComponent(next)}>登录已有账号</Link>
    </AccountFrame>
  );
}
