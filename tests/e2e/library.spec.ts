import { test, expect } from '@playwright/test';
import { readdir } from 'node:fs/promises';

test('新增效果显示 WebGPU 绘制帧，雪线坐标实时改变画面', async ({ page }) => {
  await page.goto('/effects');
  const gpu = await page.evaluate(async () =>
    Boolean(await navigator.gpu?.requestAdapter()),
  );
  test.skip(!gpu, '浏览器没有 WebGPU adapter。');
  const shaders = (await readdir('content/shaders/library'))
    .filter((file) => file.endsWith('.wgsl'))
    .sort();
  expect(shaders.length).toBeGreaterThanOrEqual(21);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const file of shaders) {
    const slug = file.replace(/\.wgsl$/, '');
    await test.step(slug, async () => {
      const response = await page.goto('/effects/' + slug);
      expect(response?.status()).toBe(200);
      const canvas = page.locator('canvas[data-ready=true]');
      await expect(canvas).toBeVisible();
      await expect(page.locator('.runtime-status')).toHaveCount(0);
      const cover = await page.request.get('/covers/' + slug + '.webp');
      expect(cover.ok()).toBeTruthy();
      if (slug !== 'snowy-ridge') return;
      const before = await canvas.screenshot();
      await page.getByRole('slider', { name: '低调与高调' }).fill('-2');
      await expect
        .poll(async () => Buffer.compare(before, await canvas.screenshot()))
        .not.toBe(0);
      await page.getByRole('button', { name: '重置参数' }).click();
      await expect(
        page.getByRole('slider', { name: '低调与高调' }),
      ).toHaveValue('0.1');
    });
  }
});
