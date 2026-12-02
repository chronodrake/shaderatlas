import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { captureUI } from './ui-screenshots';
const slugs = ['volumetric-cloud', 'fluid-2d', 'slime-gel', 'seascape'];
test('公开工作台、复制、移动端搜索及可选截图', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  if (process.env.ATLAS_SCREENSHOTS === '1')
    await mkdir('docs/screenshots', { recursive: true });
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Shader Atlas', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.featured-list .card')).toHaveCount(3);
  await expect(
    page.getByRole('link', { name: '海面 · Seascape', exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('frame-time')).toHaveCount(0);
  if (process.env.ATLAS_UI_SCREENSHOTS === '1') {
    await page
      .locator('canvas[data-ready=true], .runtime-status')
      .first()
      .waitFor();
    await captureUI(page, 'home');
    await page.goto('/effects');
    await captureUI(page, 'effects');
    await page.goto('/login');
    await captureUI(page, 'login');
  }
  if (process.env.ATLAS_SCREENSHOTS === '1') {
    await page
      .locator('canvas[data-ready=true], .runtime-status')
      .first()
      .waitFor();
    await page.screenshot({ path: 'docs/screenshots/home.png' });
  }
  for (const slug of slugs) {
    await page.goto('/effects/' + slug);
    if (
      slug === 'volumetric-cloud' &&
      process.env.ATLAS_UI_SCREENSHOTS === '1'
    ) {
      await page
        .locator('canvas[data-ready=true], .runtime-status')
        .first()
        .waitFor();
      await captureUI(page, 'detail');
    }
    await page
      .getByRole('button', { name: '复制 AI brief', exact: true })
      .click();
    await expect(page.getByText('内容已复制到剪贴板。')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      '## 引擎映射',
    );
    await page.getByRole('button', { name: '复制代码', exact: true }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /atlasFragment|slimeMaterial/,
    );
    await page.getByRole('button', { name: '复制提示词', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .not.toContain('atlasFragment');
    if (process.env.ATLAS_SCREENSHOTS === '1') {
      await page
        .locator('canvas[data-ready=true], .runtime-status')
        .first()
        .waitFor();
      await page.screenshot({ path: 'docs/screenshots/' + slug + '.png' });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/effects');
  await page.getByRole('searchbox').fill('fluid');
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(
    page.getByRole('link', { name: '打开效果：二维流体' }),
  ).toBeVisible();
  await page.getByRole('link', { name: '打开效果：二维流体' }).click();
  await expect(
    page.getByText('你可以在桌面端使用完整参数面板。'),
  ).toBeVisible();
  await page.getByRole('button', { name: '复制 AI brief' }).click();
  await expect(page.getByText('内容已复制到剪贴板。')).toBeVisible();
});
test('四个 WebGPU 效果绘制非空帧，参数和指针改变画面', async ({ page }) => {
  await page.goto('/effects');
  const adapter = await page.evaluate(async () =>
    Boolean(await navigator.gpu?.requestAdapter()),
  );
  test.skip(!adapter, '浏览器没有 WebGPU adapter。');
  for (const slug of slugs) {
    await page.goto('/effects/' + slug);
    const canvas = page.locator('canvas');
    await expect(canvas).toHaveAttribute('data-ready', 'true', {
      timeout: 30_000,
    });
    await expect(page.getByTestId('frame-time')).toContainText('ms', {
      timeout: 20_000,
    });
    await page.getByRole('combobox', { name: '画面质量' }).selectOption('low');
    await expect(page.locator('.runtime-status')).toHaveCount(0);
    if (slug === 'seascape') {
      await page.getByRole('button', { name: '暂停播放' }).click();
      await expect(page.getByText('限非商用', { exact: true })).toBeVisible();
      await expect(
        page.getByText('Alexander Alekseev（TDM）', { exact: true }),
      ).toBeVisible();
    }
    const frame = await canvas.screenshot();
    if (slug === 'volumetric-cloud')
      await page
        .getByRole('slider', { name: '云量', exact: true })
        .fill('0.12');
    else if (slug === 'fluid-2d') {
      const r = await canvas.boundingBox();
      if (r) {
        await page.mouse.move(r.x + r.width * 0.15, r.y + r.height * 0.2);
        await page.mouse.down();
        await page.mouse.move(r.x + r.width * 0.8, r.y + r.height * 0.7, {
          steps: 10,
        });
        await page.mouse.up();
      }
    } else {
      const name = slug === 'seascape' ? '浪高' : '厚度';
      await page.getByRole('slider', { name, exact: true }).fill('0.12');
    }
    await expect
      .poll(async () => Buffer.compare(frame, await canvas.screenshot()))
      .not.toBe(0);
    if (slug !== 'seascape')
      await page.getByRole('button', { name: '暂停播放' }).click();
    await expect(page.getByRole('button', { name: '播放演示' })).toBeVisible();
  }
});
test('无 WebGPU 时使用封面且保留复制动作', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'gpu', {
      get: () => undefined,
      configurable: true,
    }),
  );
  await page.goto('/effects/volumetric-cloud');
  await expect(page.locator('.runtime-status')).toContainText(
    '当前浏览器未提供 WebGPU',
  );
  await expect(page.getByAltText('体积云封面')).toBeVisible();
  if (process.env.ATLAS_SCREENSHOTS === '1')
    await page.screenshot({ path: 'docs/screenshots/webgpu-fallback.png' });
  await expect(
    page.getByRole('button', { name: '复制 AI brief' }),
  ).toBeVisible();
});

test('详情页滚动到概览时，参数面板与正文保持分离', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/effects/volumetric-cloud');
  await page
    .locator('canvas[data-ready=true], .runtime-status')
    .first()
    .waitFor();
  const toolbar = page.getByRole('group', { name: '复制工具栏' });
  const params = page.locator('aside.params');
  const coverage = params.getByRole('slider', { name: '云量', exact: true });
  await expect(coverage).toBeVisible();

  for (const top of [320, 140]) {
    await toolbar.evaluate(
      (element, top) =>
        window.scrollBy(0, element.getBoundingClientRect().top - top),
      top,
    );
    await expect
      .poll(async () => {
        const [panel, tools] = await Promise.all([
          params.boundingBox(),
          toolbar.boundingBox(),
        ]);
        return panel && tools ? tools.y - (panel.y + panel.height) : -1;
      })
      .toBeGreaterThanOrEqual(0);
  }
  await expect(
    page.getByRole('columnheader', { name: '帧时间预算' }),
  ).toBeInViewport();

  await page.setViewportSize({ width: 390, height: 844 });
  const toggle = page.getByRole('button', { name: '展开参数' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(coverage).toBeHidden();
  await toggle.click();
  await expect(coverage).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
});

test('复制反馈维持布局，标签页和表单支持键盘', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/effects/volumetric-cloud');
  const toolbar = page.getByRole('group', { name: '复制工具栏' });
  const copy = toolbar.getByRole('button', { name: '复制代码' });
  await page
    .locator('canvas[data-ready=true], .runtime-status')
    .first()
    .waitFor();
  await copy.focus();
  const box = await copy.boundingBox();
  const siblings = await toolbar.boundingBox();
  await page.keyboard.press('Enter');
  const copied = toolbar.getByRole('button', { name: '已复制' });
  await expect(copied).toBeVisible();
  await expect(copied).toBeFocused();
  await expect(copied).toHaveCSS('outline-style', 'solid');
  await expect(copied).toHaveCSS('outline-width', '2px');
  expect(await copied.boundingBox()).toEqual(box);
  expect(await toolbar.boundingBox()).toEqual(siblings);
  await expect(
    page.getByRole('status').filter({ hasText: '内容已复制到剪贴板。' }),
  ).toBeVisible();
  await expect(copy).toBeVisible({ timeout: 2200 });
  await expect(page.getByText('内容已复制到剪贴板。')).toHaveCount(0, {
    timeout: 3200,
  });

  await page.getByRole('tab', { name: '概览' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: '提示词' })).toBeFocused();
  await expect(page.getByRole('tab', { name: '提示词' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('End');
  await expect(page.getByRole('tabpanel')).toContainText('许可证');

  await page.goto('/effects');
  const search = page.getByRole('searchbox');
  await search.focus();
  await page.keyboard.type('fluid');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('link', { name: '打开效果：二维流体' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: '移除搜索词 fluid' }),
  ).toBeVisible();
  await page.getByRole('combobox', { name: '排序' }).selectOption('frameMs');
  await page.getByRole('button', { name: '应用排序' }).click();
  await expect(page).toHaveURL(/q=fluid.*sort=frameMs/);
  await page.getByRole('link', { name: '移除搜索词 fluid' }).click();
  await expect(page).not.toHaveURL(/q=fluid/);
  await expect(page.getByRole('combobox', { name: '排序' })).toHaveValue(
    'frameMs',
  );
});
