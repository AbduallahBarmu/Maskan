'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { ResultCard, ResultCardSkeleton } from '@/features/listings/ResultCard';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { FiltersPanel } from './FiltersPanel';
import { applyFilters, emptyFilters, quickFilters, toggle, type SearchFilters } from './filters';

const DEFAULT_CITY = 'Istanbul';
const DEFAULT_IN = '2027-01-12';
const DEFAULT_OUT = '2027-03-12';

export function SearchResults({ listings }: { listings: Listing[] }) {
  const params = useSearchParams();
  const city = params.get('city')?.trim() || DEFAULT_CITY;
  const checkIn = params.get('in') || DEFAULT_IN;
  const checkOut = params.get('out') || DEFAULT_OUT;

  const [filters, setFilters] = useState<SearchFilters>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [notifyRequested, setNotifyRequested] = useState(false);
  const t = useTranslations('search');
  const tc = useTranslations('common');

  const inCity = listings.filter((listing) => listing.city.toLowerCase() === city.toLowerCase());
  const results = applyFilters(inCity, filters);

  // A new key when the applied filters change (a chip, Clear filters) resets the sidebar's draft.
  const filtersKey = filterKey(filters);
  const applyFromSheet = (next: SearchFilters) => {
    setFilters(next);
    setShowFilters(false);
  };

  return (
    <div className="col-l">
      <div className="col" style={{ gap: 20 }}>
        <div className="between">
          <div className="row" style={{ gap: '4px 16px', alignItems: 'baseline' }}>
            <h1 className="h2">{t('title', { city })}</h1>
            <span className="meta count">{tc('stayCount', { count: results.length })}</span>
          </div>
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
        </div>

        <div className="row" style={{ flexWrap: 'nowrap', gap: 12 }}>
          <button
            type="button"
            className="btn btn-line btn-sm fbtn"
            onClick={() => setShowFilters(true)}
          >
            <Icon name="filter" />
            {t('allFilters')}
          </button>
          <div className="filters" role="group" aria-label={t('quickFilters')}>
            {quickFilters.map((id) => {
              const on = filters.quick.has(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={on ? 'chip on' : 'chip'}
                  aria-pressed={on}
                  onClick={() => setFilters({ ...filters, quick: toggle(filters.quick, id) })}
                >
                  {t(`quick.${id}`)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="results">
        <aside className="fside" aria-labelledby="filters-side-title">
          <h2 className="eyebrow" id="filters-side-title">
            {t('filtersTitle')}
          </h2>
          <FiltersPanel key={filtersKey} listings={inCity} initial={filters} onApply={setFilters} />
        </aside>

        <div className="rmain">
          {results.length > 0 ? (
            <div className="rgrid">
              {results.map((listing, i) => (
                <ResultCard key={listing.id} listing={listing} eager={i < 2} />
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
        open={showFilters}
        onClose={() => setShowFilters(false)}
        title={t('allFilters')}
        closeLabel={tc('close')}
      >
        {showFilters && (
          <FiltersPanel listings={inCity} initial={filters} onApply={applyFromSheet} />
        )}
      </BottomSheet>
    </div>
  );
}

/** One string per set of filters, so the sidebar can start over when they change. */
function filterKey(filters: SearchFilters): string {
  return [
    [...filters.quick].sort().join(','),
    filters.trustedOnly,
    filters.area,
    filters.language,
  ].join('|');
}

/** Shown while results load. Mirrors the real cards; the page chrome stays real. */
export function SearchResultsSkeleton() {
  const t = useTranslations('search.loading');
  return (
    <div className="col-l">
      <div className="col-s">
        <span className="eyebrow">{t('eyebrow')}</span>
        <h1 className="h2">{t('title')}</h1>
      </div>
      <p role="status" className="meta">
        {t('status')}
      </p>
      <div className="rgrid">
        {[0, 1, 2, 3].map((i) => (
          <ResultCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
