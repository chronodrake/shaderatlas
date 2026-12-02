'use client';
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="zh-CN">
      <body>
        <main>
          <h1>站点加载失败</h1>
          <p>服务器未能加载站点。请稍后重试。</p>
          <button onClick={reset}>重试加载</button>
        </main>
      </body>
    </html>
  );
}
