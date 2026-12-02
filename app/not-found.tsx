import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="stack">
      <h1>页面未找到</h1>
      <p>该页面不存在，或效果已经下架。你可以返回效果库。</p>
      <div>
        <Link className="button" href="/effects">
          打开效果库
        </Link>
      </div>
    </div>
  );
}
