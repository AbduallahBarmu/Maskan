'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type CSSProperties } from 'react';
import type { Listing } from '@/types/listing';
import {
  applyFilters,
  emptyFilters,
  priceBounds,
  SEARCH_CITIES,
  stayTypes,
  toggle,
  type PriceRange,
  type SearchFilters,
} from './filters';

/** Where and when she is looking. Empty dates mean any dates. */
export interface SearchPlace {
  city: string;
  checkIn: string;
  checkOut: string;
}

export interface FiltersPanelProps {
  /** Every stay, already narrowed to the dates in `initialPlace`. */
  listings: Listing[];
  initial: SearchFilters;
  initialPlace: SearchPlace;
  onApply: (filters: SearchFilters, place: SearchPlace) => void;
}

const sameCity = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Where, dates, price and stay type, in the sidebar on wide screens and in the filters
 * sheet on phones. Edits a draft; nothing changes until she presses Apply filters, or
 * Clear all.
 */
export function FiltersPanel({ listings, initial, initialPlace, onApply }: FiltersPanelProps) {
  const t = useTranslations('search.filters');
  const tc = useTranslations('common');
  const id = useId();
  const [draft, setDraft] = useState<SearchFilters>(initial);
  const [place, setPlace] = useState<SearchPlace>(initialPlace);
  const inCity = listings.filter((listing) => sameCity(listing.city, place.city));
  const bounds = priceBounds(inCity);
  const [range, setRange] = useState<PriceRange>(initial.price ?? bounds);
  // A city from the Home search that is not on the list still shows as chosen.
  const cities = SEARCH_CITIES.some((city) => sameCity(city, initialPlace.city))
    ? SEARCH_CITIES
    : [initialPlace.city, ...SEARCH_CITIES];

  // The full range means any price, so stays in other currencies still show.
  const price = range.min <= bounds.min && range.max >= bounds.max ? null : range;
  const next: SearchFilters = { ...draft, price };
  const halfDates = !place.checkIn !== !place.checkOut;
  const badDates = halfDates || (!!place.checkIn && place.checkOut <= place.checkIn);
  // Which stays are free is known for the applied dates only.
  const datesChanged =
    place.checkIn !== initialPlace.checkIn || place.checkOut !== initialPlace.checkOut;
  const count = applyFilters(inCity, next).length;

  return (
    <div className="fpanel">
      <div className="fgroup">
        <label className="flbl" htmlFor={`${id}-city`}>
          {t('where')}
        </label>
        <div className="fld">
          <select
            id={`${id}-city`}
            value={cities.find((city) => sameCity(city, place.city)) ?? place.city}
            onChange={(e) => setPlace({ ...place, city: e.target.value })}
          >
            {cities.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </div>
      </div>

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
        <legend className="flbl">{t('price')}</legend>
        {bounds.max > 0 ? (
          <PriceSlider bounds={bounds} value={range} onChange={setRange} idPrefix={id} />
        ) : (
          <p className="small">{t('priceNone')}</p>
        )}
        {price && <p className="hint">{t('priceHint')}</p>}
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('stayType')}</legend>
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
      </fieldset>

      <div className="col-s" style={{ gap: 6 }}>
        <p className="small center" aria-live="polite">
          {badDates ? '' : datesChanged ? t('matchesAfterDates') : t('matches', { count })}
        </p>
        <button
          type="button"
          className="btn btn-teal btn-full"
          disabled={badDates}
          onClick={() => onApply(next, place)}
        >
          {t('apply')}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-full"
          onClick={() => {
            const cleared = { ...place, checkIn: '', checkOut: '' };
            setDraft(emptyFilters);
            setPlace(cleared);
            setRange(bounds);
            onApply(emptyFilters, cleared);
          }}
        >
          {t('clearAll')}
        </button>
      </div>
    </div>
  );
}

/** Lowest and highest dollar price: two number fields over a two-handle slider. */
function PriceSlider({
  bounds,
  value,
  onChange,
  idPrefix,
}: {
  bounds: PriceRange;
  value: PriceRange;
  onChange: (range: PriceRange) => void;
  idPrefix: string;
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
      <div className="fprice">
        <span className="money">
          <span aria-hidden="true">$</span>
          <input
            id={`${idPrefix}-min`}
            type="number"
            inputMode="numeric"
            min={bounds.min}
            max={bounds.max}
            value={value.min}
            aria-label={t('priceMin')}
            onChange={(e) => setMin(Number(e.target.value))}
          />
        </span>
        <span className="money">
          <span aria-hidden="true">$</span>
          <input
            id={`${idPrefix}-max`}
            type="number"
            inputMode="numeric"
            min={bounds.min}
            max={bounds.max}
            value={value.max}
            aria-label={t('priceMax')}
            onChange={(e) => setMax(Number(e.target.value))}
          />
        </span>
      </div>
      <div className="range2" style={{ '--from': `${from}%`, '--to': `${to}%` } as CSSProperties}>
        <input
          type="range"
          min={bounds.min}
          max={bounds.max}
          value={value.min}
          aria-label={t('priceMin')}
          onChange={(e) => setMin(Number(e.target.value))}
        />
        <input
          type="range"
          min={bounds.min}
          max={bounds.max}
          value={value.max}
          aria-label={t('priceMax')}
          onChange={(e) => setMax(Number(e.target.value))}
        />
      </div>
    </div>
  );
}
