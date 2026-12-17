import { describe, expect, it } from 'vitest';
import { applyFilters, emptyFilters, toggle, type SearchFilters } from '@/features/search/filters';
import { listings } from '@/server/db/sample/listings';

const ids = (items: { id: string }[]) => items.map((item) => item.id);

function withQuick(...quick: SearchFilters['quick'] extends ReadonlySet<infer Q> ? Q[] : never) {
  return { ...emptyFilters, quick: new Set(quick) };
}

describe('applyFilters', () => {
  it('shows every stay with no filters on', () => {
    expect(applyFilters(listings, emptyFilters)).toHaveLength(listings.length);
  });

  it('keeps only fully women-only homes', () => {
    expect(ids(applyFilters(listings, withQuick('womenOnly')))).not.toContain(
      'bright-room-by-the-sea',
    );
  });

  it('splits free and paid stays', () => {
    expect(ids(applyFilters(listings, withQuick('free')))).toEqual(['family-spare-room']);
    expect(applyFilters(listings, withQuick('paid'))).toHaveLength(listings.length - 1);
  });

  it('finds a masjid within 10 minutes and Arabic speakers', () => {
    expect(ids(applyFilters(listings, withQuick('arabic')))).toEqual([
      'room-near-university',
      'guesthouse-sultanahmet',
    ]);
    expect(applyFilters(listings, withQuick('masjid'))).toHaveLength(listings.length);
  });

  it('combines chips with AND, so free and instant book finds nothing', () => {
    expect(applyFilters(listings, withQuick('free', 'instant'))).toEqual([]);
  });

  it('filters by trusted host, area and language', () => {
    expect(ids(applyFilters(listings, { ...emptyFilters, trustedOnly: true }))).toEqual([
      'guesthouse-sultanahmet',
    ]);
    expect(ids(applyFilters(listings, { ...emptyFilters, area: 'Kadıköy' }))).toEqual([
      'bright-room-by-the-sea',
    ]);
    expect(ids(applyFilters(listings, { ...emptyFilters, language: 'Turkish' }))).toHaveLength(4);
  });
});

describe('toggle', () => {
  it('adds and removes without changing the original set', () => {
    const start = new Set(['free']);
    const added = toggle(start, 'paid');
    expect([...added]).toEqual(['free', 'paid']);
    expect([...toggle(added, 'free')]).toEqual(['paid']);
    expect([...start]).toEqual(['free']);
  });
});
