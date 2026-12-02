import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { effectSchema, engines } from '../../lib/validation/effect';
import { labels } from '../../lib/i18n/zh';
import { captureUI } from './ui-screenshots';
const email = (role: string) => role + '@shader-atlas.test';
async function login(page: Page, role: string) {
  await page.goto('/login');
  await page.getByLabel('邮箱').fill(email(role));
  await page.getByLabel('密码').fill(process.env.SEED_PASSWORD ?? '');
  await page.getByRole('button', { name: '登录账号' }).click();
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible();
}
async function fillSubmission(
  page: Page,
  reference: string,
  title: string,
  slug: string,
  wgsl?: string,
) {
  const response = await page.request.get('/api/effects/' + reference);
  const effect = effectSchema.parse(await response.json());
  const fill = (label: string, value: string | number) =>
    page
      .getByRole('textbox', { name: new RegExp('^' + label) })
      .fill(String(value));
  const select = (label: string, value: string) =>
    page
      .getByRole('combobox', { name: label, exact: true })
      .selectOption(value);
  const step = (name: string) =>
    page.getByRole('button', { name, exact: true }).click();

  await expect(page.getByLabel('标题')).toHaveValue('');
  await fill('标题', title);
  await fill('效果标识', slug);
  await select('家族', effect.family);
  await select('难度', effect.difficulty);
  await fill('标签', effect.tags.join('\n'));
  await fill('技术摘要', effect.summary);
  await fill('移植目标', effect.goal);

  await step('视觉与参数');
  await fill('视觉短句', effect.visual.short);
  await fill('视觉描述', effect.visual.long);
  await fill('视觉特征', effect.visual.traits.join('\n'));
  await fill('中文提示词', effect.prompts.zh);
  await fill('英文提示词', effect.prompts.en);
  await fill('负面提示词', effect.prompts.negative);
  await fill('提示词变体', effect.prompts.variants.join('\n'));
  await page.locator('summary').getByText('高级', { exact: true }).click();
  await fill('参数 JSON', JSON.stringify(effect.params));
  await page
    .locator('summary')
    .getByText('编辑坐标与绑定', { exact: true })
    .click();
  await fill('美学坐标 JSON', JSON.stringify(effect.visual.aestheticAxes));

  await step('代码与资源');
  for (const pass of effect.passes ?? []) {
    const section = page.locator('details.foldout').filter({
      has: page
        .locator('summary')
        .getByText('Pass ' + pass.id, { exact: true }),
    });
    if (pass.id !== 'Image') await section.locator('summary').first().click();
    await section.getByRole('button', { name: '添加 Pass ' + pass.id }).click();
    await section
      .getByRole('combobox', { name: '纹理格式' })
      .selectOption(pass.format);
    await section.getByLabel('缓冲分辨率').fill(String(pass.size));
    await section
      .getByLabel('WGSL')
      .fill(pass.id === 'Image' && wgsl ? wgsl : pass.wgsl);
    if (pass.glsl) await section.getByLabel('GLSL').fill(pass.glsl);
    await section.locator('summary').getByText('高级', { exact: true }).click();
    await section.getByLabel('通道 JSON').fill(JSON.stringify(pass.channels));
    if (pass.iterations)
      await section.getByLabel('迭代次数').fill(String(pass.iterations));
  }
  await fill('算法伪代码', effect.pseudocode);
  await fill('封面 URL', effect.coverUrl);
  for (const engine of engines) {
    const section = page
      .locator('.fields')
      .filter({
        has: page.getByRole('heading', {
          name: labels.engine[engine],
          exact: true,
        }),
      })
      .last();
    const port = effect.ports[engine];
    await section.getByLabel('管线').fill(port.pipeline.join(', '));
    await section.getByLabel('引擎说明').fill(port.notes);
    if (port.snippet)
      await section.getByLabel('引擎代码片段').fill(port.snippet);
  }

  await step('许可证与提交');
  await select('许可证', effect.license);
  if (effect.sourceUrl) await fill('原始出处 URL', effect.sourceUrl);
  await fill('署名与授权说明', effect.attribution);
  await fill('参考 GPU', effect.perf.gpu);
  await fill('分辨率', effect.perf.resolution);
  await select('画面质量', effect.perf.quality);
  await select('性能数据类型', effect.perf.kind);
  await fill('帧时间（ms）', effect.perf.frameMs);
  await fill('性能测试条件', effect.perf.notes);
  await fill('验收条件', effect.acceptance.join('\n'));
}

async function error(
  request: APIRequestContext,
  path: string,
  status: number,
  method = 'GET',
  data?: unknown,
) {
  const response = await request.fetch(path, { method, data });
  expect(response.status()).toBe(status);
  expect(await response.json()).toHaveProperty('error.code');
  return response;
}
test('公开 API 查询、筛选、分页、brief 和错误契约', async ({ request }) => {
  const response = await request.get('/api/effects?limit=2&page=2&sort=newest');
  expect(response.ok()).toBeTruthy();
  expect(response.headers()['cache-control']).toContain('s-maxage=60');
  expect((await response.json()).items).toHaveLength(2);
  for (const [q, slug] of [
    ['云', 'volumetric-cloud'],
    ['fluid', 'fluid-2d'],
    ['slime', 'slime-gel'],
    ['Seascape', 'seascape'],
    ['Jacobi', 'fluid-2d'],
    ['Renderer Feature', 'fluid-2d'],
  ]) {
    const res = await request.get('/api/effects?q=' + encodeURIComponent(q));
    expect(res.ok()).toBeTruthy();
    expect(
      (await res.json()).items.map((item: { slug: string }) => item.slug),
    ).toContain(slug);
  }
  const subset = await request.get(
    '/api/effects?family=fluid&engine=unity&commercial=true&license=CC-BY-4.0&runtime=fullscreen&difficulty=intermediate',
  );
  expect(
    (await subset.json()).items.map((e: { slug: string }) => e.slug),
  ).toContain('fluid-2d');
  expect((await (await request.get('/api/facets')).json()).runtime).toEqual({
    fullscreen: 26,
    scene: 1,
  });
  const brief = await request.get('/api/effects/fluid-2d/brief');
  expect(brief.headers()['content-type']).toContain('text/markdown');
  for (const section of [
    '目标',
    '视觉',
    '提示词',
    '参数',
    '算法',
    '参考实现',
    '引擎映射',
    '约束',
    '验收',
    '许可证',
  ])
    expect(await brief.text()).toContain('## ' + section);
  await error(request, '/api/effects?limit=51', 400);
  await error(request, '/api/me', 401);
  await error(request, '/api/submissions', 401, 'POST', { payload: {} });
  await error(request, '/api/assets/presign', 401, 'POST', {});
  await error(request, '/api/submissions/shader-assist', 401, 'POST', {});
  await error(request, '/api/effects/missing-atlas-effect', 404);
});
test('邮箱注册后直接登录，退出后可以重新登录', async ({ page, request }) => {
  const email = 'atlas-signup-' + Date.now() + '@example.test';
  const password = ' atlas 测试 password %+=& 2026 ';
  const endpoint = '/api/auth/register';
  await error(request, endpoint, 422, 'POST', { email, password: 'short' });
  await error(request, endpoint, 409, 'POST', {
    email: 'admin@shader-atlas.test',
    password,
  });

  await page.goto('/login?next=%2Feffects%2Fseascape');
  await page.getByRole('link', { name: '注册账号' }).click();
  await expect(
    page.getByRole('heading', { name: '注册', exact: true }),
  ).toBeVisible();
  await page.getByLabel('邮箱', { exact: true }).fill(email.toUpperCase());
  await page.getByLabel('密码', { exact: false }).fill(password);
  await page.getByRole('button', { name: '注册账号' }).click();
  await expect(page).toHaveURL(/\/effects\/seascape$/);
  expect(await (await page.request.get('/api/me')).json()).toMatchObject({
    user: { email, role: 'viewer' },
  });
  await page.goto('/submit');
  await page.getByLabel('标题').fill('注册账号的草稿');
  await page.getByRole('button', { name: '保存草稿' }).click();
  await expect(page.getByText('草稿已保存。')).toBeVisible();
  await error(page.request, '/api/review/queue', 403);
  await error(request, endpoint, 409, 'POST', {
    email: email.toUpperCase(),
    password,
  });

  await page.getByRole('button', { name: '退出登录' }).click();
  await expect(
    page.getByRole('link', { name: '登录', exact: true }),
  ).toBeVisible();
  await page.goto('/login');
  await page.getByLabel('邮箱').fill(email);
  await page.getByLabel('密码').fill(password.trim());
  await page.getByRole('button', { name: '登录账号' }).click();
  await expect(page.getByText('邮箱或密码不匹配。请检查后重试。')).toBeVisible();
  await error(page.request, '/api/me', 401);
  await page.getByLabel('密码').fill(password);
  await page.getByRole('button', { name: '登录账号' }).click();
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible();
});

test('浏览者投稿、上传、撤回，审核员审核，管理员发布和下架', async ({
  browser,
  baseURL,
}) => {
  const make = async () => {
    const c = await browser.newContext({ baseURL });
    return c.newPage();
  };
  const author = await make(),
    reviewer = await make(),
    admin = await make(),
    other = await make();
  const runId = Date.now();
  const title = '二维流体反馈 ' + runId.toString(36).slice(-5),
    slug = 'review-flow-' + runId;
  await login(author, 'viewer');
  await error(author.request, '/api/review/queue', 403);
  await author.goto('/submit');
  await captureUI(author, 'submit');
  await fillSubmission(author, 'fluid-2d', title, slug);
  await author.getByRole('button', { name: '保存草稿' }).click();
  await expect(author.getByText('草稿已保存。')).toBeVisible();
  const id = new URL(author.url()).searchParams.get('id');
  expect(id).toBeTruthy();
  const path = '/api/submissions/' + id;
  await author.reload();
  await expect(author.getByLabel('标题')).toHaveValue(title);
  const source = await (await author.request.get(path)).json();
  await author.request.patch(path, { data: { payload: { slug, title } } });
  await error(author.request, path + '/submit', 422, 'POST');
  await author.request.patch(path, { data: { payload: source.payload } });
  await author.getByRole('button', { name: '代码与资源' }).click();
  await author.getByLabel('封面文件').setInputFiles({
    name: 'fluid.webp',
    mimeType: 'image/webp',
    buffer: await readFile('public/covers/fluid-2d.webp'),
  });
  await expect(author.getByText('文件已上传并保存到草稿。')).toBeVisible();
  await author.getByRole('button', { name: '许可证与提交' }).click();
  if (process.env.ATLAS_SCREENSHOTS === '1')
    await author.screenshot({
      path: 'docs/screenshots/submit-edit.png',
      fullPage: true,
    });
  await author.getByRole('button', { name: '预览效果' }).click();
  await expect(author.getByRole('heading', { name: '效果预览' })).toBeVisible();
  await author.getByRole('button', { name: '关闭预览' }).click();
  await author.getByRole('button', { name: '提交审核' }).click();
  await expect(author.getByText('投稿已提交审核。')).toBeVisible();
  author.once('dialog', (dialog) => dialog.accept());
  await author.getByRole('button', { name: '撤回投稿' }).click();
  await expect(author.getByText('投稿已撤回至草稿。')).toBeVisible();
  await author.getByRole('button', { name: '许可证与提交' }).click();
  await author.getByRole('button', { name: '提交审核' }).click();
  await expect(author.getByText('投稿已提交审核。')).toBeVisible();
  if (process.env.ATLAS_SCREENSHOTS === '1') {
    await author.screenshot({ path: 'docs/screenshots/submit.png' });
  }
  await login(other, 'contributor');
  await error(other.request, path, 403);
  await error(other.request, path, 403, 'PATCH', { note: '越权修改' });
  await error(other.request, path + '/submit', 403, 'POST');
  await error(other.request, path + '/withdraw', 403, 'POST');
  await error(other.request, '/api/assets/presign', 403, 'POST', {
    kind: 'cover',
    contentType: 'image/webp',
    bytes: 100,
    submissionId: id,
  });
  await other.getByRole('button', { name: '退出登录' }).click();
  await expect(
    other.getByRole('link', { name: '登录', exact: true }),
  ).toBeVisible();
  const me = await other.request.get('/api/me');
  expect(me.status()).toBe(401);
  await login(reviewer, 'reviewer');
  await error(reviewer.request, '/api/admin/users', 403);
  const reviewPath = '/api/review/' + id;
  await reviewer.goto('/review?id=' + id);
  await reviewer.getByRole('button', { name: '领取投稿' }).click();
  await expect(
    reviewer.getByRole('heading', { name: '检查清单' }),
  ).toBeVisible();
  await expect(
    reviewer.locator('details').filter({ hasText: '效果预览' }),
  ).not.toHaveAttribute('open', '');
  await captureUI(reviewer, 'review');
  const preview = reviewer.locator('summary').filter({ hasText: '效果预览' });
  await preview.click();
  await expect(
    reviewer.getByRole('button', { name: '复制 AI brief' }),
  ).toBeVisible();
  await preview.click();
  const checks = {
    license: true,
    provenance: true,
    shaderCompiles: true,
    paramsDocumented: true,
    performanceMeasured: true,
    engineNotes: true,
  };
  await error(reviewer.request, reviewPath + '/decision', 422, 'POST', {
    decision: 'approve',
    checklist: { ...checks, license: false },
    comment: '',
  });
  const meReviewer = await (await reviewer.request.get('/api/me')).json();
  const own = await (
    await reviewer.request.post('/api/submissions', {
      data: { payload: { ...source.payload, slug: 'self-' + slug } },
    })
  ).json();
  await reviewer.request.post('/api/submissions/' + own.id + '/submit');
  await error(
    reviewer.request,
    '/api/review/' + own.id + '/claim',
    403,
    'POST',
  );
  await reviewer.request.post('/api/submissions/' + own.id + '/withdraw');
  await reviewer.getByLabel('评论内容').fill('参数与参考源码已核对。');
  await reviewer.getByRole('button', { name: '发表评论' }).click();
  await expect(reviewer.getByText('参数与参考源码已核对。')).toBeVisible();
  for (const checkbox of await reviewer.getByRole('checkbox').all())
    await checkbox.check();
  if (process.env.ATLAS_SCREENSHOTS === '1')
    await reviewer.screenshot({
      path: 'docs/screenshots/review.png',
      fullPage: true,
    });
  await reviewer.getByRole('button', { name: '通过审核' }).click();
  await expect(reviewer.getByText('投稿已通过审核。')).toBeVisible();
  await login(admin, 'admin');
  await admin.goto('/admin');
  await expect(
    admin.getByRole('heading', { name: '效果状态', exact: true }),
  ).toBeVisible();
  await captureUI(admin, 'admin');
  admin.on('dialog', (d) => d.accept());
  const pending = admin.getByRole('row').filter({ hasText: title }).first();
  await pending.getByRole('button', { name: '发布效果' }).click();
  const catalog = admin
    .locator('#catalog')
    .getByRole('row')
    .filter({ hasText: title });
  await expect(catalog.getByText('已发布')).toBeVisible();
  const published = await admin.request.get('/api/effects/' + slug);
  expect(published.ok()).toBeTruthy();
  const e = await published.json();
  expect(e.version).toBe(1);
  const after = await (await author.request.get(path)).json();
  expect(after.status).toBe('approved');
  expect(after.publishedVersion).toBe(1);
  await catalog.getByRole('button', { name: '下架效果' }).click();
  await expect(catalog.getByText('已下架')).toBeVisible();
  await error(admin.request, '/api/effects/' + slug, 404);
  expect((await admin.request.get('/effects/' + slug)).status()).toBe(404);
  const roleRoute = '/api/admin/users/' + meReviewer.user.id;
  await error(reviewer.request, roleRoute, 403, 'PATCH', { role: 'admin' });
  expect(
    (
      await admin.request.patch(roleRoute, { data: { role: 'contributor' } })
    ).ok(),
  ).toBeTruthy();
  await error(reviewer.request, '/api/review/queue', 403);
  expect(
    (await admin.request.patch(roleRoute, { data: { role: 'reviewer' } })).ok(),
  ).toBeTruthy();
  const audit = await (
    await admin.request.get('/api/admin/audit?targetId=' + e.id)
  ).json();
  expect(audit.map((v: { action: string }) => v.action)).toEqual([
    'archive',
    'publish',
  ]);
  for (const page of [author, reviewer, admin, other])
    await page.context().close();
});
test('登录限流包含 Retry-After，登录页显示等待时间', async ({ page, request }) => {
  const headers = { 'X-Forwarded-For': 'atlas-e2e-' + Date.now() };
  const { csrfToken } = await (await request.get('/api/auth/csrf')).json();
  for (let i = 0; i < 10; i++)
    await request.post('/api/auth/callback/credentials', {
      headers,
      form: { email: 'invalid@example.test', password: 'invalid', csrfToken },
      maxRedirects: 0,
    });
  const limited = await request.post('/api/auth/callback/credentials', {
    headers,
    form: { email: 'invalid@example.test', password: 'invalid', csrfToken },
    maxRedirects: 0,
  });
  expect(limited.status()).toBe(429);
  expect(Number(limited.headers()['retry-after'])).toBeGreaterThan(0);
  expect(await limited.json()).toHaveProperty('error.code', 'RATE_LIMITED');
  await page.setExtraHTTPHeaders(headers);
  await page.goto('/login');
  await page.getByLabel('邮箱').fill('invalid@example.test');
  await page.getByLabel('密码').fill('invalid');
  await page.getByRole('button', { name: '登录账号' }).click();
  await expect(page.getByText(/登录尝试次数过多。请在 \d+ 秒后重试。/)).toBeVisible();
});

test('投稿预览记录 WGSL 编译错误行', async ({ page }) => {
  await page.goto('/effects');
  const gpu = await page.evaluate(async () =>
    Boolean(await navigator.gpu?.requestAdapter()),
  );
  test.skip(!gpu, '浏览器没有 WebGPU adapter。');
  await login(page, 'contributor');
  await page.goto('/submit');
  await fillSubmission(
    page,
    'volumetric-cloud',
    '编译诊断',
    'compile-diagnostic',
    'fn shade(uv:vec2f)->vec4f {\n let broken = ;\n return vec4f(uv,0,1);\n}',
  );
  await page.getByRole('button', { name: '预览效果' }).click();
  await expect(page.locator('.runtime-status')).toContainText('第 2 行');
  await expect(
    page.getByRole('button', { name: '复制错误信息' }),
  ).toBeVisible();
  if (process.env.ATLAS_SCREENSHOTS === '1')
    await page.screenshot({
      path: 'docs/screenshots/shader-error.png',
      fullPage: true,
    });
});

test('退回后作者可重新提交，拒绝后投稿结束', async ({ browser, baseURL }) => {
  const author = await (await browser.newContext({ baseURL })).newPage();
  const reviewer = await (await browser.newContext({ baseURL })).newPage();
  try {
    await login(author, 'contributor');
    await login(reviewer, 'reviewer');
    const ref = await (
      await author.request.get('/api/effects/volumetric-cloud')
    ).json();
    const { id } = await (
      await author.request.post('/api/submissions', {
        data: { payload: { ...ref, slug: 'decision-' + Date.now() } },
      })
    ).json();
    const path = '/api/submissions/' + id,
      review = '/api/review/' + id;
    const checklist = {
      license: false,
      provenance: false,
      shaderCompiles: false,
      paramsDocumented: false,
      performanceMeasured: false,
      engineNotes: false,
    };
    for (const [decision, state] of [
      ['request_changes', 'changes_requested'],
      ['reject', 'rejected'],
    ]) {
      expect((await author.request.post(path + '/submit')).ok()).toBeTruthy();
      expect(
        (await reviewer.request.post(review + '/claim')).ok(),
      ).toBeTruthy();
      const outcome = await reviewer.request.post(review + '/decision', {
        data: { decision, checklist, comment: '审核员已记录检查结果。' },
      });
      expect(outcome.ok()).toBeTruthy();
      expect((await outcome.json()).status).toBe(state);
    }
    await error(author.request, path + '/submit', 409, 'POST');
  } finally {
    await author.context().close();
    await reviewer.context().close();
  }
});
