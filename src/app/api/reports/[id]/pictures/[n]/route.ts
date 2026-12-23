import { readScreenshot } from '@/server/services/reports';
import { checkedStaffWho } from '@/server/services/admin/core';

/**
 * A screenshot attached to a report, for staff working the case. Never cached; anyone
 * else, the reporter included, gets "not found".
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/reports/[id]/pictures/[n]'>,
) {
  const { id, n } = await params;
  const index = Number(n);
  if (!(await checkedStaffWho('reports')) || !Number.isInteger(index) || index < 0) {
    return new Response(null, { status: 404 });
  }
  const picture = await readScreenshot(id, index);
  if (!picture) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(picture), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
