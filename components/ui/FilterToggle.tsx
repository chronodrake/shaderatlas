'use client';
import { useState } from 'react';

export function FilterToggle() {
  const [expanded, setExpanded] = useState(false);
  return (
    <button
      className="mobile-only ghost sm"
      type="button"
      aria-expanded={expanded}
      aria-controls="filter-fields"
      onClick={() => setExpanded(!expanded)}
    >
      {expanded ? '收起筛选' : '展开筛选'}
    </button>
  );
}
