import { readProfilePhoto } from '@/server/services/profile-photos';
import { getViewer } from '@/server/services/session';

/**
 * A member's profile photo: for verified women, herself and staff. Anyone else gets "not
 * found", and the app shows her initial instead.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/profile-photos/[member]/[id]'>,
) {
  const { member, id } = await params;
  const photo = await readProfilePhoto(member, id, await getViewer());
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: {
      'Content-Type': 'image/jpeg',
      // Private to this browser; a new photo has a new address.
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
