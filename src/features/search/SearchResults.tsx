'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRef, useState, useTransition } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ResultCard, ResultCardSkeleton } from '@/features/listings/ResultCard';
import { routes } from '@/lib/routes';
import { tellMeAction } from '@/server/actions/alerts';
import type { Listing } from '@/types/listing';
import { FiltersPanel } from './FiltersPanel';
import {
  emptyFilters,
  filterKey,
  pillOn,
  pills,
  readSearch,
  togglePill,
  writeSearch,
  type SearchFilters,
  type SearchPlace,
} from './filters';

/** Narrow screens show the filters in a sheet instead of the sidebar (see globals.css). */
const NARROW = '(max-width: 959px)';

export interface SearchResultsProps {
  /** The stays that match the address, found by the database. */
  listings: Listing[];
  /** Top of the price slider for this city, in dollars a night. */
  priceCeiling: number;
  /** Stays the signed-in member saved; empty for visitors. */
  savedIds: string[];
  /** Cities she asked to be told about ("Tell me when one is added"). */
  alertCities: string[];
  signedIn: boolean;
}

export function SearchResults({
  listings,
  priceCeiling,
  savedIds,
  alertCities,
  signedIn,
}: SearchResultsProps) {
  const params = useSearchParams();
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const fromAddress = readSearch(new URLSearchParams(params.toString()));
  // While a search loads, quick clicks build on what she asked for last, not the old address.
  const requested = useRef(fromAddress);
  const { filters, place } = loading ? requested.current : fromAddress;
  const city = place.city;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [askedNow, setAskedNow] = useState<string[]>([]);
  const [notifyFailed, setNotifyFailed] = useState(false);
  const t = useTranslations('search');
  const tc = useTranslations('common');

  const results = listings;
  const notifyRequested = alertCities.includes(city) || askedNow.includes(city);
  const saved = new Set(savedIds);

  /** Every filter goes in the address: the server searches, and links keep the search. */
  function apply(next: SearchFilters, nextPlace: SearchPlace = place) {
    requested.current = { filters: next, place: nextPlace };
    startLoading(() => {
      router.replace(`${routes.search}?${writeSearch(next, nextPlace)}`, { scroll: false });
    });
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
                onClick={() => apply(togglePill(filters, pill))}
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
              priceCeiling={priceCeiling}
              matching={results.length}
              initial={filters}
              initialPlace={place}
              onApply={apply}
            />
          </aside>
        )}

        <div className="rmain" aria-busy={loading}>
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
                    onClick={() => apply(emptyFilters)}
                  >
                    {t('empty.clear')}
                  </button>
                  {signedIn ? (
                    <button
                      type="button"
                      className="btn btn-line"
                      onClick={() => {
                        setNotifyFailed(false);
                        tellMeAction('stay', city)
                          .then((result) => {
                            if (result.ok) setAskedNow((list) => [...list, city]);
                            else setNotifyFailed(true);
                          })
                          .catch(() => setNotifyFailed(true));
                      }}
                      disabled={notifyRequested}
                    >
                      {notifyRequested ? t('empty.notifyDone') : t('empty.notify')}
                    </button>
                  ) : (
                    <Link
                      className="btn btn-line"
                      href={`${routes.signIn}?${new URLSearchParams({
                        next: `${routes.search}?${params.toString()}`,
                      })}`}
                    >
                      {t('empty.notify')}
                    </Link>
                  )}
                  <Link className="btn btn-ghost" href={routes.plans}>
                    {t('empty.postPlan')}
                  </Link>
                </>
              }
              status={
                notifyFailed
                  ? t('empty.notifyFailed')
                  : notifyRequested
                    ? t('empty.notifyStatus', { city })
                    : ''
              }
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
            priceCeiling={priceCeiling}
            matching={results.length}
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
