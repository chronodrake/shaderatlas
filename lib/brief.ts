import type { Effect } from './validation/effect';
import { header } from '../runtime/fullscreen/shader';
export function makeBrief(e: Effect) {
  const reference =
    e.runtime === 'fullscreen'
      ? e.passes
          ?.map(
            (p, index) =>
              '### ' +
              p.id +
              '\n\n```wgsl\n' +
              (index === 0 ? header(e.params) : '') +
              p.wgsl +
              '\n```' +
              (p.glsl
                ? '\n\nGLSL 参考：' + p.id + '.glsl（可从本站的代码标签复制）。'
                : ''),
          )
          .join('\n')
      : '```typescript\n' + e.scene?.code + '\n```';
  const sections = [
    '# ' + e.title,
    '## 目标\n' + e.goal,
    '## 视觉\n' + e.visual.long,
    '## 提示词\n' +
      [
        e.prompts.zh,
        e.prompts.en,
        e.prompts.negative,
        ...e.prompts.variants,
      ].join('\n\n'),
    '## 参数\n| 参数 | 默认 | 范围 | 作用 |\n|---|---|---|---|\n' +
      e.params
        .map((p) =>
          [
            p.key,
            p.default,
            p.min === undefined ? 'RGB' : p.min + ' 至 ' + p.max,
            p.label,
          ]
            .map((v) => String(v).replaceAll('|', '\\|').replaceAll('\n', ' '))
            .join(' | '),
        )
        .join('\n'),
    '## 算法\n' + e.pseudocode,
    '## 参考实现',
    '## 引擎映射\n' +
      Object.entries(e.ports)
        .map(([k, p]) => '### ' + k + '\n' + p.notes)
        .join('\n'),
    '## 约束\n' +
      [
        e.perf.gpu,
        e.perf.resolution,
        e.perf.quality,
        e.perf.frameMs + ' ms',
        e.perf.notes,
      ].join(' · ') +
      (e.perf.observation
        ? '\n' +
          e.perf.observation.gpu +
          ' · ' +
          e.perf.observation.resolution +
          ' · GPU ' +
          e.perf.observation.gpuMs +
          ' ms。' +
          e.perf.observation.notes
        : ''),
    '## 验收\n' + e.acceptance.map((a) => '- ' + a).join('\n'),
    '## 许可证\n' +
      e.license +
      ' · ' +
      (e.commercialUse ? '允许商用' : '限非商用') +
      '\n' +
      e.attribution +
      '\n' +
      (e.sourceUrl ?? ''),
  ];
  const index = sections.indexOf('## 参考实现');
  const textLength = sections.join('\n\n').length + 1;
  const source = reference ?? '';
  sections[index] +=
    '\n' +
    (textLength + source.length <= 20_000
      ? source
      : '参考源码超过简报可内嵌的长度。请在 [效果代码](/effects/' +
        e.slug +
        '?tab=code) 复制完整文件。');
  return sections.join('\n\n');
}
