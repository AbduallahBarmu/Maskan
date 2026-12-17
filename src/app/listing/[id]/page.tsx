import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ListingPage } from '@/features/listing/ListingPage';
import { ListingPageSkeleton } from '@/features/listing/ListingPageSkeleton';
import { listingTitle } from '@/lib/listings';
import { getListing } from '@/server/services/listings';

// No generateStaticParams: whether a listing shows depends on its host's standing, in the
// database, so the page renders at request time behind the Suspense below.

export async function generateMetadata({ params }: PageProps<'/listing/[id]'>): Promise<Metadata> {
  const listing = await getListing((await params).id);
  const t = await getTranslations('metadata');
  return { title: listing ? listingTitle(listing, 'en') : t('stay') };
}

export default function Page({ params }: PageProps<'/listing/[id]'>) {
  return (
    <Suspense fallback={<ListingPageSkeleton />}>
      <ListingPage params={params} locale="en" />
    </Suspense>
  );
}
