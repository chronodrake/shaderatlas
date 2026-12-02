'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="stack">
      <h1>页面加载失败</h1>
      <p>服务器未能加载该页面。请稍后重试。</p>
      <div>
        <button onClick={reset}>重试加载</button>
      </div>
    </div>
  );
}
