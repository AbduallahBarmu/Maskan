import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SearchResults, SearchResultsSkeleton } from '@/features/search/SearchResults';
import { getSearchableListings } from '@/server/services/listings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('stays') };
}

export default async function SearchPage() {
  const listings = await getSearchableListings();
  return (
    <Suspense fallback={<SearchResultsSkeleton />}>
      <SearchResults listings={listings} />
    </Suspense>
  );
}
