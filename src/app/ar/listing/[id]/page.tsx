import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListingPage } from '@/features/listing/ListingPage';
import { ListingPageSkeleton } from '@/features/listing/ListingPageSkeleton';
import { getListing, listingCopy, listingIds } from '@/lib/listings';

export function generateStaticParams() {
  return listingIds().map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: PageProps<'/ar/listing/[id]'>): Promise<Metadata> {
  const listing = await getListing((await params).id);
  return { title: listing ? listingCopy(listing, 'ar').title : 'إقامة' };
}

/** The listing page in Arabic, right to left. */
export default function Page({ params }: PageProps<'/ar/listing/[id]'>) {
  return (
    <Suspense fallback={<ListingPageSkeleton locale="ar" />}>
      <ListingPage params={params} locale="ar" />
    </Suspense>
  );
}
