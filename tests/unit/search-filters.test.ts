import { describe, expect, it } from 'vitest';
import {
  applyFilters,
  emptyFilters,
  filterKey,
  pillOn,
  pills,
  priceBounds,
  searchDates,
  toggle,
  togglePill,
  type SearchFilters,
} from '@/features/search/filters';
import { nightlyUsd } from '@/lib/listings';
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

  it('finds a metro, tram or Marmaray stop within 10 minutes on foot', () => {
    expect(ids(applyFilters(listings, withQuick('metro')))).toEqual([
      'room-near-university',
      'guesthouse-sultanahmet',
      'bright-room-by-the-sea',
    ]);
  });

  it('leaves out a stay whose host gave no distance to a stop', () => {
    const unknown = { ...listings[0], transportMinutes: undefined };
    expect(applyFilters([unknown], withQuick('metro'))).toEqual([]);
  });
});

describe('the design filters', () => {
  it("finds hijabi hosts, from the host's own profile choice", () => {
    expect(ids(applyFilters(listings, withQuick('hijabi')))).toEqual([
      'room-near-university',
      'guesthouse-sultanahmet',
    ]);
  });

  it('reads amenities the host ticked', () => {
    expect(ids(applyFilters(listings, withQuick('familyFriendly')))).toEqual(['family-spare-room']);
    expect(ids(applyFilters(listings, withQuick('femaleOnlyFloor')))).toEqual([
      'guesthouse-sultanahmet',
    ]);
    expect(applyFilters(listings, withQuick('wifi'))).toHaveLength(4);
    expect(ids(applyFilters(listings, withQuick('separateBed')))).toEqual([
      'family-spare-room',
      'guesthouse-sultanahmet',
    ]);
  });

  it('maps host checks onto what Maskan has', () => {
    expect(applyFilters(listings, withQuick('idVerified'))).toHaveLength(4);
    expect(ids(applyFilters(listings, withQuick('hostedFive')))).toEqual([
      'guesthouse-sultanahmet',
    ]);
  });

  it('long-term means 30 nights or more', () => {
    expect(ids(applyFilters(listings, withQuick('longTerm')))).not.toContain(
      'guesthouse-sultanahmet',
    );
  });

  it('matches any ticked stay type', () => {
    const shared = { ...emptyFilters, stayTypes: new Set(['shared', 'suite'] as const) };
    expect(applyFilters(listings, shared)).toEqual([]);
    const privateOrShared = { ...emptyFilters, stayTypes: new Set(['private', 'shared'] as const) };
    expect(applyFilters(listings, privateOrShared)).toHaveLength(4);
  });
});

describe('price per night in dollars', () => {
  it('turns weeks and months into nights, free into 0, and other currencies into none', () => {
    expect(nightlyUsd({ amount: 260, currency: 'USD', period: 'month' })).toBeCloseTo(8.67, 2);
    expect(nightlyUsd({ amount: 70, currency: 'USD', period: 'week' })).toBe(10);
    expect(nightlyUsd({ amount: null, currency: 'TRY', period: 'night' })).toBe(0);
    expect(nightlyUsd({ amount: 900, currency: 'TRY', period: 'night' })).toBeNull();
  });

  it('runs the slider from 0 to the dearest dollar stay, in tens', () => {
    expect(priceBounds(listings)).toEqual({ min: 0, max: 50 });
  });

  it('keeps only dollar and free stays inside the range', () => {
    const cheap = { ...emptyFilters, price: { min: 0, max: 20 } };
    expect(ids(applyFilters(listings, cheap))).toEqual([
      'room-near-university',
      'family-spare-room',
    ]);
  });
});

describe('pills', () => {
  it('are the ten quick filters, Near the metro after Near mosque', () => {
    expect(pills.map((p) => p.id)).toEqual([
      'womenOnly',
      'hijabi',
      'free',
      'masjid',
      'metro',
      'familyFriendly',
      'longTerm',
      'paid',
      'arabic',
      'noPets',
    ]);
  });

  it('switch their filter on and off', () => {
    const hijabi = pills.find((p) => p.id === 'hijabi')!;
    const on = togglePill(emptyFilters, hijabi);
    expect([...on.quick]).toEqual(['hijabi']);
    expect(pillOn(on, hijabi)).toBe(true);
    expect(pillOn(togglePill(on, hijabi), hijabi)).toBe(false);
  });

  it('give each set of filters its own key', () => {
    expect(filterKey(emptyFilters)).not.toBe(filterKey(withQuick('free')));
    expect(filterKey({ ...emptyFilters, price: { min: 0, max: 20 } })).not.toBe(
      filterKey(emptyFilters),
    );
  });
});

describe('dates from the address', () => {
  it('takes two real days, check out after check in', () => {
    expect(searchDates('2027-01-12', '2027-01-20')).toEqual({
      checkIn: '2027-01-12',
      checkOut: '2027-01-20',
    });
  });

  it('means any dates when one is missing, wrong or out of order', () => {
    expect(searchDates(null, '2027-01-20')).toBeNull();
    expect(searchDates('2027-01-12', undefined)).toBeNull();
    expect(searchDates('12/01/2027', '2027-01-20')).toBeNull();
    expect(searchDates('2027-01-20', '2027-01-20')).toBeNull();
    expect(searchDates('2027-01-20', '2027-01-12')).toBeNull();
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
