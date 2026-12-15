'use client';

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

const faithAndFood: Array<{ id: QuickFilter; label: string }> = [
  { id: 'prayer', label: 'Prayer space in the home' },
  { id: 'halal', label: 'Halal kitchen' },
  { id: 'masjid', label: 'Masjid within 10 minutes on foot' },
];

/** Every filter in one card. Edits a draft; nothing changes until she applies it. */
export function FiltersPanel({ listings, initial, onApply, onClose }: FiltersPanelProps) {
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
            All filters
          </h2>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="col">
          <span className="lbl">Who is in the home</span>
          <label className="chk">
            <input
              type="checkbox"
              checked={draft.quick.has('womenOnly')}
              onChange={() => toggleQuick('womenOnly')}
            />
            <span>Fully women-only homes only</span>
          </label>
          <label className="chk">
            <input
              type="checkbox"
              checked={draft.trustedOnly}
              onChange={() => setDraft({ ...draft, trustedOnly: !draft.trustedOnly })}
            />
            <span>Trusted hosts only</span>
          </label>
        </div>

        <div className="g2" style={{ gap: 16 }}>
          <div className="fld">
            <label htmlFor="nb">Area</label>
            <select
              id="nb"
              value={draft.area}
              onChange={(e) => setDraft({ ...draft, area: e.target.value })}
            >
              <option value="">Any area</option>
              {areas.map((area) => (
                <option key={area}>{area}</option>
              ))}
            </select>
          </div>
          <div className="fld">
            <label htmlFor="lg">Host speaks</label>
            <select
              id="lg"
              value={draft.language}
              onChange={(e) => setDraft({ ...draft, language: e.target.value })}
            >
              <option value="">Any language</option>
              {languages.map((language) => (
                <option key={language}>{language}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="col">
          <span className="lbl">Faith and food</span>
          {faithAndFood.map((item) => (
            <label key={item.id} className="chk">
              <input
                type="checkbox"
                checked={draft.quick.has(item.id)}
                onChange={() => toggleQuick(item.id)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        <button type="button" className="btn btn-teal btn-full" onClick={() => onApply(draft)}>
          Show {count} {count === 1 ? 'stay' : 'stays'}
        </button>
      </div>
    </div>
  );
}
