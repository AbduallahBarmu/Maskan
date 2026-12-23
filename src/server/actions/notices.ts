'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import { markNewsRead } from '../services/news';
import { markNoticeRead } from '../services/notices';
import { getCurrentMember } from '../services/session';

/** "I have read this". Who she is is read on the server; only her own can change. */
export async function readNoticeAction(id: string): Promise<void> {
  const member = await getCurrentMember();
  await markNoticeRead(member.id, String(id), new Date());
  revalidatePath(routes.account, 'layout');
  revalidatePath(routes.home);
}

/** The News tab shows these: they are read. The page stays as it is; only the bell changes. */
export async function readNewsAction(ids: string[]): Promise<void> {
  const member = await getCurrentMember();
  await markNewsRead(member, Array.isArray(ids) ? ids.map(String) : [], new Date());
}

/** She closed the news on Home. It stays on her News tab. */
export async function closeNewsAction(id: string): Promise<void> {
  const member = await getCurrentMember();
  await markNewsRead(member, [String(id)], new Date());
  revalidatePath(routes.home);
}
