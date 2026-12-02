import { NextResponse, type NextRequest } from 'next/server';
export function middleware(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "'" +
      (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' https: blob:",
    "connect-src 'self'" +
      (process.env.S3_ENDPOINT
        ? ' ' + new URL(process.env.S3_ENDPOINT).origin
        : '') +
      (process.env.NODE_ENV === 'development' ? ' ws:' : ''),
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join('; ');
  const headers = new Headers(req.headers);
  headers.set('Content-Security-Policy', policy);
  headers.set('x-nonce', nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|covers|favicon.ico).*)'],
};
