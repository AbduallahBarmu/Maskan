'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { Pattern } from '@/components/Pattern';
import { ResultCard, ResultCardSkeleton } from '@/features/listings/ResultCard';
import { SearchMap } from '@/features/listings/SearchMap';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { FiltersPanel } from './FiltersPanel';
import {
  applyFilters,
  emptyFilters,
  quickFilterLabels,
  toggle,
  type SearchFilters,
} from './filters';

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

  const inCity = listings.filter((listing) => listing.city.toLowerCase() === city.toLowerCase());
  const results = applyFilters(inCity, filters);

  if (showFilters) {
    return (
      <FiltersPanel
        listings={inCity}
        initial={filters}
        onClose={() => setShowFilters(false)}
        onApply={(next) => {
          setFilters(next);
          setShowFilters(false);
        }}
      />
    );
  }

  return (
    <div className="col-l">
      <div className="col" style={{ gap: 20 }}>
        <div className="between">
          <div className="col-s">
            <span className="eyebrow">
              {results.length} {results.length === 1 ? 'stay' : 'stays'}
            </span>
            <h1 className="h2">Stays in {city}</h1>
          </div>
          <div className="sumbar">
            <div className="part">
              <small>Where</small>
              <span className="b">{city}</span>
            </div>
            <div className="part">
              <small>Dates</small>
              <span className="b">
                {formatDayMonth(checkIn)} to {formatDayMonth(checkOut)}
              </span>
            </div>
            <div className="part">
              <small>Guests</small>
              <span className="b">1</span>
            </div>
            <Link className="btn btn-teal btn-sm" href={routes.home}>
              <Icon name="search" />
              Change
            </Link>
          </div>
        </div>

        <div className="row" style={{ flexWrap: 'nowrap', gap: 12 }}>
          <button
            type="button"
            className="btn btn-line btn-sm"
            onClick={() => setShowFilters(true)}
          >
            <Icon name="filter" />
            All filters
          </button>
          <div className="filters" role="group" aria-label="Quick filters">
            {quickFilterLabels.map((chip) => {
              const on = filters.quick.has(chip.id);
              return (
                <button
                  key={chip.id}
                  type="button"
                  className={on ? 'chip on' : 'chip'}
                  aria-pressed={on}
                  onClick={() => setFilters({ ...filters, quick: toggle(filters.quick, chip.id) })}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {results.length > 0 ? (
        <div className="results">
          <div className="col" style={{ gap: 20 }}>
            {results.map((listing, i) => (
              <ResultCard key={listing.id} listing={listing} eager={i === 0} />
            ))}
          </div>
          <SearchMap listings={results} activeId={results[0]?.id} />
        </div>
      ) : (
        <div className="panel ivory center narrow">
          <Pattern fade />
          <div className="col center" style={{ gap: 14 }}>
            <span style={{ color: 'var(--gold)' }}>
              <Icon name="moon" size={44} />
            </span>
            <h2 className="h3">No stays match these dates yet</h2>
            <p className="meta">
              Try nearby dates, a wider area or fewer filters. We can tell you when a new stay
              matches.
            </p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-teal"
                onClick={() => setFilters(emptyFilters)}
              >
                Clear filters
              </button>
              <button
                type="button"
                className="btn btn-line"
                onClick={() => setNotifyRequested(true)}
                disabled={notifyRequested}
              >
                {notifyRequested ? 'We will tell you' : 'Tell me when one is added'}
              </button>
              <Link className="btn btn-ghost" href={routes.plans}>
                Post a travel plan
              </Link>
            </div>
            <p className="small" role="status">
              {notifyRequested ? `We will email you when a stay in ${city} matches.` : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Shown while results load. Mirrors the real cards; the page chrome stays real. */
export function SearchResultsSkeleton() {
  return (
    <div className="col-l">
      <div className="col-s">
        <span className="eyebrow">Stays</span>
        <h1 className="h2">Finding stays</h1>
      </div>
      <p role="status" className="meta">
        Looking for stays…
      </p>
      <div className="col">
        {[0, 1, 2].map((i) => (
          <ResultCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
