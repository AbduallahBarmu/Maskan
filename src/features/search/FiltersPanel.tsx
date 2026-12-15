'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { QuickFilter } from '@/lib/listings';
import type { Listing } from '@/types/listing';
import { applyFilters, toggle, type SearchFilters } from './filters';

export interface FiltersPanelProps {
  listings: Listing[];
  initial: SearchFilters;
  onApply: (filters: SearchFilters) => void;
  onClose: () => void;
}

const faithAndFood = ['prayer', 'halal', 'masjid'] as const satisfies readonly QuickFilter[];

/** Every filter in one card. Edits a draft; nothing changes until she applies it. */
export function FiltersPanel({ listings, initial, onApply, onClose }: FiltersPanelProps) {
  const t = useTranslations('search.filters');
  const ts = useTranslations('search');
  const tc = useTranslations('common');
  const [draft, setDraft] = useState<SearchFilters>(initial);
  const areas = [...new Set(listings.map((listing) => listing.neighbourhood))];
  const languages = [...new Set(listings.flatMap((listing) => listing.hostLanguages))].sort();
  const count = applyFilters(listings, draft).length;

  const toggleQuick = (id: QuickFilter) => setDraft({ ...draft, quick: toggle(draft.quick, id) });

  return (
    <div className="col-l">
      <div className="card narrow lift" role="dialog" aria-labelledby="filters-title">
        <div className="between">
          <h2 className="h3" id="filters-title">
            {ts('allFilters')}
          </h2>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {tc('close')}
          </button>
        </div>

        <div className="col">
          <span className="lbl">{t('whoIsHome')}</span>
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
        </div>

        <div className="g2" style={{ gap: 16 }}>
          <div className="fld">
            <label htmlFor="nb">{t('area')}</label>
            <select
              id="nb"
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
            <label htmlFor="lg">{t('hostSpeaks')}</label>
            <select
              id="lg"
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

        <div className="col">
          <span className="lbl">{t('faithFood')}</span>
          {faithAndFood.map((id) => (
            <label key={id} className="chk">
              <input
                type="checkbox"
                checked={draft.quick.has(id)}
                onChange={() => toggleQuick(id)}
              />
              <span>{t(id)}</span>
            </label>
          ))}
        </div>

        <button type="button" className="btn btn-teal btn-full" onClick={() => onApply(draft)}>
          {t('show', { count })}
        </button>
      </div>
    </div>
  );
}
