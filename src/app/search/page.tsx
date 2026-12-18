import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { readSearch, toStaySearch } from '@/features/search/filters';
import { SearchResults, SearchResultsSkeleton } from '@/features/search/SearchResults';
import { forVisitor } from '@/lib/listings';
import { withStats } from '@/server/services/host-stats';
import { priceCeiling, searchStays } from '@/server/services/listings';
import { getAlerts } from '@/server/services/alerts';
import { getSavedIds } from '@/server/services/saved';
import { getViewer } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('stays') };
}

/**
 * Read at request time: a host's ban or hold must hide her rooms at once. Every filter in
 * the address (city, dates, pills, stay type, price) runs in the database.
 */
async function Results({ searchParams }: Pick<PageProps<'/search'>, 'searchParams'>) {
  await connection();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') params.set(key, value);
  }
  const { filters, place } = readSearch(params);
  const now = new Date();
  const [found, ceiling, viewer] = await Promise.all([
    searchStays(toStaySearch(filters, place), now),
    priceCeiling(place.city),
    getViewer(),
  ]);
  // Visitors without an account never get a host's face (D-15).
  const listings = await withStats(viewer ? found : found.map(forVisitor), now);
  const savedIds = viewer ? await getSavedIds(viewer.id) : [];
  const alertCities = viewer
    ? (await getAlerts(viewer.id, now)).filter((a) => a.kind === 'stay').map((a) => a.city)
    : [];
  return (
    <SearchResults
      listings={listings}
      priceCeiling={ceiling}
      savedIds={savedIds}
      alertCities={alertCities}
      signedIn={!!viewer}
    />
  );
}

export default function SearchPage({ searchParams }: PageProps<'/search'>) {
  return (
    <Suspense fallback={<SearchResultsSkeleton />}>
      <Results searchParams={searchParams} />
    </Suspense>
  );
}
