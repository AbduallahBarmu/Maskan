'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type CSSProperties } from 'react';
import { PushButton } from '@/components/PushButton';
import { previewStaysAction } from '@/server/actions/search';
import type { QuickFilter } from '@/lib/listings';
import {
  emptyFilters,
  SEARCH_CITIES,
  stayTypes,
  toggle,
  writeSearch,
  type PriceRange,
  type SearchFilters,
  type SearchPlace,
} from './filters';

export interface FiltersPanelProps {
  /** Top of the price slider for the applied city, in dollars a night. */
  priceCeiling: number;
  /** How many stays the applied filters found. */
  matching: number;
  initial: SearchFilters;
  initialPlace: SearchPlace;
  onApply: (filters: SearchFilters, place: SearchPlace) => void;
  /** Id for the "Filter by" heading, so the sidebar can be named by it. */
  headingId?: string;
  /** The filters sheet has its own title: there the heading is left out, and Reset all goes to the foot. */
  showHeading?: boolean;
}

/** Yes-or-no filters in the panel, by group. Labels: `search.filters`. */
const hostingFilters = ['free', 'paid'] as const satisfies readonly QuickFilter[];
const transportFilters = ['masjid', 'metro'] as const satisfies readonly QuickFilter[];

/**
 * Free and Paid both ticked means either: the search treats every yes-or-no filter as
 * "must match", so both are left out instead of finding nothing.
 */
function forSearch(filters: SearchFilters): SearchFilters {
  if (!filters.quick.has('free') || !filters.quick.has('paid')) return filters;
  const quick = new Set(filters.quick);
  quick.delete('free');
  quick.delete('paid');
  return { ...filters, quick };
}

const sameCity = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Where, dates, free or paid, stay type, price and transport, in the sidebar on wide
 * screens and in the filters sheet on phones. Edits a draft; nothing changes until she
 * presses Apply filters, or Reset all.
 */
export function FiltersPanel({
  priceCeiling,
  matching,
  initial,
  initialPlace,
  onApply,
  headingId,
  showHeading = true,
}: FiltersPanelProps) {
  const t = useTranslations('search.filters');
  const tc = useTranslations('common');
  const id = useId();
  const [draft, setDraft] = useState<SearchFilters>(initial);
  const [place, setPlace] = useState<SearchPlace>(initialPlace);
  // The draft's count and price ceiling come from the server as she changes things.
  const [preview, setPreview] = useState({ count: matching, ceiling: priceCeiling });
  // The ceiling depends on the city only: the applied city's comes with the page.
  const ceiling = sameCity(place.city, initialPlace.city) ? priceCeiling : preview.ceiling;
  const bounds: PriceRange = { min: 0, max: ceiling };
  const [range, setRange] = useState<PriceRange | null>(initial.price);
  const shown = range ?? bounds;
  // A city from the Home search that is not on the list still shows as chosen.
  const cities = SEARCH_CITIES.some((city) => sameCity(city, initialPlace.city))
    ? SEARCH_CITIES
    : [initialPlace.city, ...SEARCH_CITIES];

  // The full range means any price, so stays in other currencies still show.
  const price = !range || (range.min <= bounds.min && range.max >= bounds.max) ? null : range;
  const next: SearchFilters = forSearch({ ...draft, price });
  const halfDates = !place.checkIn !== !place.checkOut;
  const badDates = halfDates || (!!place.checkIn && place.checkOut <= place.checkIn);
  const query = writeSearch(next, place).toString();
  const unchanged = query === writeSearch(initial, initialPlace).toString();

  useEffect(() => {
    if (badDates || unchanged) return;
    let current = true;
    const timer = setTimeout(() => {
      previewStaysAction(query)
        .then((result) => {
          if (current) setPreview(result);
        })
        .catch(() => {
          // The count stays as it was; Apply still searches.
        });
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, badDates, unchanged]);
  const count = unchanged ? matching : preview.count;

  const reset = () => {
    const cleared = { ...place, checkIn: '', checkOut: '' };
    setDraft(emptyFilters);
    setPlace(cleared);
    setRange(null);
    onApply(emptyFilters, cleared);
  };

  /** One yes-or-no filter as a checkbox. */
  const quickBox = (filter: QuickFilter) => (
    <label key={filter} className="chk">
      <input
        type="checkbox"
        checked={draft.quick.has(filter)}
        onChange={() => setDraft({ ...draft, quick: toggle(draft.quick, filter) })}
      />
      <span>{t(filter as 'free' | 'paid' | 'masjid' | 'metro')}</span>
    </label>
  );

  return (
    <div className="fpanel">
      {showHeading && (
        <div className="fhead">
          <h2 className="ftitle" id={headingId}>
            {t('filterBy')}
          </h2>
          <button type="button" className="freset" onClick={reset}>
            {t('resetAll')}
          </button>
        </div>
      )}

      <fieldset className="fgroup">
        <legend className="flbl">{t('where')}</legend>
        <div className="fcities">
          {cities.map((city) => (
            <label key={city} className="fcity">
              <input
                type="radio"
                name={`${id}-city`}
                className="sr-only"
                checked={sameCity(city, place.city)}
                onChange={() => setPlace({ ...place, city })}
              />
              <span>{city}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('dates')}</legend>
        <div className="fdates">
          <div className="fld">
            <label htmlFor={`${id}-in`}>{tc('checkIn')}</label>
            <input
              id={`${id}-in`}
              type="date"
              value={place.checkIn}
              max={place.checkOut || undefined}
              onChange={(e) => setPlace({ ...place, checkIn: e.target.value })}
            />
          </div>
          <div className="fld">
            <label htmlFor={`${id}-out`}>{tc('checkOut')}</label>
            <input
              id={`${id}-out`}
              type="date"
              value={place.checkOut}
              min={place.checkIn || undefined}
              onChange={(e) => setPlace({ ...place, checkOut: e.target.value })}
            />
          </div>
        </div>
        {badDates ? (
          <p className="hint err" role="alert">
            {halfDates ? t('datesBoth') : t('datesOrder')}
          </p>
        ) : (
          !place.checkIn && <p className="hint">{t('anyDates')}</p>
        )}
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('hosting')}</legend>
        <div className="fchecks">{hostingFilters.map(quickBox)}</div>
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('stayType')}</legend>
        <div className="fchecks">
          {stayTypes.map((type) => (
            <label key={type} className="chk">
              <input
                type="checkbox"
                checked={draft.stayTypes.has(type)}
                onChange={() => setDraft({ ...draft, stayTypes: toggle(draft.stayTypes, type) })}
              />
              <span>{t(`stayTypes.${type}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('price')}</legend>
        {bounds.max > 0 ? (
          <PriceSlider bounds={bounds} value={shown} onChange={setRange} />
        ) : (
          <p className="small">{t('priceNone')}</p>
        )}
        {price && <p className="hint">{t('priceHint')}</p>}
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('transport')}</legend>
        <div className="fchecks">{transportFilters.map(quickBox)}</div>
      </fieldset>

      <div className="col-s factions" style={{ gap: 6 }}>
        <p className="small center" aria-live="polite">
          {badDates ? '' : t('matches', { count })}
        </p>
        <PushButton
          small
          full
          label={t('apply')}
          disabled={badDates}
          onClick={() => onApply(next, place)}
        />
        {!showHeading && (
          <button type="button" className="btn btn-ghost btn-full" onClick={reset}>
            {t('resetAll')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Lowest and highest dollar price on one two-handle slider, with the range above it. */
function PriceSlider({
  bounds,
  value,
  onChange,
}: {
  bounds: PriceRange;
  value: PriceRange;
  onChange: (range: PriceRange) => void;
}) {
  const t = useTranslations('search.filters');
  const clamp = (n: number) => Math.min(bounds.max, Math.max(bounds.min, Math.round(n)));
  const setMin = (n: number) => onChange({ min: Math.min(clamp(n), value.max), max: value.max });
  const setMax = (n: number) => onChange({ min: value.min, max: Math.max(clamp(n), value.min) });
  const span = bounds.max - bounds.min || 1;
  const from = ((value.min - bounds.min) / span) * 100;
  const to = ((value.max - bounds.min) / span) * 100;

  return (
    <div className="col" style={{ gap: 14 }}>
      <p className="fprice-text" aria-hidden="true">
        {t('priceRange', { min: value.min, max: value.max })}
      </p>
      <div className="range2" style={{ '--from': `${from}%`, '--to': `${to}%` } as CSSProperties}>
        <input
          type="range"
          min={bounds.min}
          max={bounds.max}
          value={value.min}
          aria-label={t('priceMin')}
          aria-valuetext={`$${value.min}`}
          onChange={(e) => setMin(Number(e.target.value))}
        />
        <input
          type="range"
          min={bounds.min}
          max={bounds.max}
          value={value.max}
          aria-label={t('priceMax')}
          aria-valuetext={`$${value.max}`}
          onChange={(e) => setMax(Number(e.target.value))}
        />
      </div>
    </div>
  );
}
