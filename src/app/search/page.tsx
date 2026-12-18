import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { searchDates } from '@/features/search/filters';
import { SearchResults, SearchResultsSkeleton } from '@/features/search/SearchResults';
import { withStats } from '@/server/services/host-stats';
import { getSearchableListings } from '@/server/services/listings';
import { getSavedIds } from '@/server/services/saved';
import { getViewer } from '@/server/services/session';
import { freeBetween } from '@/server/services/stays';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('stays') };
}

/**
 * Read at request time: a host's ban or hold must hide her rooms at once. With dates,
 * only stays free on every night are shown.
 */
async function Results({ searchParams }: Pick<PageProps<'/search'>, 'searchParams'>) {
  await connection();
  const params = await searchParams;
  const one = (value: string | string[] | undefined) =>
    typeof value === 'string' ? value : undefined;
  const dates = searchDates(one(params.in), one(params.out));
  const now = new Date();
  const [all, viewer] = await Promise.all([getSearchableListings(), getViewer()]);
  const listings = await withStats(dates ? await freeBetween(all, dates, now) : all, now);
  const savedIds = viewer ? await getSavedIds(viewer.id) : [];
  return <SearchResults listings={listings} savedIds={savedIds} signedIn={!!viewer} />;
}

export default function SearchPage({ searchParams }: PageProps<'/search'>) {
  return (
    <Suspense fallback={<SearchResultsSkeleton />}>
      <Results searchParams={searchParams} />
    </Suspense>
  );
}
