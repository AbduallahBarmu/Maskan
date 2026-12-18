import { can } from '@/lib/permissions';
import { readScreenshot } from '@/server/services/reports';
import { getViewer } from '@/server/services/session';

/**
 * A screenshot attached to a report, for staff working the case. Never cached; anyone
 * else, the reporter included, gets "not found".
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/reports/[id]/pictures/[n]'>,
) {
  const { id, n } = await params;
  const viewer = await getViewer();
  const index = Number(n);
  if (!viewer || !can(viewer.roles, 'staff') || !Number.isInteger(index) || index < 0) {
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
