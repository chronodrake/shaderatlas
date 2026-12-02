import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, unlink, link } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { actor } from './auth';
import { rate } from './auth/limit';
import { db } from './db';
import { assets, submissions } from './db/schema';
import {
  api,
  body,
  denied,
  invalid,
  json,
  missing,
  sameOrigin,
  uuid,
} from './http';
import { editable } from './auth/policy';
import type { IdContext } from './routes';
const types = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
} as const;
type Mime = keyof typeof types;
const kind = z.enum(['cover', 'video', 'attachment']);
const mime = z.enum([
  'image/png',
  'image/jpeg',
  'image/webp',
  'video/mp4',
  'video/webm',
]);
const localRoot = () => resolve(process.env.UPLOAD_DIR || '.uploads');
const s3Mode = () => process.env.STORAGE_DRIVER === 's3';
const bucket = () => process.env.S3_BUCKET;
const s3 = () =>
  new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || 'auto',
    forcePathStyle: true,
    credentials:
      process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
        ? {
            accessKeyId: process.env.S3_ACCESS_KEY_ID,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
          }
        : undefined,
  });
const finalKey = (id: string, type: Mime) => 'media/' + id + '.' + types[type];
const stagedKey = (id: string) => 'pending/' + id;
const localPath = (key: string) => join(localRoot(), key);
async function store(key: string, data: Uint8Array) {
  await mkdir(join(localRoot(), key.split('/')[0]), { recursive: true });
  await writeFile(localPath(key), data, { flag: 'wx' });
}
async function remove(key: string) {
  if (s3Mode())
    await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
  else
    await unlink(localPath(key)).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'ENOENT') throw e;
    });
}
async function owned(id: string, user: string) {
  const [row] = await db.select().from(assets).where(eq(assets.id, id));
  if (!row) throw missing();
  if (row.createdBy !== user) throw denied();
  return row;
}
function matches(type: Mime, b: Buffer) {
  if (type === 'image/png')
    return b
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === 'image/jpeg')
    return b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (type === 'image/webp')
    return (
      b.toString('ascii', 0, 4) === 'RIFF' &&
      b.toString('ascii', 8, 12) === 'WEBP'
    );
  if (type === 'video/mp4') return b.toString('ascii', 4, 8) === 'ftyp';
  return b.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]));
}
async function readBody(
  stream: ReadableStream<Uint8Array> | null,
  cap: number,
) {
  if (!stream) throw invalid('请求必须包含文件内容。');
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let count = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    count += next.value.length;
    if (count > cap) {
      await reader.cancel();
      throw invalid('文件超过申报大小。');
    }
    chunks.push(next.value);
  }
  return Buffer.concat(chunks);
}
export const presign = (req: Request) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor();
    await rate('asset:' + a.id, 30, 3600);
    const v = z
      .object({
        kind,
        contentType: mime,
        bytes: z.number().int().positive().max(20_000_000),
        submissionId: z.string().uuid().optional(),
        filename: z.string().max(240).optional(),
      })
      .parse(await body(req));
    if (
      (v.kind === 'cover' &&
        (!v.contentType.startsWith('image/') || v.bytes > 300_000)) ||
      (v.kind === 'video' && !v.contentType.startsWith('video/'))
    )
      throw invalid('封面必须为小于 300 KB 的图片，录屏必须为视频。');
    if (
      v.filename &&
      !v.filename.toLowerCase().endsWith('.' + types[v.contentType]) &&
      !(
        v.contentType === 'image/jpeg' &&
        v.filename.toLowerCase().endsWith('.jpeg')
      )
    )
      throw invalid('文件扩展名必须与媒体类型一致。');
    if (v.submissionId) {
      const [s] = await db
        .select()
        .from(submissions)
        .where(
          and(
            eq(submissions.id, v.submissionId),
            eq(submissions.submittedBy, a.id),
          ),
        );
      if (!s || !editable(s.status)) throw denied();
    }
    const id = randomUUID(),
      key = finalKey(id, v.contentType);
    const publicUrl = s3Mode()
      ? new URL(key, (process.env.S3_PUBLIC_URL ?? '') + '/').href
      : '/api/assets/' + id + '/file';
    const uploadUrl = s3Mode()
      ? await getSignedUrl(
          s3(),
          new PutObjectCommand({
            Bucket: bucket(),
            Key: stagedKey(id),
            ContentType: v.contentType,
            ContentLength: v.bytes,
          }),
          {
            expiresIn: 300,
            signableHeaders: new Set(['content-type', 'content-length']),
          },
        )
      : '/api/assets/' + id + '/upload';
    await db
      .insert(assets)
      .values({
        id,
        kind: v.kind,
        contentType: v.contentType,
        bytes: v.bytes,
        submissionId: v.submissionId,
        createdBy: a.id,
        url: publicUrl,
      });
    return json({ assetId: id, uploadUrl, publicUrl });
  });
export const upload = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    if (s3Mode()) throw missing();
    const a = await actor();
    const id = uuid((await c.params).id);
    const row = await owned(id, a.id);
    if (row.hash || req.headers.get('content-type') !== row.contentType)
      throw invalid('文件类型必须与预签名请求一致。');
    const data = await readBody(req.body, row.bytes);
    if (
      data.length !== row.bytes ||
      !matches(mime.parse(row.contentType), data)
    )
      throw invalid('文件大小或实际格式与申报值不一致。');
    try {
      await store(stagedKey(id), data);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      throw invalid('文件已上传。请确认该文件或申请新的上传地址。');
    }
    return new Response(null, { status: 204 });
  });
export const complete = (req: Request, c: IdContext) =>
  api(async () => {
    sameOrigin(req);
    const a = await actor();
    const id = uuid((await c.params).id);
    const { bytes } = z
      .object({ bytes: z.number().int().positive() })
      .parse(await body(req));
    return db
      .transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(assets)
          .where(eq(assets.id, id))
          .for('update');
        if (!row) throw missing();
        if (row.createdBy !== a.id) throw denied();
        if (row.hash) return json(row);
        const type = mime.parse(row.contentType),
          staged = stagedKey(id),
          key = finalKey(id, type);
        let data: Buffer;
        try {
          if (s3Mode()) {
            const obj = await s3().send(
              new GetObjectCommand({ Bucket: bucket(), Key: staged }),
            );
            if (obj.ContentLength !== row.bytes || obj.ContentType !== type)
              throw invalid('对象大小或媒体类型与申报值不一致。');
            data = await readBody(
              obj.Body?.transformToWebStream() ?? null,
              row.bytes,
            );
          } else data = await readFile(localPath(staged));
          if (
            bytes !== row.bytes ||
            data.length !== row.bytes ||
            !matches(type, data)
          )
            throw invalid('确认失败。请重新上传符合大小和媒体格式的文件。');
        } catch (err) {
          await remove(staged);
          if (err instanceof Error && 'status' in err) throw err;
          throw invalid('服务器未取得有效的上传文件。请重新上传。');
        }
        if (s3Mode())
          await s3().send(
            new PutObjectCommand({
              Bucket: bucket(),
              Key: key,
              Body: data,
              ContentType: type,
              CacheControl: 'public, max-age=31536000, immutable',
            }),
          );
        else {
          await mkdir(join(localRoot(), 'media'), { recursive: true });
          await link(localPath(staged), localPath(key)).catch(
            (e: NodeJS.ErrnoException) => {
              if (e.code !== 'EEXIST') throw e;
            },
          );
        }
        const [updated] = await tx
          .update(assets)
          .set({ hash: createHash('sha256').update(data).digest('hex') })
          .where(eq(assets.id, id))
          .returning();
        return json(updated);
      })
      .finally(async () => {
        const [r] = await db
          .select({ hash: assets.hash })
          .from(assets)
          .where(eq(assets.id, id));
        if (r?.hash) await remove(stagedKey(id)).catch(console.error);
      });
  });
export const file = (_req: Request, c: IdContext) =>
  api(async () => {
    const id = uuid((await c.params).id);
    const [row] = await db.select().from(assets).where(eq(assets.id, id));
    if (!row?.hash || s3Mode()) throw missing();
    const data = await readFile(
      localPath(finalKey(id, mime.parse(row.contentType))),
    );
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': row.contentType,
        'Content-Length': String(data.length),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });
