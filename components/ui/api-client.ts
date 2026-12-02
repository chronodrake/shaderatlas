export async function write<T>(
  path: string,
  value?: unknown,
  method = 'POST',
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers:
      value === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: value === undefined ? undefined : JSON.stringify(value),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(
      [
        data.error?.details?.path?.join('.'),
        data.error?.message ?? '服务器未能完成该操作。请稍后重试。',
      ]
        .filter(Boolean)
        .join(' · '),
    );
  return data as T;
}
export const errorText = (err: unknown) =>
  err instanceof Error ? err.message : '服务器未能完成该操作。请稍后重试。';
