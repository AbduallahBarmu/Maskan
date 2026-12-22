'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import { markNoticeRead } from '../services/notices';
import { getCurrentMember } from '../services/session';

/** "I have read this". Who she is is read on the server; only her own can change. */
export async function readNoticeAction(id: string): Promise<void> {
  const member = await getCurrentMember();
  await markNoticeRead(member.id, String(id), new Date());
  revalidatePath(routes.account, 'layout');
  revalidatePath(routes.home);
}
