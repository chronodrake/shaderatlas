import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, client } from '../lib/db';
import { effects, users, versions } from '../lib/db/schema';
import { effectSchema, type Role } from '../lib/validation/effect';
import { effectValues, snapshot } from '../lib/db/queries';
import { hashPassword } from '../lib/auth/password';
const passFile = z
  .object({ wgslFile: z.string(), glslFile: z.string().optional() })
  .passthrough();
const sceneFile = z
  .object({ codeFile: z.string(), glslFile: z.string() })
  .passthrough();
const fileSchema = z
  .object({ passes: z.array(passFile).optional(), scene: sceneFile.optional() })
  .passthrough();
const read = (path: string) => readFile(path, 'utf8');
async function seed() {
  const local = process.env.ENABLE_CREDENTIALS === 'true';
  const password = process.env.SEED_PASSWORD;
  if (local && (!password || password.length < 12))
    throw Error('启用本地登录时必须设置至少 12 字符的 SEED_PASSWORD。');
  const hash = local && password ? hashPassword(password) : null;
  const data = await Promise.all(
    (await readdir('content/seed'))
      .filter((f) => f.endsWith('.json'))
      .map(async (name) => {
        const { passes, scene, ...content } = fileSchema.parse(
          JSON.parse(await read('content/seed/' + name)),
        );
        return effectSchema.parse({
          ...content,
          passes: passes
            ? await Promise.all(
                passes.map(async ({ wgslFile, glslFile, ...p }) => ({
                  ...p,
                  wgsl: await read(wgslFile),
                  glsl: glslFile ? await read(glslFile) : undefined,
                })),
              )
            : null,
          scene: scene
            ? {
                kind: scene.kind,
                code: await read(scene.codeFile),
                glsl: await read(scene.glslFile),
              }
            : null,
        });
      }),
  );
  const created = await db.transaction(async (tx) => {
    const people: { email: string; name: string; role: Role }[] = [
      { email: 'admin@shader-atlas.test', name: 'Shader Atlas', role: 'admin' },
    ];
    if (local)
      people.push(
        {
          email: 'reviewer@shader-atlas.test',
          name: '本地审核员',
          role: 'reviewer',
        },
        {
          email: 'contributor@shader-atlas.test',
          name: '本地贡献者',
          role: 'contributor',
        },
        {
          email: 'viewer@shader-atlas.test',
          name: '本地浏览者',
          role: 'viewer',
        },
      );
    for (const p of people)
      await tx
        .insert(users)
        .values({ ...p, passwordHash: hash })
        .onConflictDoUpdate({
          target: users.email,
          set: { passwordHash: hash },
        });
    const [system] = await tx
      .select()
      .from(users)
      .where(eq(users.email, people[0].email));
    for (const e of data) {
      const values = effectValues(e);
      const [existing] = await tx
        .select()
        .from(effects)
        .where(eq(effects.slug, e.slug))
        .for('update');
      if (existing && existing.authorId !== system.id)
        throw Error('种子 slug 已由其他作者使用：' + e.slug);
      if (existing && (existing.version > 1 || existing.status === 'archived'))
        continue;
      const [row] = existing
        ? await tx
            .update(effects)
            .set(values)
            .where(eq(effects.id, existing.id))
            .returning()
        : await tx
            .insert(effects)
            .values({
              ...values,
              authorId: system.id,
              status: 'published',
              publishedAt: new Date(),
            })
            .returning();
      const [version] = await tx
        .select()
        .from(versions)
        .where(eq(versions.effectId, row.id));
      if (!version) await snapshot(tx, row, system.id, '种子效果');
      else if (version.changelog === '种子效果')
        await tx
          .update(versions)
          .set({ snapshot: row })
          .where(and(eq(versions.effectId, row.id), eq(versions.version, 1)));
    }
    return data.length;
  });
  console.log('种子数据已校验并写入。效果数：' + created);
}
seed()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.end());
