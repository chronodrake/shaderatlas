import Link from 'next/link';
import { getEffect, featuredEffects } from '@/lib/db/queries';
import { labels } from '@/lib/i18n/zh';
import { Search } from '@/components/ui/Search';
import { EffectCard } from '@/components/effect/EffectCard';
import { EffectCanvas } from '@/components/effect/EffectCanvas';
import { defaults } from '@/runtime/types';

const featured = ['volumetric-cloud', 'fluid-2d', 'slime-gel'];

export default async function Home() {
  const [sea, items] = await Promise.all([
    getEffect('seascape'),
    featuredEffects(featured),
  ]);
  const demo = sea ?? (await getEffect('volumetric-cloud'));
  const cards = items.filter((item) => item.slug !== demo?.slug);

  return (
    <div className="home-page stack">
      <div className="home-mast">
        <h1>Shader Atlas</h1>
        <form action="/effects">
          <Search home />
        </form>
      </div>
      <nav className="row family-links" aria-label="效果家族">
        <Link className="family-all badge accent" href="/effects">
          全部效果
        </Link>
        {Object.entries(labels.family).map(([key, value]) => (
          <Link className="badge" key={key} href={'/effects?family=' + key}>
            {value}
          </Link>
        ))}
      </nav>
      <section className="stack home-featured">
        <div className="spread feed-heading">
          <h2>精选效果</h2>
          <Link href="/effects">
            打开效果库 <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-feed">
          {demo && (
            <div className="home-preview">
              <EffectCanvas
                effect={{
                  title: demo.title,
                  coverUrl: demo.coverUrl,
                  runtime: demo.runtime,
                  passes: demo.passes,
                  params: demo.params,
                }}
                values={defaults(demo)}
                compact
              />
              <div className="preview-caption">
                <div className="spread preview-title">
                  <Link href={'/effects/' + demo.slug}>{demo.title}</Link>
                  <span className="preview-state preview-live">实时演示</span>
                  <span className="preview-state preview-still">效果封面</span>
                </div>
                <p>{demo.summary}</p>
                <div className="spread preview-meta">
                  <span>
                    {demo.slug === 'seascape' && 'Alexander Alekseev（TDM） · '}
                    {demo.license}
                    {!demo.commercialUse && ' · 限非商用'}
                  </span>
                  <Link
                    className="button primary"
                    href={'/effects/' + demo.slug}
                  >
                    打开效果
                  </Link>
                </div>
              </div>
            </div>
          )}
          {cards.length > 0 && (
            <div className="featured-list">
              {cards.map((effect) => (
                <EffectCard key={effect.slug} effect={effect} />
              ))}
            </div>
          )}
          {!demo && !cards.length && <p>效果库还没有公开效果。</p>}
        </div>
      </section>
    </div>
  );
}
