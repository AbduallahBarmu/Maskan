import { can } from '@/lib/permissions';
import { hasLooked } from '@/server/services/admin/verifications';
import { getViewer } from '@/server/services/session';
import { readIdPicture } from '@/server/services/verification';

/**
 * Her ID photo or selfie, for a staff member who chose to look at it (the look is logged
 * first, in the admin console). Never cached; anyone else gets "not found".
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/id-checks/[id]/[what]'>,
) {
  const { id, what } = await params;
  const viewer = await getViewer();
  if (what !== 'id' && what !== 'selfie') return notFound();
  if (!viewer || !can(viewer.roles, 'staff')) return notFound();
  if (!(await hasLooked(viewer.id, id, what))) return notFound();
  const picture = await readIdPicture(id, what);
  if (!picture) return notFound();
  return new Response(new Uint8Array(picture), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function notFound() {
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}
