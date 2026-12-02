'use client';
import { useEffect, useRef, useState } from 'react';
import { showToast } from './Toast';

type State = 'idle' | 'copying' | 'copied' | 'error';

export function Copy({
  label,
  text,
  url,
}: {
  label: string;
  text?: string;
  url?: string;
}) {
  const [state, setState] = useState<State>('idle');
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);

  async function copy() {
    if (state === 'copying') return;
    clearTimeout(timeout.current);
    setState('copying');
    try {
      let content = text;
      if (url) {
        const response = await fetch(url);
        if (!response.ok) throw Error();
        content = await response.text();
      }
      if (content === undefined) throw Error();
      await navigator.clipboard.writeText(content);
      setState('copied');
      showToast('内容已复制到剪贴板。');
    } catch {
      setState('error');
      showToast('浏览器未能复制内容。请检查剪贴板权限后重试。');
    }
    timeout.current = setTimeout(() => setState('idle'), 1500);
  }

  const visible =
    state === 'copied' ? '已复制' : state === 'copying' ? '复制中' : label;
  return (
    <button
      type="button"
      className="copy-button"
      data-state={state}
      aria-disabled={state === 'copying'}
      onClick={copy}
    >
      <span aria-hidden="true">{label}</span>
      <span>{visible}</span>
    </button>
  );
}
