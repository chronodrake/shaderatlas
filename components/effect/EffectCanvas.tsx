'use client';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ordered, sourceFor } from '@/runtime/fullscreen/graph';
import {
  type Quality,
  type Runtime,
  type RuntimeEffect,
  type Values,
} from '@/runtime/types';
import { labels } from '@/lib/i18n/zh';
import { Copy } from '../ui/Copy';
export interface CanvasEffect extends RuntimeEffect {
  title: string;
  coverUrl: string;
  videoUrl?: string | null;
}
export function EffectCanvas({
  effect,
  values,
  onReset,
  compact = false,
}: {
  effect: CanvasEffect;
  values: Values;
  onReset?: () => void;
  compact?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    render = useRef<Runtime | null>(null),
    now = useRef(0);
  const current = useRef({
    values,
    quality: 'medium' as Quality,
    playing: true,
    dirty: true,
  });
  const [quality, setQuality] = useState<Quality>('medium');
  const [playing, setPlaying] = useState(true),
    [ready, setReady] = useState(false),
    [failure, setFailure] = useState(''),
    [frameMs, setFrameMs] = useState(0),
    [size, setSize] = useState(''),
    [cost, setCost] = useState<{ cpu: number; gpu?: number }>();
  const restart = useRef(0);
  useEffect(() => {
    current.current = { values, quality, playing, dirty: true };
  }, [values, quality, playing]);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const target = node;
    let stop = false,
      failed = false,
      raf = 0,
      first = true,
      last = 0,
      sample = 0,
      elapsed = 0,
      frames = 0,
      seen = 0,
      cpu = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) {
      current.current.playing = false;
      setPlaying(false);
    }
    function error(error: string) {
      if (stop || failed) return;
      failed = true;
      cancelAnimationFrame(raf);
      setFailure(error);
      setReady(false);
      render.current?.dispose();
      render.current = null;
    }
    function draw(t: number) {
      if (stop || failed) return;
      if (document.hidden) {
        last = 0;
        return;
      }
      const desired = current.current;
      if (
        desired.playing ||
        desired.dirty ||
        first ||
        seen !== restart.current
      ) {
        const rt = render.current;
        if (!rt) return;
        if (rt.busy?.()) {
          raf = requestAnimationFrame(draw);
          return;
        }
        const dpr = Math.min(devicePixelRatio || 1, 2),
          rect = target.getBoundingClientRect();
        const dt =
          desired.playing && !first && last
            ? Math.min((t - last) / 1000, 0.05)
            : 0;
        if (seen !== restart.current) {
          rt.reset();
          now.current = 0;
          seen = restart.current;
        }
        now.current += dt;
        const begin = performance.now();
        try {
          rt.resize(rect.width * dpr, rect.height * dpr, desired.quality);
          rt.render(now.current, dt, desired.values);
        } catch (err) {
          error(String(err));
          return;
        }
        cpu += performance.now() - begin;
        desired.dirty = false;
        if (last && desired.playing) {
          elapsed += t - last;
          frames++;
        }
        if (first || t - sample > 650) {
          setFrameMs(frames ? elapsed / frames : 0);
          setCost({ cpu: cpu / Math.max(1, frames), gpu: rt.gpuTime?.() });
          setSize(target.width + ' × ' + target.height);
          sample = t;
          elapsed = 0;
          frames = 0;
          cpu = 0;
        }
        if (first) {
          first = false;
          setReady(true);
        }
        last = t;
      } else last = 0;
      raf = requestAnimationFrame(draw);
    }
    const visible = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden && render.current) raf = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(() => {
      current.current.dirty = true;
    });
    resize.observe(target);
    document.addEventListener('visibilitychange', visible);
    if (!navigator.gpu)
      error(
        '当前浏览器未提供 WebGPU。请使用支持 WebGPU 的浏览器，并检查硬件加速设置。',
      );
    else
      void (async () => {
        try {
          const module =
            effect.runtime === 'scene'
              ? await import('@/runtime/scene')
              : await import('@/runtime/fullscreen');
          const runtime = await module.createRuntime(target, effect, error);
          if (stop || failed) {
            runtime.dispose();
            return;
          }
          render.current = runtime;
          visible();
        } catch (e) {
          error(e instanceof Error ? e.message : String(e));
        }
      })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      resize.disconnect();
      document.removeEventListener('visibilitychange', visible);
      render.current?.dispose();
      render.current = null;
      now.current = 0;
    };
  }, [effect]);
  function pointer(e: PointerEvent<HTMLCanvasElement>, down: boolean) {
    const rect = e.currentTarget.getBoundingClientRect();
    render.current?.pointer(
      (e.clientX - rect.left) / rect.width,
      (e.clientY - rect.top) / rect.height,
      down,
    );
    current.current.dirty = true;
  }
  return (
    <div className="runtime">
      <div className="screen">
        {!ready && (
          <img
            src={effect.coverUrl}
            alt={effect.title + '封面'}
            width="960"
            height="540"
          />
        )}
        <canvas
          aria-label={effect.title + '演示'}
          ref={canvas}
          data-ready={ready}
          onPointerMove={(e) => pointer(e, e.buttons === 1)}
          onPointerDown={(e) => {
            if (effect.runtime === 'fullscreen')
              e.currentTarget.setPointerCapture(e.pointerId);
            pointer(e, true);
          }}
          onPointerUp={(e) => pointer(e, false)}
        />
        {!!failure && effect.videoUrl && (
          <video
            controls
            src={effect.videoUrl}
            preload="metadata"
            aria-label={effect.title + '录屏'}
            poster={effect.coverUrl}
          />
        )}
      </div>
      {failure ? (
        <div role="alert" className="runtime-status">
          <p>浏览器未能运行演示。你可以查看封面和源码。</p>
          <pre>{failure}</pre>
          <Copy label="复制错误信息" text={failure} />
        </div>
      ) : (
        !compact && (
          <div className="row transport">
            <button
              type="button"
              disabled={!ready}
              onClick={() => setPlaying(!playing)}
            >
              {playing ? '暂停播放' : '播放演示'}
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() => {
                restart.current++;
                onReset?.();
              }}
            >
              重置演示
            </button>
            <label className="row">
              质量
              <select
                aria-label="画面质量"
                className="!w-auto"
                value={quality}
                onChange={(e) => setQuality(e.target.value as Quality)}
              >
                {Object.entries(labels.quality).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <span className="numeric muted" data-testid="frame-time">
              {ready
                ? frameMs
                  ? frameMs.toFixed(1) + ' ms'
                  : '首帧'
                : '演示初始化中'}
              {ready && size ? ' · ' + size : ''}
            </span>
          </div>
        )
      )}
      {!compact && ready && cost && (
        <div className="row muted numeric">
          <span>CPU {cost.cpu.toFixed(2)} ms</span>
          {cost.gpu !== undefined && <span>GPU {cost.gpu.toFixed(2)} ms</span>}
        </div>
      )}
      {!compact && ready && playing && frameMs > 38 && quality !== 'low' && (
        <p className="muted">当前帧时间超过 38 ms。你可以调低画面质量。</p>
      )}
      {!compact && effect.passes?.length ? (
        <details>
          <summary>Pass 与通道</summary>
          <table>
            <thead>
              <tr>
                <th>Pass</th>
                <th>通道 0</th>
                <th>通道 1</th>
                <th>通道 2</th>
                <th>通道 3</th>
              </tr>
            </thead>
            <tbody>
              {ordered(effect.passes).map((p) => (
                <tr key={p.id}>
                  <th>{p.id}</th>
                  {[0, 1, 2, 3].map((i) => {
                    const s = sourceFor(p, i);
                    return (
                      <td key={i}>
                        {s
                          ? s.id + ' · ' + (s.history ? '上一帧' : '当前帧')
                          : '无'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}
    </div>
  );
}
