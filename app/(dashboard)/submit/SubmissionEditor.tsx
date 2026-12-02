'use client';
import { useRef, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  shadeEntry,
  imagePass,
  gradeParams,
  gradeControls,
  withGrade,
} from '@/lib/shader-import';
import { EffectWorkspace } from '@/components/effect/EffectWorkspace';
import { useHydrated } from '@/components/ui/use-hydrated';
import { StatusBadge } from '@/components/ui/Badge';
import { Comments, type Comment } from '@/components/ui/Comments';
import { errorText, write } from '@/components/ui/api-client';
import { editable } from '@/lib/auth/policy';
import { makeBrief } from '@/lib/brief';
import { labels } from '@/lib/i18n/zh';
import {
  difficulties,
  effectSchema,
  contentSchema,
  engines,
  families,
  licenses,
  passIds,
  runtimes,
  axisControlSchema,
  paramSchema,
  type AxisControl,
  type Effect,
  type Status,
} from '@/lib/validation/effect';
const steps = ['基本信息', '视觉与参数', '代码与资源', '许可证与提交'];
const value = (raw: unknown) =>
  typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : '';
const object = (raw: unknown): Record<string, unknown> =>
  raw !== null && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
const lines = (s: string) =>
  s
    .split('\n')
    .map((v) => v.trim())
    .filter(Boolean);
const print = (x: unknown) =>
  x === undefined ? '' : JSON.stringify(x, null, 2);
const present = (text: string) =>
  text.trim() ? (JSON.parse(text) as unknown) : undefined;
const init = {
  runtime: 'fullscreen',
  family: 'volumetric',
  difficulty: 'intermediate',
  license: 'CC-BY-4.0',
  commercialUse: true,
  visual: { traits: [], aestheticAxes: {} },
  prompts: { variants: [] },
  params: [],
  ports: {},
  perf: { quality: 'high', kind: 'budget' },
  tags: [],
  acceptance: [],
  sourceUrl: null,
};
type Draft = {
  id: string;
  status: Status;
  payload: Record<string, unknown>;
  note: string;
  comments: Comment[];
  reviews: { decision: string; comment: string }[];
};
type Entry = { id: string; status: Status; title: string; updatedAt: string };
const sourceLanguages = ['glsl', 'wgsl'] as const;
type SourceLanguage = (typeof sourceLanguages)[number];
const sourceLimit = 48_000;
export function SubmissionEditor({
  submission,
  baseEffect,
  effectId,
  author,
  drafts,
  aiConfigured,
}: {
  submission?: Draft;
  baseEffect?: Effect;
  effectId?: string;
  author: string;
  drafts: Entry[];
  aiConfigured: boolean;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [data, setData] = useState<Record<string, unknown>>(
    () => submission?.payload ?? baseEffect ?? init,
  );
  const [step, setStep] = useState(0),
    [draftId, setDraftId] = useState(submission?.id),
    [status, setStatus] = useState<Status>(submission?.status ?? 'draft'),
    [note, setNote] = useState(submission?.note ?? ''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [assisting, setAssisting] = useState(false),
    [imported, setImported] = useState<{
      filename: string;
      language: SourceLanguage;
      source: string;
    }>(),
    [preview, setPreview] = useState<Effect | null>(null);
  const [pastedSource, setPastedSource] = useState('');
  const [pastedLanguage, setPastedLanguage] = useState<SourceLanguage>('glsl');
  const [savedEntry, setSavedEntry] = useState<Entry>();
  const entries = savedEntry
    ? [savedEntry, ...drafts.filter((draft) => draft.id !== savedEntry.id)]
    : drafts;
  const heading = useRef<HTMLHeadingElement>(null);
  function goToStep(next: number) {
    setStep(next);
    heading.current?.focus();
  }
  function recordSave(
    id: string,
    nextStatus: Status = status,
    title = value(data.title),
  ) {
    setSavedEntry({
      id,
      status: nextStatus,
      title,
      updatedAt: new Date().toISOString(),
    });
  }
  const [paramsJson, setParamsJson] = useState(() => print(data.params));
  const [axesJson, setAxesJson] = useState(() =>
    print(object(data.visual).aestheticAxes),
  );
  const [controlsJson, setControlsJson] = useState(() =>
    print(object(data.visual).axisControls),
  );
  const [channels, setChannels] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Array.isArray(data.passes)
        ? data.passes.map((raw) => {
            const p = object(raw);
            return [value(p.id), print(p.channels)];
          })
        : [],
    ),
  );
  const set = (key: string, v: unknown) =>
    setData((old) => ({ ...old, [key]: v }));
  const inside = (key: string, field: string, v: unknown) =>
    setData((old) => ({ ...old, [key]: { ...object(old[key]), [field]: v } }));
  const group = (key: string) => object(data[key]);
  const isEditable = editable(status);
  const [localErrors, setLocalErrors] = useState<string[]>([]);
  const ps = Array.isArray(data.passes) ? data.passes.map(object) : [];
  function updatePass(id: string, field: string, v: unknown) {
    const pass = ps.find((p) => p.id === id);
    const meta = pass ?? {
      id,
      kind: id === 'Image' ? 'image' : 'buffer',
      format: 'rgba16float',
      size: 'viewport',
      channels: [],
      wgsl: '',
    };
    set('passes', [...ps.filter((p) => p.id !== id), { ...meta, [field]: v }]);
  }
  function prepare(strict = false) {
    let params: unknown, axes: unknown, controls: unknown;
    const failures: string[] = [];
    try {
      params = present(paramsJson);
    } catch {
      failures.push('参数必须是有效的 JSON 数组。');
    }
    try {
      axes = present(axesJson);
      controls = present(controlsJson);
    } catch {
      failures.push('美学坐标须使用 JSON 对象，参数绑定须使用 JSON 数组。');
    }
    const passes =
      data.runtime === 'fullscreen'
        ? ps.map((p) => {
            try {
              return {
                ...p,
                channels: present(channels[value(p.id)] ?? '[]') ?? [],
              };
            } catch {
              failures.push(p.id + ' 的通道必须是有效的 JSON 数组。');
              return p;
            }
          })
        : null;
    if (failures.length) throw Error(failures.join(' '));
    const draft = {
      ...data,
      aiBrief: undefined,
      sourceUrl: data.sourceUrl || null,
      videoUrl: data.videoUrl || null,
      params,
      visual: {
        ...group('visual'),
        aestheticAxes: axes,
        axisControls: controls,
      },
      passes,
      scene:
        data.runtime === 'scene' ? { kind: 'slime', ...group('scene') } : null,
    };
    if (strict) {
      const result = effectSchema.safeParse(draft);
      setLocalErrors(
        result.success
          ? []
          : result.error.issues.map(
              (i) => i.path.join('.') + ' · ' + i.message,
            ),
      );
      if (!result.success) throw Error('投稿有待修正的字段。请按列表修改。');
    }
    return draft;
  }
  async function save(payload: Record<string, unknown> = prepare()) {
    if (draftId) {
      await write('/api/submissions/' + draftId, { payload, note }, 'PATCH');
      recordSave(draftId, status, value(payload.title));
      return draftId;
    }
    const newDraft = await write<{ id: string }>('/api/submissions', {
      effectId,
      payload,
      note,
    });
    setDraftId(newDraft.id);
    recordSave(newDraft.id, status, value(payload.title));
    window.history.replaceState(null, '', '/submit?id=' + newDraft.id);
    return newDraft.id;
  }
  async function action(task: 'save' | 'preview' | 'submit' | 'withdraw') {
    setMessage('');
    setLocalErrors([]);
    setBusy(true);
    try {
      if (task === 'preview') {
        const valid = effectSchema.parse(isEditable ? prepare(true) : data);
        setPreview({ ...valid, aiBrief: makeBrief(valid) });
        return;
      }
      if (task === 'save') {
        await save();
        setMessage('草稿已保存。');
        return;
      }
      if (task === 'submit') {
        prepare(true);
        const id = await save();
        await write('/api/submissions/' + id + '/submit');
        setStatus('submitted');
        recordSave(id, 'submitted');
        setMessage('投稿已提交审核。');
        return;
      }
      if (
        draftId &&
        window.confirm('撤回后，该投稿将移出审核队列并恢复为草稿。')
      ) {
        await write('/api/submissions/' + draftId + '/withdraw');
        setStatus('draft');
        recordSave(draftId, 'draft');
        setMessage('投稿已撤回至草稿。');
      }
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function saveAsset(
    file: File,
    kind: 'cover' | 'video',
    payload: Record<string, unknown> = prepare(),
  ) {
    const id = await save(payload);
    const asset = await write<{
      assetId: string;
      uploadUrl: string;
      publicUrl: string;
    }>('/api/assets/presign', {
      kind,
      contentType: file.type,
      bytes: file.size,
      filename: file.name,
      submissionId: id,
    });
    const response = await fetch(asset.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    });
    if (!response.ok)
      throw Error('服务器未能接收该文件。请检查类型和大小后重试。');
    await write('/api/assets/' + asset.assetId + '/complete', {
      bytes: file.size,
    });
    const field = kind === 'cover' ? 'coverUrl' : 'videoUrl';
    await write(
      '/api/submissions/' + id,
      { payload: { ...payload, [field]: asset.publicUrl }, note },
      'PATCH',
    );
    set(field, asset.publicUrl);
  }
  async function upload(
    event: ChangeEvent<HTMLInputElement>,
    kind: 'cover' | 'video',
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      await saveAsset(file, kind);
      setMessage('文件已上传并保存到草稿。');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }
  function selectSource(
    filename: string,
    language: SourceLanguage,
    text: string,
  ) {
    const source = text.trim();
    if (!source || source.length > sourceLimit || source.includes('\0'))
      throw Error('着色器须为 1 至 48,000 字符的纯文本。');
    setImported({ filename, language, source });
    setMessage('着色器文件已读取。');
  }
  async function readSource(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    setImported(undefined);
    setBusy(true);
    setMessage('');
    try {
      const extension = file.name.match(
        /\.(wgsl|glsl|frag|fs|fsh)(?:\.txt)?$/i,
      )?.[1];
      if (!extension)
        throw Error('请选择 WGSL 或 GLSL 文件，或直接粘贴源码并选择语言。');
      if (file.size > sourceLimit * 4)
        throw Error('每个着色器文件最多 48,000 字符。');
      const source = await file.text();
      selectSource(
        file.name,
        extension.toLowerCase() === 'wgsl' ? 'wgsl' : 'glsl',
        source,
      );
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  function readPastedSource() {
    setImported(undefined);
    try {
      selectSource(
        '粘贴的 ' + pastedLanguage.toUpperCase() + ' 源码',
        pastedLanguage,
        pastedSource,
      );
      setMessage('着色器源码已读取。');
    } catch (error) {
      setMessage(errorText(error));
    }
  }
  function applyPatch(patch: Partial<Effect>) {
    setData((old) => ({
      ...old,
      ...patch,
      ...(effectId ? { slug: old.slug } : {}),
    }));
    if (patch.params) setParamsJson(print(patch.params));
    if (patch.visual) {
      setAxesJson(print(patch.visual.aestheticAxes));
      setControlsJson(print(patch.visual.axisControls));
    }
    if (patch.passes)
      setChannels(
        Object.fromEntries(patch.passes.map((p) => [p.id, print(p.channels)])),
      );
    setPreview(null);
  }
  function importManually() {
    if (!imported) return;
    if (imported.language === 'wgsl' && !shadeEntry.test(imported.source)) {
      setMessage('WGSL 文件须提供 fn shade(uv: vec2f) -> vec4f。');
      return;
    }
    if (imported.language === 'glsl') {
      const current = ps.find((p) => p.id === 'Image');
      setData((old) => ({
        ...old,
        runtime: 'fullscreen',
        scene: null,
        passes: [
          ...ps.filter((p) => p.id !== 'Image'),
          { ...imagePass(''), ...current, glsl: imported.source },
        ],
      }));
      setMessage('GLSL 已填入参考代码。请填写网页运行所需的 WGSL。');
    } else {
      const current = ps.find((p) => p.id === 'Image');
      setData((old) => ({
        ...old,
        runtime: 'fullscreen',
        scene: null,
        passes: [
          ...ps.filter((p) => p.id !== 'Image'),
          { ...imagePass(imported.source), ...current, wgsl: imported.source },
        ],
      }));
      setMessage('WGSL 已填入 Image pass。你可以继续填写投稿。');
    }
    setImported(undefined);
    goToStep(2);
  }
  async function fillWithAI() {
    if (!imported) return;
    if (
      (ps.length || value(data.summary)) &&
      !window.confirm(
        'AI 将替换当前代码、参数和效果说明。要继续填写，请确认替换。',
      )
    )
      return;
    setBusy(true);
    setAssisting(true);
    setMessage('');
    try {
      const { patch } = await write<{ patch: Partial<Effect> }>(
        '/api/submissions/shader-assist',
        {
          mode: 'fill',
          language: imported.language,
          source: imported.source,
          title: value(data.title),
        },
      );
      if (!patch.passes || !patch.params || !patch.visual)
        throw Error('系统未收到完整的 AI 草稿。请重试。');
      const suggestedPerf = {
        gpu: '桌面 WebGPU 设备',
        resolution: '1920×1080',
        quality: 'high' as const,
        kind: 'budget' as const,
        frameMs: 16.7,
        notes:
          '此帧时间是 60 fps 的目标预算。审核前可以在实际设备上记录 GPU 耗时。',
      };
      if (!perf.frameMs) patch.perf = suggestedPerf;
      if (effectId) patch.slug = value(data.slug);
      applyPatch(patch);
      goToStep(1);
      const payload = { ...prepare(), ...patch };
      if (!data.coverUrl && patch.runtime === 'fullscreen') {
        const { captureCover } = await import(
          '@/components/effect/capture-cover'
        );
        const file = await captureCover({
          runtime: patch.runtime,
          params: patch.params,
          passes: patch.passes,
        }).catch(async (error: unknown) => {
          await save(payload);
          setMessage(
            'AI 已填写草稿。请在代码与资源中检查封面。' + errorText(error),
          );
          return null;
        });
        if (file) {
          await saveAsset(file, 'cover', payload);
          setMessage(
            'AI 已填写草稿并保存 WebGPU 封面。请预览效果并核对署名与授权。',
          );
        }
      } else {
        await save(payload);
        setMessage('AI 已填写并保存草稿。请预览效果并核对署名与授权。');
      }
      setImported(undefined);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setAssisting(false);
      setBusy(false);
    }
  }
  async function generateAxes() {
    setBusy(true);
    setAssisting(true);
    setMessage('');
    try {
      const params = paramSchema.array().parse(present(paramsJson) ?? []);
      const sources = (
        data.runtime === 'scene'
          ? [value(group('scene').code)]
          : ps.map((p) => value(p.wgsl))
      ).filter(Boolean);
      const result = await write<{
        aestheticAxes: Record<string, number>;
        axisControls: AxisControl[];
      }>('/api/submissions/shader-assist', {
        mode: 'axes',
        title: value(data.title),
        description: value(visual.long) || value(visual.short),
        sources,
        params,
      });
      const existing = axisControlSchema
        .array()
        .safeParse(present(controlsJson) ?? []);
      const fallback = existing.success ? existing.data : [];
      const mapped = [
        ...result.axisControls,
        ...fallback.filter(
          (control) =>
            params.some((p) => p.key === control.param) &&
            !result.axisControls.some((item) => item.axis === control.axis),
        ),
      ];
      const image = ps.find((p) => p.id === 'Image');
      const wgsl = value(image?.wgsl);
      if (
        data.runtime === 'fullscreen' &&
        shadeEntry.test(wgsl) &&
        !wgsl.includes('atlasUngradedShade') &&
        params.length <= 29 &&
        !gradeParams.some((grade) =>
          params.some(
            (p) => p.key === grade.key || p.uniform === grade.uniform,
          ),
        )
      ) {
        updatePass('Image', 'wgsl', withGrade(wgsl));
        setParamsJson(print([...params, ...gradeParams]));
        mapped.push(
          ...gradeControls.filter(
            (control) => !mapped.some((item) => item.axis === control.axis),
          ),
        );
      }
      setAxesJson(print(result.aestheticAxes));
      setControlsJson(print(mapped));
      setMessage('AI 已填入美学坐标与参数绑定。');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setAssisting(false);
      setBusy(false);
    }
  }
  async function createCover() {
    setBusy(true);
    setMessage('');
    try {
      const payload = prepare();
      const parsed = contentSchema.shape.params.parse(payload.params);
      const passes = contentSchema.shape.passes.parse(payload.passes);
      const { captureCover } = await import(
        '@/components/effect/capture-cover'
      );
      const file = await captureCover({
        runtime: 'fullscreen',
        params: parsed,
        passes,
      });
      await saveAsset(file, 'cover', payload);
      setMessage('WebGPU 封面已生成并保存到草稿。');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  function field(
    label: string,
    v: unknown,
    change: (s: string) => void,
    opts: {
      max?: number;
      area?: boolean;
      hint?: string;
      optional?: boolean;
      placeholder?: string;
      disabled?: boolean;
    } = {},
  ) {
    const { max = 300, area, hint, optional, placeholder, disabled } = opts;
    const props = {
      value: value(v),
      onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        change(e.target.value),
      maxLength: max,
      'aria-required': !optional,
      placeholder,
      disabled,
    };
    return (
      <label className={'field ' + (area ? 'wide' : '')}>
        <span>
          {label}{' '}
          {!optional && (
            <span className="required" aria-hidden="true">
              *
            </span>
          )}
        </span>
        {area ? <textarea {...props} rows={4} /> : <input {...props} />}
        {hint && <small>{hint}</small>}
      </label>
    );
  }
  function select(
    label: string,
    v: unknown,
    choices: readonly string[],
    names: Record<string, string>,
    change: (s: string) => void,
  ) {
    return (
      <label className="field">
        {label}
        <select value={value(v)} onChange={(e) => change(e.target.value)}>
          {choices.map((x) => (
            <option key={x} value={x}>
              {names[x] ?? x}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const text = (
    key: string,
    label: string,
    opts?: Parameters<typeof field>[3],
  ) => field(label, data[key], (s) => set(key, s), opts);
  const visual = group('visual'),
    prompts = group('prompts'),
    perf = group('perf'),
    ports = group('ports');
  return (
    <div className="work-grid">
      <aside className="stack sticky-side submit-side">
        <Link className="button primary" href="/submit">
          新建投稿
        </Link>
        <div className="stack panel draft-panel">
          <div className="spread">
            <h2>我的投稿</h2>
            <button
              className="ghost sm"
              type="button"
              onClick={() => router.refresh()}
            >
              刷新投稿
            </button>
          </div>
          {entries.length ? (
            <nav className="work-list" aria-label="我的投稿">
              {entries.map((draft) => (
                <Link
                  className="work-item"
                  key={draft.id}
                  aria-current={draftId === draft.id}
                  href={'/submit?id=' + draft.id}
                >
                  <strong>{draft.title || '未命名投稿'}</strong>
                  <div className="spread">
                    <StatusBadge status={draft.status} />
                    <time className="muted" dateTime={draft.updatedAt}>
                      {draft.updatedAt.slice(0, 16).replace('T', ' ')} UTC
                    </time>
                  </div>
                </Link>
              ))}
            </nav>
          ) : (
            <p className="muted">你还没有保存草稿。</p>
          )}
        </div>
        {isEditable && (
          <nav aria-label="投稿步骤" className="step-nav">
            {steps.map((label, index) => (
              <button
                key={label}
                type="button"
                className="step-button"
                aria-current={step === index ? 'step' : undefined}
                disabled={busy}
                onClick={() => goToStep(index)}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </aside>
      <div className="stack submit-main">
        <section className="stack panel submit-form">
          {isEditable && (
            <h2 ref={heading} tabIndex={-1}>
              {steps[step]}
            </h2>
          )}
          <div className="message" role="status">
            <div>
              <StatusBadge status={status} />
            </div>
            {busy ? (
              <p>
                {assisting ? 'DeepSeek 正在分析着色器。' : '系统正在处理投稿。'}
              </p>
            ) : message ? (
              <p>{message}</p>
            ) : !isEditable ? (
              <p>当前投稿不可编辑。</p>
            ) : null}
            {localErrors.length > 0 && (
              <ul className="list-disc pl-5">
                {localErrors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </div>
          {isEditable && (
            <fieldset disabled={!hydrated || busy} className="fields">
              {(step === 0 || step === 2) && (
                <section
                  className="wide stack shader-import"
                  aria-labelledby="shader-import-title"
                >
                  <h3 id="shader-import-title">导入着色器</h3>
                  <label className="field">
                    着色器文件
                    <input
                      type="file"
                      onChange={(event) => void readSource(event)}
                    />
                  </label>
                  <small>
                    你可以导入 .wgsl、.glsl、.frag、.fs 或 .fsh
                    文件。文件最多包含 48,000 字符。
                  </small>
                  <details className="advanced">
                    <summary>粘贴源码</summary>
                    <div className="fields">
                      {select(
                        '源码语言',
                        pastedLanguage,
                        sourceLanguages,
                        { glsl: 'GLSL', wgsl: 'WGSL' },
                        (language) =>
                          setPastedLanguage(
                            language === 'wgsl' ? 'wgsl' : 'glsl',
                          ),
                      )}
                      {field('着色器源码', pastedSource, setPastedSource, {
                        area: true,
                        max: sourceLimit,
                        optional: true,
                      })}
                      <div className="wide">
                        <button type="button" onClick={readPastedSource}>
                          读取源码
                        </button>
                      </div>
                    </div>
                  </details>
                  {imported && <p>{imported.filename}</p>}
                  {imported && (
                    <div className="row">
                      {aiConfigured && (
                        <button
                          className="primary"
                          type="button"
                          onClick={() => void fillWithAI()}
                        >
                          AI 填写投稿
                        </button>
                      )}
                      <button type="button" onClick={importManually}>
                        手动填写
                      </button>
                    </div>
                  )}
                  {aiConfigured ? (
                    <small>
                      AI 填写会将着色器代码发送给
                      DeepSeek。请确认你有权分享源码。
                    </small>
                  ) : (
                    <small>
                      服务器配置 DeepSeek API Key 后，你可以用 AI 填写投稿。
                    </small>
                  )}
                </section>
              )}
              {step === 0 && (
                <>
                  {text('title', '标题')}
                  {text('slug', '效果标识', {
                    max: 90,
                    placeholder: 'volumetric-cloud',
                    disabled: Boolean(effectId),
                  })}
                  {select('家族', data.family, families, labels.family, (s) =>
                    set('family', s),
                  )}
                  {select(
                    '运行时',
                    data.runtime,
                    runtimes,
                    labels.runtime,
                    (s) => set('runtime', s),
                  )}
                  {select(
                    '难度',
                    data.difficulty,
                    difficulties,
                    labels.difficulty,
                    (s) => set('difficulty', s),
                  )}
                  {field(
                    '标签',
                    Array.isArray(data.tags) ? data.tags.join('\n') : '',
                    (v) => set('tags', lines(v)),
                    {
                      max: 1800,
                      area: true,
                      hint: '每行写一个由小写字母、数字和连字符组成的标签。',
                    },
                  )}
                  {text('summary', '技术摘要', { area: true })}
                  {text('goal', '移植目标', { area: true, max: 8000 })}
                </>
              )}
              {step === 1 && (
                <>
                  {field('视觉短句', visual.short, (s) =>
                    inside('visual', 'short', s),
                  )}
                  {field(
                    '视觉描述',
                    visual.long,
                    (s) => inside('visual', 'long', s),
                    { area: true, max: 8000 },
                  )}
                  {field(
                    '视觉特征',
                    Array.isArray(visual.traits)
                      ? visual.traits.join('\n')
                      : '',
                    (s) => inside('visual', 'traits', lines(s)),
                    { area: true, hint: '每行填写一个特征。' },
                  )}
                  {field(
                    '中文提示词',
                    prompts.zh,
                    (s) => inside('prompts', 'zh', s),
                    { area: true, max: 8000 },
                  )}
                  {field(
                    '英文提示词',
                    prompts.en,
                    (s) => inside('prompts', 'en', s),
                    { area: true, max: 8000 },
                  )}
                  {field(
                    '负面提示词',
                    prompts.negative,
                    (s) => inside('prompts', 'negative', s),
                    { area: true, max: 8000 },
                  )}
                  {field(
                    '提示词变体',
                    Array.isArray(prompts.variants)
                      ? prompts.variants.join('\n')
                      : '',
                    (s) => inside('prompts', 'variants', lines(s)),
                    { area: true, hint: '每行填写一个变体，至少填写两行。' },
                  )}
                  <section className="wide stack shader-import">
                    <div className="spread">
                      <h3>美学坐标</h3>
                      {aiConfigured && (
                        <button
                          type="button"
                          onClick={() => void generateAxes()}
                        >
                          分析坐标
                        </button>
                      )}
                    </div>
                    {aiConfigured && (
                      <small>
                        系统会将当前视觉描述、代码和参数发送给 DeepSeek。
                      </small>
                    )}
                    <details className="advanced">
                      <summary>编辑坐标与绑定</summary>
                      <div className="fields">
                        {field('美学坐标 JSON', axesJson, setAxesJson, {
                          area: true,
                          max: 6000,
                          hint: '坐标对象中的每个值须在 −2 至 2 之间。',
                        })}
                        {field('参数绑定 JSON', controlsJson, setControlsJson, {
                          area: true,
                          optional: true,
                          max: 6000,
                          hint: '每项用 axis 指定坐标、param 指定数值参数。可用 inverse 反转方向。',
                        })}
                      </div>
                    </details>
                  </section>
                  <details className="advanced wide">
                    <summary>高级</summary>
                    <div className="fields">
                      {field('参数 JSON', paramsJson, setParamsJson, {
                        area: true,
                        max: 48000,
                        hint: '参数数组字段为 key、label、type、default、uniform、group；数值参数另需 min 和 max。',
                      })}
                    </div>
                  </details>
                </>
              )}
              {step === 2 && (
                <>
                  {data.runtime === 'fullscreen' ? (
                    <div className="wide stack">
                      {passIds.map((id) => {
                        const p = ps.find((x) => x.id === id);
                        return (
                          <details
                            className="foldout"
                            key={id}
                            open={id === 'Image'}
                          >
                            <summary>Pass {id}</summary>
                            {!p ? (
                              <button
                                type="button"
                                onClick={() => updatePass(id, 'wgsl', '')}
                              >
                                添加 Pass {id}
                              </button>
                            ) : (
                              <div className="fields">
                                {select(
                                  '纹理格式',
                                  p.format,
                                  ['rgba16float', 'rgba8unorm'],
                                  {},
                                  (s) => updatePass(id, 'format', s),
                                )}
                                {field(
                                  '缓冲分辨率',
                                  p.size,
                                  (s) =>
                                    updatePass(
                                      id,
                                      'size',
                                      s === 'viewport' ? s : Number(s),
                                    ),
                                  {
                                    max: 8,
                                    hint: '填写 viewport 或 16 至 2048 的整数。',
                                  },
                                )}
                                {field(
                                  'WGSL',
                                  p.wgsl,
                                  (s) => updatePass(id, 'wgsl', s),
                                  {
                                    area: true,
                                    max: 96000,
                                    hint: '源码必须定义 shade(uv: vec2f) → vec4f。',
                                  },
                                )}
                                {field(
                                  'GLSL',
                                  p.glsl,
                                  (s) => updatePass(id, 'glsl', s || undefined),
                                  { area: true, max: 96000, optional: true },
                                )}
                                <details className="advanced wide">
                                  <summary>高级</summary>
                                  {field(
                                    '迭代次数',
                                    p.iterations,
                                    (s) =>
                                      updatePass(
                                        id,
                                        'iterations',
                                        s ? Number(s) : undefined,
                                      ),
                                    {
                                      max: 2,
                                      optional: true,
                                      hint: '迭代次数可填 1 至 40 的整数。',
                                    },
                                  )}
                                  {field(
                                    '通道 JSON',
                                    channels[id] ?? '[]',
                                    (s) =>
                                      setChannels((old) => ({
                                        ...old,
                                        [id]: s,
                                      })),
                                    {
                                      area: true,
                                      max: 2400,
                                      hint: '数组最多四项，每项用 source 指定 Pass 或 none。',
                                    },
                                  )}
                                </details>
                                <div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      set(
                                        'passes',
                                        ps.filter((p) => p.id !== id),
                                      )
                                    }
                                  >
                                    移除 Pass {id}
                                  </button>
                                </div>
                              </div>
                            )}
                          </details>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      {field(
                        'Three.js TSL 参考',
                        group('scene').code,
                        (s) => inside('scene', 'code', s),
                        {
                          area: true,
                          max: 96000,
                          hint: '场景演示使用内置 Slime 材质，参考源码供移植。',
                        },
                      )}
                      {field(
                        'GLSL 参考',
                        group('scene').glsl,
                        (s) => inside('scene', 'glsl', s),
                        { area: true, max: 96000 },
                      )}
                    </>
                  )}
                  {text('pseudocode', '算法伪代码', { area: true, max: 8000 })}
                  {text('coverUrl', '封面 URL')}
                  {data.runtime === 'fullscreen' && ps.some((p) => p.wgsl) && (
                    <div className="wide">
                      <button type="button" onClick={() => void createCover()}>
                        生成封面
                      </button>
                    </div>
                  )}

                  {text('videoUrl', '录屏 URL', { optional: true })}
                  <label className="field">
                    封面文件
                    <input
                      type="file"
                      accept="image/webp,image/png,image/jpeg"
                      onChange={(e) => void upload(e, 'cover')}
                    />
                    <small>封面图片不得超过 300 KB。</small>
                  </label>
                  <label className="field">
                    录屏文件
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      onChange={(e) => void upload(e, 'video')}
                    />
                    <small>录屏文件不得超过 20 MB。</small>
                  </label>
                  {engines.map((engine) => {
                    const port = object(ports[engine]);
                    const update = (field: string, v: unknown) =>
                      inside('ports', engine, { ...port, [field]: v });
                    return (
                      <div key={engine} className="wide fields">
                        <h3 className="wide">{labels.engine[engine]}</h3>
                        {field(
                          '管线',
                          Array.isArray(port.pipeline)
                            ? port.pipeline.join(', ')
                            : '',
                          (s) =>
                            update(
                              'pipeline',
                              s
                                .split(',')
                                .map((x) => x.trim())
                                .filter(Boolean),
                            ),
                          { hint: '多项管线用英文逗号分隔。' },
                        )}
                        {field(
                          '引擎说明',
                          port.notes,
                          (s) => update('notes', s),
                          { area: true, max: 8000 },
                        )}
                        {field(
                          '引擎代码片段',
                          port.snippet,
                          (s) => update('snippet', s || null),
                          { area: true, max: 96000, optional: true },
                        )}
                      </div>
                    );
                  })}
                </>
              )}
              {step === 3 && (
                <>
                  {select('许可证', data.license, licenses, {}, (s) => {
                    set('license', s);
                    if (!['OTHER', 'AUTHOR-GRANT'].includes(s))
                      set('commercialUse', !s.includes('-NC-'));
                  })}
                  <label className="field">
                    <span>允许商用</span>
                    <input
                      type="checkbox"
                      checked={data.commercialUse === true}
                      disabled={
                        !['OTHER', 'AUTHOR-GRANT'].includes(value(data.license))
                      }
                      onChange={(e) => set('commercialUse', e.target.checked)}
                    />
                  </label>
                  {text('sourceUrl', '原始出处 URL', { optional: true })}
                  <div className="wide">
                    <button
                      type="button"
                      onClick={() =>
                        set(
                          'attribution',
                          `${author} 创作此着色器，并同意按所选许可证发布。`,
                        )
                      }
                    >
                      填写原创署名
                    </button>
                  </div>
                  {text('attribution', '署名与授权说明', {
                    area: true,
                    max: 8000,
                  })}
                  {field('参考 GPU', perf.gpu, (s) => inside('perf', 'gpu', s))}
                  {field(
                    '分辨率',
                    perf.resolution,
                    (s) => inside('perf', 'resolution', s),
                    { placeholder: '1920×1080' },
                  )}
                  {select(
                    '画面质量',
                    perf.quality,
                    ['low', 'medium', 'high'],
                    labels.quality,
                    (s) => inside('perf', 'quality', s),
                  )}
                  {select(
                    '性能数据类型',
                    perf.kind,
                    ['budget', 'measured'],
                    { budget: '目标预算', measured: '实测' },
                    (s) => inside('perf', 'kind', s),
                  )}
                  {field('帧时间（ms）', perf.frameMs, (s) =>
                    inside('perf', 'frameMs', Number(s)),
                  )}
                  {field(
                    '性能测试条件',
                    perf.notes,
                    (s) => inside('perf', 'notes', s),
                    { area: true, max: 8000 },
                  )}
                  {field(
                    '验收条件',
                    Array.isArray(data.acceptance)
                      ? data.acceptance.join('\n')
                      : '',
                    (s) => set('acceptance', lines(s)),
                    { area: true, hint: '每行描述一种可观察的结果。' },
                  )}
                  {field('给审核员的说明', note, setNote, {
                    area: true,
                    max: 4000,
                    optional: true,
                  })}
                </>
              )}
            </fieldset>
          )}
          <div className="row action-bar">
            {isEditable && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void action('save')}
                >
                  保存草稿
                </button>
                {step > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => goToStep(step - 1)}
                  >
                    上一步
                  </button>
                )}
                {step < 3 && (
                  <button
                    className="primary"
                    type="button"
                    disabled={busy}
                    onClick={() => goToStep(step + 1)}
                  >
                    下一步
                  </button>
                )}
              </>
            )}
            {step === 3 || !isEditable ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void action('preview')}
              >
                预览效果
              </button>
            ) : null}
            {isEditable && step === 3 && (
              <button
                className="primary"
                type="button"
                disabled={busy}
                onClick={() => void action('submit')}
              >
                提交审核
              </button>
            )}
            {status === 'submitted' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void action('withdraw')}
              >
                撤回投稿
              </button>
            )}
          </div>
        </section>
        {preview && (
          <section className="stack panel">
            <div className="spread">
              <h2>效果预览</h2>
              <button type="button" onClick={() => setPreview(null)}>
                关闭预览
              </button>
            </div>
            <EffectWorkspace
              key={preview.slug}
              effect={preview}
              author={author}
              version={1}
            />
          </section>
        )}
        {draftId && (
          <Comments
            key={draftId}
            id={draftId}
            initial={submission?.comments ?? []}
            panel
          />
        )}
        {submission?.reviews.length ? (
          <section className="stack panel">
            <h2>审核记录</h2>
            {submission.reviews.map((r, i) => (
              <p key={i}>
                {
                  (
                    {
                      approve: '审核通过',
                      request_changes: '审核退回',
                      reject: '审核拒绝',
                    } as Record<string, string>
                  )[r.decision]
                }
                。{r.comment}
              </p>
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}
