import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const baseURL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const defaults = ['volumetric-cloud', 'fluid-2d', 'slime-gel', 'seascape'];
const slugs = process.argv.length > 2 ? process.argv.slice(2) : defaults;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  args: ['--enable-unsafe-webgpu'],
});
try {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 1280, height: 720 },
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.error(m.text());
  });
  page.on('pageerror', console.error);
  await mkdir('public/covers', { recursive: true });
  for (const slug of slugs) {
    await page.goto('/effects/' + slug);
    console.log(
      slug,
      await page.locator('h1').innerText(),
      await page.evaluate(async () => {
        const a = await navigator.gpu?.requestAdapter();
        return a ? a.info : null;
      }),
    );
    await page
      .locator('canvas[data-ready=true], .runtime-status')
      .first()
      .waitFor({ timeout: 40_000 });
    const error = await page.locator('.runtime-status').count();
    if (error) {
      console.log(await page.locator('.runtime-status').innerText());
      continue;
    }
    await page.locator('.screen').evaluate((screen) => {
      Object.assign(screen.style, {
        position: 'fixed',
        inset: '0',
        border: '0',
        borderRadius: '0',
        zIndex: '10',
      });
    });
    await page.getByRole('combobox', { name: '画面质量' }).selectOption('high');
    await page.waitForTimeout(slug === 'fluid-2d' ? 4900 : 700);
    const image = join(tmpdir(), 'atlas-' + slug + '.png');
    await page.locator('canvas').screenshot({ path: image });
    execFileSync('cwebp', [
      '-quiet',
      '-resize',
      '960',
      '540',
      '-q',
      '88',
      image,
      '-o',
      'public/covers/' + slug + '.webp',
    ]);
    console.log(slug, await page.getByTestId('frame-time').innerText());
  }
} finally {
  await browser.close();
}
