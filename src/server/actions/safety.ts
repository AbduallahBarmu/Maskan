'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import type { TripShare } from '@/types/safety';
import { startShare, stopShare, type ShareResult } from '../services/safety';
import { getCurrentMember } from '../services/session';

function refreshTrip(kind: TripShare['kind'], id: string) {
  revalidatePath(kind === 'stay' ? routes.stay(id) : routes.plan(id));
}

export async function startShareAction(kind: TripShare['kind'], id: string): Promise<ShareResult> {
  const result = await startShare((await getCurrentMember()).id, kind, id, new Date());
  refreshTrip(kind, id);
  return result;
}

export async function stopShareAction(
  kind: TripShare['kind'],
  id: string,
): Promise<{ ok: boolean }> {
  const result = await stopShare((await getCurrentMember()).id, kind, id, new Date());
  refreshTrip(kind, id);
  return result;
}
