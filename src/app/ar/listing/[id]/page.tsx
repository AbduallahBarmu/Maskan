import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ListingPage } from '@/features/listing/ListingPage';
import { ListingPageSkeleton } from '@/features/listing/ListingPageSkeleton';
import { listingTitle } from '@/lib/listings';
import { getListing, getListingIds } from '@/server/services/listings';

export async function generateStaticParams() {
  return (await getListingIds()).map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: PageProps<'/ar/listing/[id]'>): Promise<Metadata> {
  const listing = await getListing((await params).id);
  const t = await getTranslations({ locale: 'ar', namespace: 'metadata' });
  return { title: listing ? listingTitle(listing, 'ar') : t('stay') };
}

/** The listing page in Arabic, right to left. */
export default function Page({ params }: PageProps<'/ar/listing/[id]'>) {
  return (
    <Suspense fallback={<ListingPageSkeleton locale="ar" />}>
      <ListingPage params={params} locale="ar" />
    </Suspense>
  );
}
