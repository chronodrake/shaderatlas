import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const sample = readFileSync('.env.example', 'utf8');
writeFileSync(
  '.env',
  sample
    .replace(
      'AUTH_SECRET=\n',
      'AUTH_SECRET=' + randomBytes(32).toString('base64url') + '\n',
    )
    .replace(
      'SEED_PASSWORD=\n',
      'SEED_PASSWORD=' + randomBytes(16).toString('base64url') + '\n',
    ),
  { flag: 'wx', mode: 0o600 },
);
console.log('本地配置已写入 .env。种子账号共用该文件的 SEED_PASSWORD。');
