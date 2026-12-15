import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { SiteShell } from '@/components/SiteShell';
import { currentMember } from '@/data/session';
import { RequestForm } from '@/features/booking/RequestForm';
import { listingCopyByLocale } from '@/i18n/listing';
import { addMonths, getListing, listingIds } from '@/lib/listings';
import { ARABIC_SAMPLE_LISTING, routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';

export const metadata: Metadata = { title: 'Request to book' };

export function generateStaticParams() {
  return listingIds().map((id) => ({ id }));
}

const cancellationSummary: Record<Listing['cancellation'], string> = {
  flexible: 'Free until 1 day before check in.',
  moderate: 'Free until 5 days before check in.',
  strict: 'Free until 14 days before check in.',
};

async function Request({ params }: { params: Promise<{ id: string }> }) {
  const listing = await getListing((await params).id);
  if (!listing) notFound();
  const t = listingCopyByLocale.en;
  return (
    <RequestForm
      listing={listing}
      member={currentMember}
      homeTypeLabel={t.homeType[listing.homeType]}
      cancellationTitle={t.cancellationTitle[listing.cancellation]}
      cancellationSummary={cancellationSummary[listing.cancellation]}
      defaultCheckIn={listing.availableFrom}
      defaultCheckOut={addMonths(listing.availableFrom, 2)}
    />
  );
}

export default function RequestPage({ params }: PageProps<'/listing/[id]/request'>) {
  return (
    <SiteShell
      variant="member"
      activeTab="stays"
      languageLink={{ href: routes.listingAr(ARABIC_SAMPLE_LISTING), label: 'العربية', lang: 'ar' }}
    >
      <main className="wrap main tight">
        <Suspense
          fallback={
            <div className="card narrow" role="status">
              <h1 className="h3">Loading your request…</h1>
              <div className="skel" />
              <div className="skel" style={{ width: '60%' }} />
            </div>
          }
        >
          <Request params={params} />
        </Suspense>
      </main>
    </SiteShell>
  );
}
