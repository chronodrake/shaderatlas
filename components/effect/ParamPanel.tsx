'use client';
import { useId, useState } from 'react';
import { axisValue, axisParamValue } from '@/lib/shader-import';
import { labels } from '@/lib/i18n/zh';
import type { AxisControl, Param } from '@/lib/validation/effect';
import type { Values } from '@/runtime/types';
const groups: Record<string, string> = {
  shape: '形态',
  light: '光照',
  motion: '运动',
  quality: '采样',
  simulation: '模拟',
  color: '颜色',
  surface: '材质',
};
export function ParamPanel({
  params,
  axes,
  axisControls = [],
  values,
  update,
  onReset,
}: {
  params: Param[];
  axes: Record<string, number>;
  axisControls?: AxisControl[];
  values: Values;
  onReset: () => void;
  update: (key: string, value: Param['default']) => void;
}) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <aside className="panel params" data-open={open}>
      <div className="spread param-heading">
        <h2 className="desktop-only">参数</h2>
        <button
          type="button"
          className="mobile-only ghost"
          aria-controls={contentId}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? '收起参数' : '展开参数'}
        </button>
        <button
          type="button"
          className="param-reset ghost sm"
          onClick={onReset}
        >
          重置参数
        </button>
      </div>
      <div id={contentId} className="param-content">
        {axisControls.length > 0 && (
          <fieldset className="param-group">
            <legend className="muted">美学坐标</legend>
            {axisControls.map(({ axis, param, inverse }) => {
              const target = params.find((entry) => entry.key === param);
              const current = values[param] ?? target?.default;
              const original = axes[axis];
              if (
                !target ||
                typeof current !== 'number' ||
                original === undefined
              )
                return null;
              const coordinate = axisValue(current, target, original, inverse);
              return (
                <label className="param" key={axis}>
                  <span>{labels.axis[axis]}</span>
                  <input
                    className="slider"
                    type="range"
                    min={-2}
                    max={2}
                    step={0.01}
                    value={coordinate}
                    onChange={(event) =>
                      update(
                        param,
                        axisParamValue(
                          event.target.valueAsNumber,
                          target,
                          original,
                          inverse,
                        ),
                      )
                    }
                  />
                  <output className="numeric">
                    {Number(coordinate.toFixed(2))}
                  </output>
                </label>
              );
            })}
          </fieldset>
        )}
        {[...new Set(params.map((p) => p.group))].map((group) => (
          <fieldset className="param-group" key={group}>
            <legend className="muted">{groups[group] ?? group}</legend>
            {params
              .filter((p) => p.group === group)
              .map((p) => {
                const val = values[p.key] ?? p.default;
                if (typeof val === 'string')
                  return (
                    <label className="param" key={p.key}>
                      <span>{p.label}</span>
                      <input
                        aria-label={p.label}
                        type="color"
                        value={val}
                        onChange={(e) => update(p.key, e.target.value)}
                      />
                      <output className="numeric">{val}</output>
                    </label>
                  );
                const vector = typeof val !== 'number';
                return (vector ? val : [val]).map((v, i) => {
                  const name =
                    p.label + (vector ? ' ' + ['X', 'Y', 'Z'][i] : '');
                  return (
                    <label className="param" key={p.key + i}>
                      <span>{name}</span>
                      <input
                        aria-label={name}
                        className="slider"
                        type="range"
                        min={p.min}
                        max={p.max}
                        step={p.step ?? (p.type === 'int' ? 1 : 0.01)}
                        value={v}
                        onChange={(e) => {
                          const next = e.target.valueAsNumber;
                          update(
                            p.key,
                            vector
                              ? val.map((x, j) => (j === i ? next : x))
                              : next,
                          );
                        }}
                      />
                      <output className="numeric">
                        {Number(v.toFixed(4))}
                      </output>
                    </label>
                  );
                });
              })}
          </fieldset>
        ))}
      </div>
      <p className="mobile-only muted param-hint">
        你可以在桌面端使用完整参数面板。
      </p>
    </aside>
  );
}
