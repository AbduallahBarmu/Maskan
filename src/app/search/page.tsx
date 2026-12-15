import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteShell } from '@/components/SiteShell';
import { SearchResults, SearchResultsSkeleton } from '@/features/search/SearchResults';
import { getListings } from '@/lib/listings';
import { ARABIC_SAMPLE_LISTING, routes } from '@/lib/routes';

export const metadata: Metadata = { title: 'Stays' };

export default async function SearchPage() {
  const listings = await getListings();
  return (
    <SiteShell
      variant="member"
      activeTab="stays"
      languageLink={{ href: routes.listingAr(ARABIC_SAMPLE_LISTING), label: 'العربية', lang: 'ar' }}
    >
      <main className="wrap main tight">
        <Suspense fallback={<SearchResultsSkeleton />}>
          <SearchResults listings={listings} />
        </Suspense>
      </main>
    </SiteShell>
  );
}
