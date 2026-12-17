import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SearchResults, SearchResultsSkeleton } from '@/features/search/SearchResults';
import { withStats } from '@/server/services/host-stats';
import { getSearchableListings } from '@/server/services/listings';
import { getSavedIds } from '@/server/services/saved';
import { getViewer } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('stays') };
}

/** Read at request time: a host's ban or hold must hide her rooms at once. */
async function Results() {
  await connection();
  const [listings, viewer] = await Promise.all([
    getSearchableListings().then((list) => withStats(list, new Date())),
    getViewer(),
  ]);
  const savedIds = viewer ? await getSavedIds(viewer.id) : [];
  return <SearchResults listings={listings} savedIds={savedIds} signedIn={!!viewer} />;
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchResultsSkeleton />}>
      <Results />
    </Suspense>
  );
}
