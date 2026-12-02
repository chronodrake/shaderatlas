import type { NextRequest } from 'next/server';

import { handlers } from '@/lib/auth';
import { rate } from '@/lib/auth/limit';
import { api } from '@/lib/http';
export const GET = handlers.GET;
export function POST(req: NextRequest) {
  return api(async () => {
    const path = new URL(req.url).pathname;
    if (path.includes('/signin') || path.includes('/callback/credentials')) {
      const ip = (
        req.headers.get('x-forwarded-for') ??
        req.headers.get('x-real-ip') ??
        'local'
      )
        .split(',')
        .at(-1)
        ?.trim()
        .slice(0, 100);
      await rate('login:' + ip, 10, 60);
    }
    return handlers.POST(req);
  });
}
