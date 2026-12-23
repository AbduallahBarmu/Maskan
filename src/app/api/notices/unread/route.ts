import { can } from '@/lib/permissions';
import { getBell } from '@/server/services/news';
import { getViewer } from '@/server/services/session';

/**
 * How much from Maskan the member signed in has not read, for the bell. Anyone else gets 0.
 * Never cached.
 */
export async function GET() {
  const viewer = await getViewer();
  const count =
    viewer && can(viewer.roles, 'member') ? (await getBell(viewer, new Date())).total : 0;
  return Response.json({ count }, { headers: { 'Cache-Control': 'private, no-store' } });
}
