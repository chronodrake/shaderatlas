import Link from 'next/link';
import type { ReactNode } from 'react';

export function AccountFrame({ children }: { children: ReactNode }) {
  return (
    <div className="account-frame">
      <Link className="account-cover" href="/effects/seascape">
        <img src="/covers/seascape.webp" width="960" height="540" alt="" />
        <span>Seascape · Alexander Alekseev（TDM） · CC BY-NC-SA 3.0</span>
      </Link>
      <section className="stack account-fields">{children}</section>
    </div>
  );
}
