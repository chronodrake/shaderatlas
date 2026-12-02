import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  args: ['--enable-unsafe-webgpu'],
});
try {
  const page = await browser.newPage({
    baseURL: process.env.TEST_BASE_URL || 'http://localhost:3000',
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
  });
  for (const slug of [
    'volumetric-cloud',
    'fluid-2d',
    'slime-gel',
    'seascape',
  ]) {
    await page.goto('/effects/' + slug);
    await page.locator('canvas[data-ready=true]').waitFor({ timeout: 30000 });
    await page.locator('.screen').evaluate((node) => {
      node.style.width = '1922px';
      node.style.height = '1082px';
    });
    await page.getByRole('combobox', { name: '画面质量' }).selectOption('high');
    await page.waitForFunction(
      () => document.querySelector('canvas')?.width === 1920,
    );
    await page.waitForTimeout(2400);
    const observations = [];
    for (let i = 0; i < 3; i++) {
      observations.push(
        await page.locator('.transport, .runtime > .numeric').allTextContents(),
      );
      await page.waitForTimeout(710);
    }
    console.log(JSON.stringify({ slug, observations }));
  }
} finally {
  await browser.close();
}
