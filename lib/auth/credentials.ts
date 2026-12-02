import { z } from 'zod';

export const registrationEnabled =
  process.env.ENABLE_CREDENTIALS === 'true' &&
  process.env.ENABLE_EMAIL_REGISTRATION !== 'false';

export const credentialEmail = z
  .string({ required_error: '请填写邮箱地址。' })
  .trim()
  .max(254, '邮箱地址最多可填写 254 个字符。')
  .email('请填写有效的邮箱地址。')
  .transform((email) => email.toLowerCase());

export const registrationSchema = z.object({
  email: credentialEmail,
  password: z
    .string({ required_error: '请填写密码。' })
    .min(12, '密码至少需要 12 个字符。')
    .max(128, '密码最多可填写 128 个字符。'),
});

export function accountDestination(path?: string) {
  if (
    !path?.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('\\') ||
    /\s/.test(path)
  ) {
    return '/effects';
  }
  return path;
}
