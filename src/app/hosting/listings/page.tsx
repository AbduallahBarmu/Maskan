import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Listings } from '@/features/hosting/Listings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('hostingListings') };
}

export default function ListingsPage() {
  return (
    <Suspense fallback={<div className="skel" style={{ height: 320 }} />}>
      <Listings />
    </Suspense>
  );
}
