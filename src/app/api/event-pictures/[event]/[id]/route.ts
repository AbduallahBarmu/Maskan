import { checkedStaffWho } from '@/server/services/admin/core';
import { readEventPicture } from '@/server/services/event-pictures';
import { getViewer } from '@/server/services/session';

/**
 * An event's picture: for whoever may see the event, and staff who review events. Anyone
 * else gets "not found".
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/event-pictures/[event]/[id]'>,
) {
  const { event, id } = await params;
  const picture = await readEventPicture(
    event,
    id,
    await getViewer(),
    async () => (await checkedStaffWho('posts')) !== null,
  );
  if (!picture) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(picture), {
    headers: {
      'Content-Type': 'image/jpeg',
      // Private to this browser, and short: an event can be taken down.
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
