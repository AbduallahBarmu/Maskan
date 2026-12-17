'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ResultCard, ResultCardSkeleton } from '@/features/listings/ResultCard';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { FiltersPanel } from './FiltersPanel';
import {
  applyFilters,
  emptyFilters,
  filterKey,
  pillOn,
  pills,
  togglePill,
  type SearchFilters,
} from './filters';

const DEFAULT_CITY = 'Istanbul';
const DEFAULT_IN = '2027-01-12';
const DEFAULT_OUT = '2027-03-12';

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
  const city = params.get('city')?.trim() || DEFAULT_CITY;
  const checkIn = params.get('in') || DEFAULT_IN;
  const checkOut = params.get('out') || DEFAULT_OUT;

  const [filters, setFilters] = useState<SearchFilters>(emptyFilters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notifyRequested, setNotifyRequested] = useState(false);
  const t = useTranslations('search');
  const tc = useTranslations('common');

  const inCity = listings.filter((listing) => listing.city.toLowerCase() === city.toLowerCase());
  const results = applyFilters(inCity, filters);
  const saved = new Set(savedIds);

  const applyFromSheet = (next: SearchFilters) => {
    setFilters(next);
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
            <div className="sumbar">
              <div className="part">
                <small>{t('where')}</small>
                <span className="b">{city}</span>
              </div>
              <div className="part">
                <small>{t('dates')}</small>
                <span className="b">
                  {tc('dateRange', { from: formatDayMonth(checkIn), to: formatDayMonth(checkOut) })}
                </span>
              </div>
              <div className="part">
                <small>{t('guests')}</small>
                <span className="b">1</span>
              </div>
              <Link className="btn btn-teal btn-sm" href={routes.home}>
                <Icon name="search" />
                {t('change')}
              </Link>
            </div>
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
                key={`${pill.kind}-${pill.id}`}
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
              key={filterKey(filters)}
              listings={inCity}
              initial={filters}
              onApply={setFilters}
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
        {sheetOpen && <FiltersPanel listings={inCity} initial={filters} onApply={applyFromSheet} />}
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
