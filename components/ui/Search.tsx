export function Search({
  value,
  formId,
  home,
}: {
  value?: string;
  formId?: string;
  home?: boolean;
}) {
  return (
    <div className="search">
      <label className="field">
        搜索效果
        <span className="search-input">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4 4" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            name="q"
            maxLength={160}
            placeholder={
              home ? '搜索效果、提示词或引擎' : '体积云、fluid、Unity'
            }
            defaultValue={value}
            form={formId}
          />
        </span>
      </label>
      <button className="primary" form={formId}>
        搜索
      </button>
    </div>
  );
}
