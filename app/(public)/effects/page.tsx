import { Suspense } from 'react';
import Link from 'next/link';
import { facets, listEffects } from '@/lib/db/queries';
import { searchSchema } from '@/lib/search/params';
import {
  families,
  licenses,
  difficulties,
  engines,
  runtimes,
} from '@/lib/validation/effect';
import { labels } from '@/lib/i18n/zh';
import { EffectCard } from '@/components/effect/EffectCard';
import { FilterToggle } from '@/components/ui/FilterToggle';
import { Search } from '@/components/ui/Search';
export const metadata = { title: '效果库' };
async function Catalog({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = Object.fromEntries(
    Object.entries(await searchParams).filter(
      ([, v]) => typeof v === 'string' && v !== '',
    ),
  );
  const valid = searchSchema.safeParse(input);
  const p = valid.success ? valid.data : searchSchema.parse({});
  const [results, counts] = await Promise.all([listEffects(p), facets()]);
  const filters = [
    ['family', '家族', families, labels.family],
    ['runtime', '运行时', runtimes, labels.runtime],
    ['engine', '引擎', engines, labels.engine],
    ['license', '许可证', licenses, {}],
    [
      'commercial',
      '商用',
      ['true', 'false'],
      { true: '可商用', false: '限非商用' },
    ],
    ['difficulty', '难度', difficulties, labels.difficulty],
  ] as const;
  function href(overrides: Record<string, string> = {}, omit?: string) {
    const query = new URLSearchParams({
      ...(valid.success ? input : {}),
      ...overrides,
    } as Record<string, string>);
    if (omit) {
      query.delete(omit);
      query.delete('page');
    }
    return query.size ? '/effects?' + query : '/effects';
  }
  return (
    <div className="stack">
      <div className="spread catalog-header">
        <div className="row">
          <h1>效果库</h1>
          <span className="badge numeric">共 {results.total} 个效果</span>
        </div>
        <form className="row" action="/effects">
          {Object.entries(p)
            .filter(([key, val]) => val && key !== 'sort' && key !== 'page')
            .map(([key, val]) => (
              <input type="hidden" name={key} value={val} key={key} />
            ))}
          <label className="field">
            排序
            <select name="sort" defaultValue={p.sort}>
              <option value="relevance">相关度</option>
              <option value="newest">发布时间</option>
              <option value="frameMs">帧时间</option>
            </select>
          </label>
          <button className="self-end">应用排序</button>
        </form>
      </div>
      <Search formId="filters" value={p.q} />
      {(p.q || filters.some(([key]) => p[key])) && (
        <div className="row" aria-label="当前筛选">
          {p.q && (
            <Link
              className="badge filter-chip"
              href={href({}, 'q')}
              aria-label={'移除搜索词 ' + p.q}
            >
              {p.q} ×
            </Link>
          )}
          {filters.map(([key, label, , names]) => {
            const value = p[key];
            if (!value) return null;
            const name = (names as Record<string, string>)[value] ?? value;
            return (
              <Link
                key={key}
                className="badge filter-chip"
                href={href({}, key)}
                aria-label={'移除' + label + ' ' + name}
              >
                {label} · {name} ×
              </Link>
            );
          })}
        </div>
      )}
      {!valid.success && (
        <p role="alert" className="message">
          查询参数不符合格式。你可以修改筛选条件后重试。
        </p>
      )}
      <div className="catalog">
        <form
          className="stack panel catalog-filters sticky-side"
          id="filters"
          action="/effects"
        >
          <div className="spread">
            <h2>筛选</h2>
            <FilterToggle />
          </div>
          <div id="filter-fields" className="stack">
            {filters.map(([key, label, options, names]) => (
              <label key={key} className="field">
                {label}
                <select name={key} defaultValue={p[key] ?? ''}>
                  <option value="">全部</option>
                  {options.map((v) => (
                    <option key={v} value={v}>
                      {(names as Record<string, string>)[v] ?? v}
                      {key in counts
                        ? ' (' +
                          (counts[key as keyof typeof counts][v] ?? 0) +
                          ')'
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <input type="hidden" name="sort" value={p.sort} />
            <input type="hidden" name="limit" value={p.limit} />
            <div className="row">
              <button className="primary">应用筛选</button>
              <Link href="/effects">清除筛选</Link>
            </div>
          </div>
        </form>
        <section className="stack">
          {results.items.length ? (
            <div className="gallery">
              {results.items.map((e) => (
                <EffectCard key={e.slug} effect={e} />
              ))}
            </div>
          ) : (
            <div className="panel stack empty">
              <p>当前筛选条件下没有匹配的效果。</p>
              <div>
                <Link className="button" href="/effects">
                  清除筛选
                </Link>
              </div>
            </div>
          )}
          {results.total > 0 && (
            <nav className="row pagination" aria-label="分页">
              {p.page > 1 && (
                <Link
                  className="button"
                  href={href({ page: String(p.page - 1) })}
                >
                  上一页
                </Link>
              )}
              <span className="button" aria-current="page">
                第 {p.page} 页
              </span>
              {p.page * p.limit < results.total && (
                <Link
                  className="button"
                  href={href({ page: String(p.page + 1) })}
                >
                  下一页
                </Link>
              )}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}

export default function Library({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="stack" aria-busy="true">
          <h1>效果库</h1>
          <div className="skeleton" />
          <div className="skeleton large" />
        </div>
      }
    >
      <Catalog searchParams={searchParams} />
    </Suspense>
  );
}
