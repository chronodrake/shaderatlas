import { mkdir } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';

const viewports = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
];

export async function captureUI(page: Page, name: string) {
  if (process.env.ATLAS_UI_SCREENSHOTS !== '1') return;
  const initial = page.viewportSize();
  const dir = 'docs/screenshots/ui-polish';
  await mkdir(dir, { recursive: true });
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (
      name === 'detail' &&
      (await page.locator('canvas[data-ready=true]').count())
    ) {
      await expect(page.getByTestId('frame-time')).toContainText('ms');
      await expect
        .poll(() =>
          page.locator('canvas').evaluate((canvas) => {
            const rendered = canvas as HTMLCanvasElement;
            return (
              rendered.width > 0 &&
              rendered.width <= rendered.clientWidth * window.devicePixelRatio
            );
          }),
        )
        .toBe(true);
    }
    if (viewport.width === 390) {
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(viewport.width);
    }
    await page.screenshot({
      path:
        dir +
        '/' +
        name +
        '-' +
        viewport.width +
        'x' +
        viewport.height +
        '.png',
      animations: 'disabled',
    });
  }
  if (initial) await page.setViewportSize(initial);
}
