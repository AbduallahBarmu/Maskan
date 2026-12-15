'use client';

import { SiteShell } from '@/components/SiteShell';
import { ARABIC_SAMPLE_LISTING, routes } from '@/lib/routes';

export default function SearchError({ retry }: { retry: () => void }) {
  return (
    <SiteShell
      variant="member"
      activeTab="stays"
      languageLink={{ href: routes.listingAr(ARABIC_SAMPLE_LISTING), label: 'العربية', lang: 'ar' }}
    >
      <main className="wrap main tight">
        <div className="card narrow" role="alert">
          <h1 className="h3">We could not load stays</h1>
          <p className="meta">Check your connection. Your city, dates and filters are saved.</p>
          <div>
            <button type="button" className="btn btn-teal" onClick={() => retry()}>
              Try again
            </button>
          </div>
        </div>
      </main>
    </SiteShell>
  );
}
