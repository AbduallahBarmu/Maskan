import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ListingEditor } from '@/features/hosting/ListingEditor';
import { storedPhotoIds } from '@/server/services/photos';
import { editsWaiting, isPublished, LISTING_STEPS } from '@/lib/hosting-rules';
import { routes } from '@/lib/routes';
import { TurnedOffNotice } from '@/features/safety/StandingBanner';
import { memberMay } from '@/server/services/member-permissions';
import { getHostListing } from '@/server/services/hosting';
import { getHostingMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('hostingEdit') };
}

async function Editor({ params, searchParams }: PageProps<'/account/hosting/listings/[id]/edit'>) {
  const { id } = await params;
  const { step } = await searchParams;
  const host = await getHostingMember();
  const listing = await getHostListing(host.id, id);
  if (!listing) notFound();
  // Under review it cannot change, nor while changes to a live listing wait: send her to
  // its status instead.
  if (listing.state === 'underReview' || editsWaiting(listing)) {
    redirect(routes.hostingListing(id));
  }
  // Changes to a listing she already sent go on; only a new one waits.
  if (listing.state === 'draft' && !(await memberMay(host, 'publishListings'))) {
    return <TurnedOffNotice />;
  }
  const wanted = Number(Array.isArray(step) ? step[0] : step) || 1;
  // She can open any step she has reached, but not skip ahead of unfinished ones.
  const allowed = Math.min(Math.max(1, wanted), listing.stepsDone + 1, LISTING_STEPS);
  // No key: moving between steps keeps her unsaved edits and photo previews in place.
  const storedPhotos = await storedPhotoIds(id);
  return (
    <ListingEditor
      id={id}
      initial={listing.draft}
      storedPhotos={storedPhotos}
      step={allowed}
      published={isPublished(listing)}
    />
  );
}

export default function EditListingPage(props: PageProps<'/account/hosting/listings/[id]/edit'>) {
  return (
    <Suspense fallback={<div className="narrow skel" style={{ height: 420 }} />}>
      <Editor {...props} />
    </Suspense>
  );
}
