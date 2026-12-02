'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function SiteNav({
  review,
  admin,
}: {
  review: boolean;
  admin: boolean;
}) {
  const path = usePathname();
  const entries = [
    ['/effects', '效果', true],
    ['/submit', '投稿', true],
    ['/review', '审核', review],
    ['/admin', '后台', admin],
  ] as const;
  return (
    <nav aria-label="主导航">
      {entries
        .filter(([, , show]) => show)
        .map(([href, label]) => (
          <Link
            key={href}
            href={href}
            aria-current={
              path === href || path.startsWith(href + '/') ? 'page' : undefined
            }
          >
            {label}
          </Link>
        ))}
    </nav>
  );
}
