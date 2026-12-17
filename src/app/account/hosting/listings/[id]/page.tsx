import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ListingState } from '@/features/hosting/ListingState';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('hostingListing') };
}

export default function HostListingPage({ params }: PageProps<'/account/hosting/listings/[id]'>) {
  return (
    <Suspense fallback={<div className="narrow skel" style={{ height: 320 }} />}>
      <ListingState params={params} />
    </Suspense>
  );
}
