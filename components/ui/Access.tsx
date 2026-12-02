import Link from 'next/link';
export function Access() {
  return (
    <div className="stack">
      <h1>权限不足</h1>
      <p>你的账号没有此页面的权限。你可以返回效果库。</p>
      <div>
        <Link className="button" href="/effects">
          打开效果库
        </Link>
      </div>
    </div>
  );
}
