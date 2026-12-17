'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type CSSProperties } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import type { QuickFilter } from '@/lib/listings';
import type { Listing } from '@/types/listing';
import {
  amenityFilters,
  applyFilters,
  emptyFilters,
  hostFilters,
  moreFilters,
  priceBounds,
  stayTypes,
  toggle,
  type PriceRange,
  type SearchFilters,
} from './filters';

export interface FiltersPanelProps {
  listings: Listing[];
  initial: SearchFilters;
  onApply: (filters: SearchFilters) => void;
}

/**
 * Every filter, in the sidebar on wide screens and in the filters sheet on phones.
 * Edits a draft; nothing changes until she presses Apply filters, or Clear all.
 */
export function FiltersPanel({ listings, initial, onApply }: FiltersPanelProps) {
  const t = useTranslations('search.filters');
  const tc = useTranslations('common');
  const id = useId();
  const bounds = priceBounds(listings);
  const [draft, setDraft] = useState<SearchFilters>(initial);
  const [range, setRange] = useState<PriceRange>(initial.price ?? bounds);
  const areas = [...new Set(listings.map((listing) => listing.neighbourhood))];
  const languages = [...new Set(listings.flatMap((listing) => listing.hostLanguages))].sort();

  // The full range means any price, so stays in other currencies still show.
  const price = range.min <= bounds.min && range.max >= bounds.max ? null : range;
  const next: SearchFilters = { ...draft, price };
  const count = applyFilters(listings, next).length;

  const toggleQuick = (quick: QuickFilter) =>
    setDraft({ ...draft, quick: toggle(draft.quick, quick) });

  const check = (quick: QuickFilter, label: string, icon?: IconName) => (
    <label key={quick} className="chk">
      <input type="checkbox" checked={draft.quick.has(quick)} onChange={() => toggleQuick(quick)} />
      {icon && <Icon name={icon} size={18} />}
      <span>{label}</span>
    </label>
  );

  return (
    <div className="fpanel">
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

      <fieldset className="fgroup">
        <legend className="flbl">{t('amenities')}</legend>
        {amenityFilters.map((a) => check(a.id, t(`amenityLabels.${a.id}`), a.icon))}
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('host')}</legend>
        {hostFilters.map((h) => check(h, t(`hostLabels.${h}`)))}
      </fieldset>

      <fieldset className="fgroup">
        <legend className="flbl">{t('more')}</legend>
        {moreFilters.map((m) => check(m, t(`moreLabels.${m}`)))}
        <div className="fld">
          <label htmlFor={`${id}-area`}>{t('area')}</label>
          <select
            id={`${id}-area`}
            value={draft.area}
            onChange={(e) => setDraft({ ...draft, area: e.target.value })}
          >
            <option value="">{t('anyArea')}</option>
            {areas.map((area) => (
              <option key={area}>{area}</option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor={`${id}-lang`}>{t('hostSpeaks')}</label>
          <select
            id={`${id}-lang`}
            value={draft.language}
            onChange={(e) => setDraft({ ...draft, language: e.target.value })}
          >
            <option value="">{t('anyLanguage')}</option>
            {languages.map((language) => (
              <option key={language} value={language}>
                {tc(`languages.${language}`)}
              </option>
            ))}
          </select>
        </div>
      </fieldset>

      <div className="col-s" style={{ gap: 6 }}>
        <p className="small center" aria-live="polite">
          {t('matches', { count })}
        </p>
        <button type="button" className="btn btn-teal btn-full" onClick={() => onApply(next)}>
          {t('apply')}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-full"
          onClick={() => {
            setDraft(emptyFilters);
            setRange(bounds);
            onApply(emptyFilters);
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
