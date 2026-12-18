import { can } from '@/lib/permissions';
import { getUnreadTotal } from '@/server/services/messages';
import { getViewer } from '@/server/services/session';

/**
 * How many messages wait unread for the member signed in, for the Messages tab to check
 * every few seconds. Anyone else gets 0. Never cached.
 */
export async function GET() {
  const viewer = await getViewer();
  const count =
    viewer && can(viewer.roles, 'member') ? await getUnreadTotal(viewer.id, new Date()) : 0;
  return Response.json({ count }, { headers: { 'Cache-Control': 'private, no-store' } });
}
