'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRef, useState, useTransition } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ResultCard, ResultCardSkeleton } from '@/features/listings/ResultCard';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { FiltersPanel } from './FiltersPanel';
import {
  emptyFilters,
  filterKey,
  readSearch,
  writeSearch,
  type SearchFilters,
  type SearchPlace,
} from './filters';

export interface SearchResultsProps {
  /** The stays that match the address, found by the database. */
  listings: Listing[];
  /** Top of the price slider for this city, in dollars a night. */
  priceCeiling: number;
  /** Stays the signed-in member saved; empty for visitors. */
  savedIds: string[];
  signedIn: boolean;
}

export function SearchResults({ listings, priceCeiling, savedIds, signedIn }: SearchResultsProps) {
  const params = useSearchParams();
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const fromAddress = readSearch(new URLSearchParams(params.toString()));
  // While a search loads, quick clicks build on what she asked for last, not the old address.
  const requested = useRef(fromAddress);
  const { filters, place } = loading ? requested.current : fromAddress;
  const city = place.city;
  const [sheetOpen, setSheetOpen] = useState(false);
  const t = useTranslations('search');
  const tc = useTranslations('common');

  const results = listings;
  const saved = new Set(savedIds);

  /** Every filter goes in the address: the server searches, and links keep the search. */
  function apply(next: SearchFilters, nextPlace: SearchPlace = place) {
    requested.current = { filters: next, place: nextPlace };
    startLoading(() => {
      router.replace(`${routes.search}?${writeSearch(next, nextPlace)}`, { scroll: false });
    });
  }

  /** Every filter and the dates; the city stays. */
  const clear = () => apply(emptyFilters, { ...place, checkIn: '', checkOut: '' });

  const applyFromSheet = (next: SearchFilters, nextPlace: SearchPlace) => {
    apply(next, nextPlace);
    setSheetOpen(false);
  };

  return (
    <div className="srch">
      <header className="shead">
        <div className="shead-top">
          <div className="col-s" style={{ gap: 6 }}>
            <h1 className="stitle">{t('title', { city })}</h1>
            <p className="meta">{tc('stayCount', { count: results.length })}</p>
          </div>
          {/* Phones only: wide screens always show the filters beside the stays. */}
          <button
            type="button"
            className="pill sfilters"
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen(true)}
          >
            <Icon name="filter" />
            {t('allFilters')}
          </button>
        </div>
      </header>

      <div className="sbody">
        <aside className="fside" id="search-filters" aria-labelledby="filters-side-title">
          {/* A new key when the applied filters change (Reset all, Clear filters) resets the draft. */}
          <FiltersPanel
            headingId="filters-side-title"
            key={`${filterKey(filters)}|${place.city}|${place.checkIn}|${place.checkOut}`}
            priceCeiling={priceCeiling}
            matching={results.length}
            initial={filters}
            initialPlace={place}
            onApply={apply}
          />
        </aside>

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
                <button type="button" className="btn btn-teal" onClick={clear}>
                  {t('empty.clear')}
                </button>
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
            showHeading={false}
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
        <div className="fside" aria-hidden="true">
          <div className="fpanel skel-panel">
            <div className="skel" style={{ height: 22, width: '45%' }} />
            <div className="skel" style={{ height: 46 }} />
            <div className="skel" style={{ height: 46 }} />
            <div className="skel" style={{ width: '70%' }} />
            <div className="skel" style={{ width: '60%' }} />
          </div>
        </div>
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
