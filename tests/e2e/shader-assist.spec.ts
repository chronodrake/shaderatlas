import { test, expect } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';

test('投稿可以从本地 GLSL 文件或粘贴文本读取源码', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('邮箱').fill('contributor@shader-atlas.test');
  await page.getByLabel('密码').fill(process.env.SEED_PASSWORD ?? '');
  await page.getByRole('button', { name: '登录账号' }).click();
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible();
  await page.goto('/submit');
  await page.getByRole('button', { name: '代码与资源' }).click();
  const file = page.getByLabel('着色器文件');
  await expect(file).toBeEnabled();
  const path = 'content/shaders/library/snowy-ridge.glsl';
  const source = (await readFile(path, 'utf8')).trim();
  await file.setInputFiles(path);
  await expect(page.getByText('着色器文件已读取。')).toBeVisible();
  await page.getByRole('button', { name: '手动填写' }).click();
  const editor = page.getByRole('textbox', { name: 'GLSL', exact: true });
  await expect(editor).toHaveValue(source);

  await file.setInputFiles({
    name: 'snowy-ridge.glsl.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('// 文件有文本扩展名\n' + source),
  });
  await expect(page.getByText('snowy-ridge.glsl.txt')).toBeVisible();
  await page.getByRole('button', { name: '手动填写' }).click();
  await expect(editor).toHaveValue('// 文件有文本扩展名\n' + source);

  await page.getByText('粘贴源码', { exact: true }).click();
  await page.getByRole('textbox', { name: '着色器源码' }).fill(source);
  await page.getByRole('button', { name: '读取源码' }).click();
  await expect(page.getByText('着色器源码已读取。')).toBeVisible();
  await page.getByRole('button', { name: '手动填写' }).click();
  await expect(editor).toHaveValue(source);
});

test('代码投稿使用真实 DeepSeek 生成字段、调整坐标并提交审核', async ({
  page,
}) => {
  test.skip(
    process.env.ATLAS_TEST_DEEPSEEK !== '1',
    '该测试仅在显式启用时调用付费 DeepSeek API。',
  );
  await page.goto('/login');
  const gpu = await page.evaluate(async () =>
    Boolean(await navigator.gpu?.requestAdapter()),
  );
  test.skip(!gpu, '浏览器没有 WebGPU adapter。');
  await page.getByLabel('邮箱').fill('contributor@shader-atlas.test');
  await page.getByLabel('密码').fill(process.env.SEED_PASSWORD ?? '');
  await page.getByRole('button', { name: '登录账号' }).click();
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible();
  await page.goto('/submit');
  const file = page.getByLabel('着色器文件');
  await expect(file).toBeEnabled();
  await file.setInputFiles({
    name: 'atlas-pulse.glsl',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'void mainImage(out vec4 c, in vec2 p){vec2 uv = p / iResolution.xy; float r=length(uv-.5); float pulse=.16+.035*sin(iTime*2.); c=vec4(vec3(.08,.45,.9)*exp(-45.*abs(r-pulse)),1.);}',
    ),
  });
  await expect(page.getByText('着色器文件已读取。')).toBeVisible();
  if (process.env.ATLAS_SCREENSHOTS === '1') {
    await mkdir('docs/screenshots/shader-library', { recursive: true });
    await page.screenshot({
      path: 'docs/screenshots/shader-library/shader-import.png',
    });
  }
  await page.getByRole('button', { name: 'AI 填写投稿' }).click();
  await expect(page.locator('.submit-form').getByRole('status')).toContainText(
    'AI 已填写草稿并保存 WebGPU 封面',
    { timeout: 80_000 },
  );
  await page.getByRole('button', { name: '许可证与提交', exact: true }).click();
  await page.getByRole('button', { name: '填写原创署名' }).click();
  await page.getByRole('button', { name: '预览效果' }).click();
  const canvas = page.locator('canvas[data-ready=true]');
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: '暂停播放' }).click();
  const frame = await canvas.screenshot();
  const warmth = page.getByRole('slider', { name: '冷色与暖色' });
  await warmth.fill('2');
  await expect
    .poll(async () => Buffer.compare(frame, await canvas.screenshot()))
    .not.toBe(0);
  await page.getByRole('button', { name: '提交审核' }).click();
  await expect(page.getByText('投稿已提交审核。')).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '撤回投稿' }).click();
  await expect(page.getByText('投稿已撤回至草稿。')).toBeVisible();
});
