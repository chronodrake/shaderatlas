'use client';
import { useState } from 'react';
import { EffectWorkspace } from '@/components/effect/EffectWorkspace';
import type { Effect } from '@/lib/validation/effect';

export function ReviewPreview({
  effect,
  author,
  version,
}: {
  effect: Effect;
  author: string;
  version: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="foldout"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <strong>效果预览</strong> <span className="muted">{effect.title}</span>
      </summary>
      {open && (
        <EffectWorkspace effect={effect} author={author} version={version} />
      )}
    </details>
  );
}
