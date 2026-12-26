import { isPhotoSize } from '@/lib/photo-rules';
import { readPhoto } from '@/server/services/photos';
import { isStaff } from '@/lib/account-rules';
import { checkedStaffWho } from '@/server/services/admin/core';
import { getViewer } from '@/server/services/session';

/**
 * One size of a listing photo. Storage is private: approved photos are served to anyone
 * (they never change, so browsers may keep them), pending ones only to the host and staff
 * who may review listings.
 */
export async function GET(_request: Request, { params }: RouteContext<'/api/photos/[id]/[size]'>) {
  const { id, size } = await params;
  if (!isPhotoSize(size)) return new Response(null, { status: 404 });
  const viewer = await getViewer();
  const reader =
    viewer && isStaff(viewer.roles)
      ? (await checkedStaffWho('listings', 'deleteListings')) && viewer
      : viewer;
  const photo = await readPhoto(id, size, reader);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.body), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': photo.public ? 'public, max-age=31536000, immutable' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
