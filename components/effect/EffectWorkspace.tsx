'use client';
import { useState } from 'react';
import type { Effect } from '@/lib/validation/effect';
import { defaults } from '@/runtime/types';
import { Copy } from '../ui/Copy';
import { EffectCanvas } from './EffectCanvas';
import { ParamPanel } from './ParamPanel';
import { DetailTabs, sources, type Tab } from './CodeTabs';
export function EffectWorkspace({
  effect,
  author,
  version,
  initial,
  publicView = false,
}: {
  effect: Effect;
  author: string;
  version: number;
  initial?: Tab;
  publicView?: boolean;
}) {
  const [values, setValues] = useState(() => defaults(effect));
  return (
    <div className="stack effect-workspace">
      <div className="detail-grid">
        <EffectCanvas
          effect={effect}
          values={values}
          onReset={() => setValues(defaults(effect))}
        />
        <ParamPanel
          onReset={() => setValues(defaults(effect))}
          params={effect.params}
          axes={effect.visual.aestheticAxes}
          axisControls={effect.visual.axisControls}
          values={values}
          update={(k, v) => setValues((old) => ({ ...old, [k]: v }))}
        />
      </div>
      <div className="stack">
        <div className="row" role="group" aria-label="复制工具栏">
          <Copy label="复制代码" text={sources(effect)[0]?.text} />
          <Copy label="复制提示词" text={effect.prompts.zh} />
          <Copy
            label="复制 AI brief"
            text={effect.aiBrief}
            url={
              publicView ? '/api/effects/' + effect.slug + '/brief' : undefined
            }
          />
        </div>
        <DetailTabs
          effect={effect}
          author={author}
          version={version}
          initial={initial}
        />
      </div>
    </div>
  );
}
