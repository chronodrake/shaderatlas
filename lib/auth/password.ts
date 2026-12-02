import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
export async function hashPasswordAsync(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = (await derive(password, salt, 64)) as Buffer;
  return salt + ':' + key.toString('hex');
}
export function verifyPassword(
  password: string,
  hash: string | null | undefined,
) {
  const [salt, key] = (
    hash ?? '00000000000000000000000000000000:' + '0'.repeat(128)
  ).split(':');
  const expected = Buffer.from(key, 'hex');
  const candidate = scryptSync(password, salt, 64);
  return (
    Boolean(hash) &&
    expected.length === candidate.length &&
    timingSafeEqual(candidate, expected)
  );
}
