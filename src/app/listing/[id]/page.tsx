import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListingPage } from '@/features/listing/ListingPage';
import { ListingPageSkeleton } from '@/features/listing/ListingPageSkeleton';
import { getListing, listingIds } from '@/lib/listings';

export function generateStaticParams() {
  return listingIds().map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<'/listing/[id]'>): Promise<Metadata> {
  const listing = await getListing((await params).id);
  return { title: listing?.title ?? 'Stay' };
}

export default function Page({ params }: PageProps<'/listing/[id]'>) {
  return (
    <Suspense fallback={<ListingPageSkeleton />}>
      <ListingPage params={params} locale="en" />
    </Suspense>
  );
}
