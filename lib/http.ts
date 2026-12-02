import { z, ZodError } from 'zod';
export class Fault extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
    public headers?: HeadersInit,
  ) {
    super(message);
  }
}
export const denied = () =>
  new Fault(403, 'FORBIDDEN', '你的账号没有权限执行该操作。');
export const missing = () =>
  new Fault(404, 'NOT_FOUND', '系统找不到该资源。请检查地址。');
export const conflict = (message = '资源状态已改变。请刷新页面后重试。') =>
  new Fault(409, 'CONFLICT', message);
export const invalid = (message: string) =>
  new Fault(422, 'VALIDATION_ERROR', message);
export const uuid = (s: string) => {
  if (!z.string().uuid().safeParse(s).success) throw missing();
  return s;
};
export async function body(req: Request) {
  if (!req.body)
    throw new Fault(400, 'INVALID_JSON', '请求必须包含 JSON 数据。');
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0,
    json = '';
  while (true) {
    const just = await reader.read();
    if (just.done) break;
    bytes += just.value.byteLength;
    if (bytes > 1_500_000) {
      await reader.cancel();
      throw invalid('JSON 请求体必须小于 1.5 MB。');
    }
    json += decoder.decode(just.value, { stream: true });
  }
  try {
    return JSON.parse(json + decoder.decode()) as unknown;
  } catch {
    throw new Fault(400, 'INVALID_JSON', '请求体必须使用正确的 JSON 格式。');
  }
}
export const publicCache = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};
export function json(
  data: unknown,
  headers: HeadersInit = { 'Cache-Control': 'private, no-store' },
) {
  return Response.json(data, { headers });
}
export async function api(work: () => Promise<Response>) {
  try {
    return await work();
  } catch (err) {
    const e =
      err instanceof Fault
        ? err
        : err instanceof ZodError
          ? new Fault(
              422,
              'VALIDATION_ERROR',
              err.issues[0]?.message ?? '请检查表单字段。',
              { path: err.issues[0]?.path, issues: err.issues },
            )
          : new Fault(
              500,
              'INTERNAL_ERROR',
              '服务器无法处理请求。请稍后重试。',
            );
    if (e.status === 500) console.error(err);
    const headers = new Headers(e.headers);
    headers.set('Cache-Control', 'private, no-store');
    return Response.json(
      { error: { code: e.code, message: e.message, details: e.details } },
      { status: e.status, headers },
    );
  }
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (
    origin &&
    origin !== new URL(req.url).origin &&
    origin !== process.env.AUTH_URL
  )
    throw denied();
}
