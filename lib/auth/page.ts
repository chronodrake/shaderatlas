import { redirect } from 'next/navigation';
import { actor } from '.';
import { Fault } from '../http';
import type { Role } from '../validation/effect';
export async function pageActor(minimum: Role, path: string) {
  try {
    return await actor(minimum);
  } catch (e) {
    if (e instanceof Fault && e.status === 401)
      redirect('/login?next=' + encodeURIComponent(path));
    if (e instanceof Fault && e.status === 403) return null;
    throw e;
  }
}
