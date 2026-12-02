import Link from 'next/link';
export const metadata = { title: '许可证与投稿规则' };
export default function About() {
  return (
    <article className="stack prose-page">
      <h1>许可证与投稿规则</h1>
      <section className="stack">
        <h2>许可证</h2>
        <p>
          体积云、二维流体和 Slime 凝胶球的代码和文字采用{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
          。你可以修改和商用，分发时须注明作者、许可证和修改情况。
        </p>
        <p>
          Seascape 原作与 WGSL 改编采用{' '}
          <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/">
            CC BY-NC-SA 3.0
          </a>
          。使用时须注明 Alexander
          Alekseev（TDM）及修改情况，分发改编时须使用相同许可，内容限非商用。
        </p>
        <p>
          平台接受 CC0、MIT、Apache-2.0、CC BY、CC BY-NC-SA
          和有明确条款的作者授权。含 NC
          的内容不能商用。作者授权和其他许可证以审核通过的条款为准。
        </p>
      </section>
      <section className="stack">
        <h2>投稿规则</h2>
        <p>
          你需要提供可以运行的源码、参数、封面、参考出处、性能条件和引擎说明。使用第三方资源时，你需要注明来源和授权范围。
        </p>
        <p>
          审核员会核查六项内容。管理员发布后，公开页面才会更新。下架后，公开页面返回
          404，效果与历史版本仍保留在后台。
        </p>
        <div>
          <Link className="button primary" href="/submit">
            新建投稿
          </Link>
        </div>
      </section>
    </article>
  );
}
