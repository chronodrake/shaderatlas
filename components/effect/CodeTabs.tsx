'use client';
import { useId, useState, type KeyboardEvent } from 'react';
import { Copy } from '../ui/Copy';
import type { Effect } from '@/lib/validation/effect';
import { header } from '@/runtime/fullscreen/shader';
import { labels } from '@/lib/i18n/zh';
export function sources(e: Effect) {
  const fullscreen =
    e.passes?.flatMap((p) => [
      { id: p.id + '.wgsl', text: header(e.params) + p.wgsl, kind: 'WGSL' },
      ...(p.glsl ? [{ id: p.id + '.glsl', text: p.glsl, kind: 'GLSL' }] : []),
    ]) ?? [];
  const scene = e.scene
    ? [
        { id: 'slime-material.ts', text: e.scene.code, kind: 'Three.js TSL' },
        { id: 'slime.glsl', text: e.scene.glsl, kind: 'GLSL' },
      ]
    : [];
  const ports = Object.entries(e.ports).flatMap(([key, port]) =>
    port.snippet ? [{ id: key + '.txt', text: port.snippet, kind: key }] : [],
  );
  return [...fullscreen, ...scene, ...ports];
}
export function CodeTabs({ effect: e }: { effect: Effect }) {
  const files = sources(e);
  const [index, setIndex] = useState(0);
  const file = files[index] ?? files[0];
  if (!file) return null;
  function download() {
    const url = URL.createObjectURL(
      new Blob([file.text], { type: 'text/plain;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = file.id;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <div className="row code-tools">
        <label className="field">
          代码文件
          <select
            value={index}
            onChange={(ev) => setIndex(Number(ev.target.value))}
          >
            {files.map((f, i) => (
              <option key={f.id} value={i}>
                {f.kind} · {f.id}
              </option>
            ))}
          </select>
        </label>
        <Copy label="复制代码" text={file.text} />
        <button type="button" onClick={download}>
          下载代码
        </button>
      </div>
      {file.kind === 'GLSL' && <p>这份 GLSL 是参考实现，网页运行 WGSL。</p>}
      <pre className="source-code" tabIndex={0}>
        <code>{file.text}</code>
      </pre>
    </>
  );
}
const tabs = {
  overview: '概览',
  prompts: '提示词',
  algorithm: '伪代码',
  code: '代码',
  ports: '移植',
  source: '出处',
};
export type Tab = keyof typeof tabs;
export function DetailTabs({
  effect: e,
  author,
  version,
  initial = 'overview',
}: {
  effect: Effect;
  author: string;
  version: number;
  initial?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initial);
  const id = useId();
  const keys = Object.keys(tabs) as Tab[];
  function navigate(event: KeyboardEvent<HTMLButtonElement>, key: Tab) {
    const index = keys.indexOf(key);
    const next = {
      ArrowLeft: (index + keys.length - 1) % keys.length,
      ArrowRight: (index + 1) % keys.length,
      Home: 0,
      End: keys.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(keys[next]);
    event.currentTarget.parentElement
      ?.querySelectorAll('button')
      [next]?.focus();
  }
  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="效果内容">
        {keys.map((key) => (
          <button
            type="button"
            role="tab"
            id={id + '-' + key}
            key={key}
            aria-selected={tab === key}
            aria-controls={id + '-panel'}
            tabIndex={tab === key ? 0 : -1}
            onKeyDown={(event) => navigate(event, key)}
            onClick={() => setTab(key)}
          >
            {tabs[key]}
          </button>
        ))}
      </div>
      <div
        id={id + '-panel'}
        role="tabpanel"
        aria-labelledby={id + '-' + tab}
        className="tabbody stack panel"
        tabIndex={0}
      >
        {tab === 'overview' && (
          <>
            <p>{e.visual.long}</p>
            <div className="row muted">
              {e.visual.traits.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            <div className="overview-grid">
              <section>
                <h3>美学坐标</h3>
                <div className="table-scroll">
                  <table>
                    <tbody>
                      {Object.entries(e.visual.aestheticAxes).map(
                        ([key, v]) => (
                          <tr key={key}>
                            <th>
                              {labels.axis[key as keyof typeof labels.axis] ??
                                key}
                            </th>
                            <td className="numeric">{v}</td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
              <section>
                <h3>性能条件</h3>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>设备</th>
                        <th>分辨率</th>
                        <th>质量</th>
                        <th>
                          {e.perf.kind === 'budget'
                            ? '帧时间预算'
                            : '实测帧时间'}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{e.perf.gpu}</td>
                        <td>{e.perf.resolution}</td>
                        <td>{labels.quality[e.perf.quality]}</td>
                        <td>{e.perf.frameMs} ms</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p>{e.perf.notes}</p>
                {e.perf.observation && (
                  <section>
                    <h3>GPU 实测</h3>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>设备</th>
                            <th>分辨率</th>
                            <th>质量</th>
                            <th>GPU 时间</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>{e.perf.observation.gpu}</td>
                            <td>{e.perf.observation.resolution}</td>
                            <td>
                              {labels.quality[e.perf.observation.quality]}
                            </td>
                            <td>{e.perf.observation.gpuMs} ms</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <p>{e.perf.observation.notes}</p>
                  </section>
                )}
              </section>
            </div>
          </>
        )}
        {tab === 'prompts' && (
          <>
            <section>
              <h3>中文</h3>
              <p>{e.prompts.zh}</p>
              <div>
                <Copy label="复制提示词" text={e.prompts.zh} />
              </div>
            </section>
            <section>
              <h3>English</h3>
              <p lang="en">{e.prompts.en}</p>
              <div>
                <Copy label="复制英文提示词" text={e.prompts.en} />
              </div>
            </section>
            <section>
              <h3>负面词</h3>
              <p>{e.prompts.negative}</p>
            </section>
            <section>
              <h3>变体</h3>
              <ul className="list-disc pl-5">
                {e.prompts.variants.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </section>
          </>
        )}
        {tab === 'algorithm' && (
          <>
            <div>
              <Copy label="复制伪代码" text={e.pseudocode} />
            </div>
            <pre>{e.pseudocode}</pre>
          </>
        )}
        {tab === 'code' && <CodeTabs effect={e} />}
        {tab === 'ports' &&
          Object.entries(e.ports).map(([k, p]) => (
            <section key={k}>
              <h3>{labels.engine[k as keyof typeof labels.engine]}</h3>
              <span className="muted">{p.pipeline.join(' / ')}</span>
              <p>{p.notes}</p>
              {p.snippet && <pre>{p.snippet}</pre>}
              <div>
                <Copy label="复制移植说明" text={p.notes} />
              </div>
            </section>
          ))}
        {tab === 'source' && (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt>作者</dt>
              <dd>{author}</dd>
              <dt>许可证</dt>
              <dd>{e.license}</dd>
              <dt>商用</dt>
              <dd>{e.commercialUse ? '允许' : '限制'}</dd>
              <dt>版本</dt>
              <dd>{version}</dd>
              <dt>参考出处</dt>
              <dd>
                {e.sourceUrl ? (
                  <a href={e.sourceUrl} rel="noreferrer">
                    {e.sourceUrl}
                  </a>
                ) : (
                  '作者原创'
                )}
              </dd>
            </dl>
            <p>{e.attribution}</p>
          </>
        )}
      </div>
    </div>
  );
}
