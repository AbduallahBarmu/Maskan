'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ResultCard, ResultCardSkeleton } from '@/features/listings/ResultCard';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { FiltersPanel, type SearchPlace } from './FiltersPanel';
import {
  applyFilters,
  DEFAULT_CITY,
  emptyFilters,
  filterKey,
  pillOn,
  pills,
  searchDates,
  togglePill,
  type SearchFilters,
} from './filters';

/** Narrow screens show the filters in a sheet instead of the sidebar (see globals.css). */
const NARROW = '(max-width: 959px)';

export interface SearchResultsProps {
  listings: Listing[];
  /** Stays the signed-in member saved; empty for visitors. */
  savedIds: string[];
  signedIn: boolean;
}

export function SearchResults({ listings, savedIds, signedIn }: SearchResultsProps) {
  const params = useSearchParams();
  const router = useRouter();
  const city = params.get('city')?.trim() || DEFAULT_CITY;
  // The server already left out stays taken on these dates.
  const dates = searchDates(params.get('in'), params.get('out'));
  const place: SearchPlace = {
    city,
    checkIn: dates?.checkIn ?? '',
    checkOut: dates?.checkOut ?? '',
  };

  const [filters, setFilters] = useState<SearchFilters>(emptyFilters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notifyRequested, setNotifyRequested] = useState(false);
  const t = useTranslations('search');
  const tc = useTranslations('common');

  const inCity = listings.filter((listing) => listing.city.toLowerCase() === city.toLowerCase());
  const results = applyFilters(inCity, filters);
  const saved = new Set(savedIds);

  /** Filters stay on the page; where and when go in the address, so links keep them. */
  function apply(next: SearchFilters, nextPlace: SearchPlace) {
    setFilters(next);
    if (
      nextPlace.city !== place.city ||
      nextPlace.checkIn !== place.checkIn ||
      nextPlace.checkOut !== place.checkOut
    ) {
      const query = new URLSearchParams({ city: nextPlace.city });
      if (nextPlace.checkIn && nextPlace.checkOut) {
        query.set('in', nextPlace.checkIn);
        query.set('out', nextPlace.checkOut);
      }
      router.replace(`${routes.search}?${query}`, { scroll: false });
    }
  }

  const applyFromSheet = (next: SearchFilters, nextPlace: SearchPlace) => {
    apply(next, nextPlace);
    setSheetOpen(false);
  };

  function onAllFilters() {
    if (window.matchMedia(NARROW).matches) setSheetOpen(true);
    else setSidebarOpen((open) => !open);
  }

  return (
    <div className="srch">
      <header className="shead">
        <div className="shead-top">
          <div className="row" style={{ gap: '4px 14px', alignItems: 'baseline' }}>
            <h1 className="stitle">{t('title', { city })}</h1>
            <span className="meta count">{tc('stayCount', { count: results.length })}</span>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <button
              type="button"
              className="pill"
              aria-controls="search-filters"
              aria-expanded={sidebarOpen}
              onClick={onAllFilters}
            >
              <Icon name="filter" />
              {t('allFilters')}
            </button>
          </div>
        </div>

        <div className="pills" role="group" aria-label={t('quickFilters')}>
          {pills.map((pill) => {
            const on = pillOn(filters, pill);
            return (
              <button
                key={pill.id}
                type="button"
                className={on ? 'pill on' : 'pill'}
                aria-pressed={on}
                onClick={() => setFilters(togglePill(filters, pill))}
              >
                <span className={pill.id === 'hijabi' ? 'pill-moon' : undefined}>
                  <Icon name={pill.icon} size={18} />
                </span>
                {t(`pills.${pill.id}`)}
              </button>
            );
          })}
        </div>
      </header>

      <div className={sidebarOpen ? 'sbody' : 'sbody wide'}>
        {sidebarOpen && (
          <aside className="fside" id="search-filters" aria-labelledby="filters-side-title">
            <h2 className="eyebrow" id="filters-side-title">
              {t('filtersTitle')}
            </h2>
            {/* A new key when the applied filters change (a pill, Clear filters) resets the draft. */}
            <FiltersPanel
              key={`${filterKey(filters)}|${place.city}|${place.checkIn}|${place.checkOut}`}
              listings={listings}
              initial={filters}
              initialPlace={place}
              onApply={apply}
            />
          </aside>
        )}

        <div className="rmain">
          {results.length > 0 ? (
            <div className="rgrid">
              {results.map((listing, i) => (
                <ResultCard
                  key={listing.id}
                  listing={listing}
                  eager={i < 3}
                  saved={saved.has(listing.id)}
                  signedIn={signedIn}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title={t('empty.title')}
              body={t('empty.body')}
              actions={
                <>
                  <button
                    type="button"
                    className="btn btn-teal"
                    onClick={() => setFilters(emptyFilters)}
                  >
                    {t('empty.clear')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-line"
                    onClick={() => setNotifyRequested(true)}
                    disabled={notifyRequested}
                  >
                    {notifyRequested ? t('empty.notifyDone') : t('empty.notify')}
                  </button>
                  <Link className="btn btn-ghost" href={routes.plans}>
                    {t('empty.postPlan')}
                  </Link>
                </>
              }
              status={notifyRequested ? t('empty.notifyStatus', { city }) : ''}
            />
          )}
        </div>
      </div>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={t('allFilters')}
        closeLabel={tc('close')}
      >
        {sheetOpen && (
          <FiltersPanel
            listings={listings}
            initial={filters}
            initialPlace={place}
            onApply={applyFromSheet}
          />
        )}
      </BottomSheet>
    </div>
  );
}

/** Shown while results load. Mirrors the real page; the page chrome stays real. */
export function SearchResultsSkeleton() {
  const t = useTranslations('search.loading');
  return (
    <div className="srch">
      <header className="shead">
        <div className="col-s">
          <span className="eyebrow">{t('eyebrow')}</span>
          <h1 className="stitle">{t('title')}</h1>
        </div>
        <p role="status" className="meta">
          {t('status')}
        </p>
      </header>
      <div className="sbody">
        <div className="fside" aria-hidden="true" />
        <div className="rmain">
          <div className="rgrid">
            {[0, 1, 2].map((i) => (
              <ResultCardSkeleton key={i} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
