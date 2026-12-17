import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SearchResults, SearchResultsSkeleton } from '@/features/search/SearchResults';
import { getSearchableListings } from '@/server/services/listings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('stays') };
}

/** Read at request time: a host's ban or hold must hide her rooms at once. */
async function Results() {
  await connection();
  return <SearchResults listings={await getSearchableListings()} />;
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchResultsSkeleton />}>
      <Results />
    </Suspense>
  );
}
