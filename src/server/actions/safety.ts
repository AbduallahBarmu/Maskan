'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import type { TripShare } from '@/types/safety';
import { mockLatency } from '../mock/latency';
import {
  addContact,
  removeContact,
  startShare,
  stopShare,
  type ContactResult,
  type ShareResult,
} from '../services/safety';
import { getCurrentMember } from '../services/session';

export async function addContactAction(name: string, contact: string): Promise<ContactResult> {
  await mockLatency();
  const result = await addContact((await getCurrentMember()).id, name, contact);
  revalidatePath(routes.accountContacts);
  return result;
}

export async function removeContactAction(id: string): Promise<{ ok: boolean }> {
  await mockLatency();
  const result = await removeContact((await getCurrentMember()).id, id);
  revalidatePath(routes.accountContacts);
  return result;
}

function refreshTrip(kind: TripShare['kind'], id: string) {
  revalidatePath(kind === 'stay' ? routes.stay(id) : routes.plan(id));
}

export async function startShareAction(kind: TripShare['kind'], id: string): Promise<ShareResult> {
  await mockLatency();
  const result = await startShare((await getCurrentMember()).id, kind, id, new Date());
  refreshTrip(kind, id);
  return result;
}

export async function stopShareAction(
  kind: TripShare['kind'],
  id: string,
): Promise<{ ok: boolean }> {
  await mockLatency();
  const result = await stopShare((await getCurrentMember()).id, kind, id, new Date());
  refreshTrip(kind, id);
  return result;
}
