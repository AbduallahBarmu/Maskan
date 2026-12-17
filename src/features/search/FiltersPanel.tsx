'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import type { QuickFilter } from '@/lib/listings';
import type { Listing } from '@/types/listing';
import { applyFilters, emptyFilters, toggle, type SearchFilters } from './filters';

export interface FiltersPanelProps {
  listings: Listing[];
  initial: SearchFilters;
  onApply: (filters: SearchFilters) => void;
}

const faithAndFood = ['prayer', 'halal', 'masjid'] as const satisfies readonly QuickFilter[];

/**
 * Every filter, in the sidebar on wide screens and in the filters sheet on phones.
 * Edits a draft; nothing changes until she presses Show, or Clear all.
 */
export function FiltersPanel({ listings, initial, onApply }: FiltersPanelProps) {
  const t = useTranslations('search.filters');
  const tc = useTranslations('common');
  const id = useId();
  const [draft, setDraft] = useState<SearchFilters>(initial);
  const areas = [...new Set(listings.map((listing) => listing.neighbourhood))];
  const languages = [...new Set(listings.flatMap((listing) => listing.hostLanguages))].sort();
  const count = applyFilters(listings, draft).length;

  const toggleQuick = (quick: QuickFilter) =>
    setDraft({ ...draft, quick: toggle(draft.quick, quick) });

  return (
    <div className="fpanel">
      <fieldset className="fgroup">
        <legend className="lbl">{t('whoIsHome')}</legend>
        <label className="chk">
          <input
            type="checkbox"
            checked={draft.quick.has('womenOnly')}
            onChange={() => toggleQuick('womenOnly')}
          />
          <span>{t('womenOnly')}</span>
        </label>
        <label className="chk">
          <input
            type="checkbox"
            checked={draft.trustedOnly}
            onChange={() => setDraft({ ...draft, trustedOnly: !draft.trustedOnly })}
          />
          <span>{t('trustedOnly')}</span>
        </label>
      </fieldset>

      <div className="fgroup">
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
      </div>

      <fieldset className="fgroup">
        <legend className="lbl">{t('faithFood')}</legend>
        {faithAndFood.map((quick) => (
          <label key={quick} className="chk">
            <input
              type="checkbox"
              checked={draft.quick.has(quick)}
              onChange={() => toggleQuick(quick)}
            />
            <span>{t(quick)}</span>
          </label>
        ))}
      </fieldset>

      <div className="col-s" style={{ gap: 8 }}>
        <button type="button" className="btn btn-teal btn-full" onClick={() => onApply(draft)}>
          {t('show', { count })}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-full"
          onClick={() => {
            setDraft(emptyFilters);
            onApply(emptyFilters);
          }}
        >
          {t('clearAll')}
        </button>
      </div>
    </div>
  );
}
