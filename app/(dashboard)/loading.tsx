export default function Loading() {
  return (
    <div className="stack" aria-label="页面加载中" aria-busy="true">
      <div className="skeleton w-56" />
      <div className="skeleton large" />
      <div className="skeleton" />
    </div>
  );
}
