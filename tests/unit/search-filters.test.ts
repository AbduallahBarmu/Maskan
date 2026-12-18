import { describe, expect, it } from 'vitest';
import {
  emptyFilters,
  filterKey,
  pillOn,
  pills,
  readSearch,
  searchDates,
  toggle,
  togglePill,
  toStaySearch,
  writeSearch,
  type SearchFilters,
} from '@/features/search/filters';
import { matchesSearch, nightlyUsd } from '@/lib/listings';
import type { Listing } from '@/types/listing';
import { listings } from '@/server/db/sample/listings';

const ids = (items: { id: string }[]) => items.map((item) => item.id);

/** The plain-code twin of the database search, any city and any dates. */
const anywhere = { city: '', checkIn: '', checkOut: '' };
const applyFilters = (items: Listing[], filters: SearchFilters) =>
  items.filter((listing) => matchesSearch(listing, toStaySearch(filters, anywhere)));

function withQuick(...quick: SearchFilters['quick'] extends ReadonlySet<infer Q> ? Q[] : never) {
  return { ...emptyFilters, quick: new Set(quick) };
}

describe('the search filters', () => {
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

  it('combines chips with AND, so free and paid finds nothing', () => {
    expect(applyFilters(listings, withQuick('free', 'paid'))).toEqual([]);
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

  it('reads the family-friendly amenity the host ticked', () => {
    expect(ids(applyFilters(listings, withQuick('familyFriendly')))).toEqual(['family-spare-room']);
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

describe('the search address', () => {
  it('writes and reads back every filter', () => {
    const filters: SearchFilters = {
      quick: new Set(['masjid', 'metro']),
      stayTypes: new Set(['private']),
      price: { min: 10, max: 40 },
    };
    const place = { city: 'Istanbul', checkIn: '2027-05-01', checkOut: '2027-05-04' };
    const query = writeSearch(filters, place);
    expect(query.toString()).toBe(
      'city=Istanbul&in=2027-05-01&out=2027-05-04&f=masjid%2Cmetro&type=private&min=10&max=40',
    );
    expect(readSearch(query)).toEqual({ filters, place });
  });

  it('drops unknown pills, stay types and a backwards price', () => {
    const { filters, place } = readSearch(
      new URLSearchParams('f=masjid,wifi,drop table&type=castle,shared&min=50&max=10'),
    );
    expect([...filters.quick]).toEqual(['masjid']);
    expect([...filters.stayTypes]).toEqual(['shared']);
    expect(filters.price).toBeNull();
    expect(place).toEqual({ city: 'Istanbul', checkIn: '', checkOut: '' });
  });

  it('asks the database for the dates only when both are real', () => {
    const search = toStaySearch(emptyFilters, {
      city: 'Cairo',
      checkIn: '2027-05-01',
      checkOut: '',
    });
    expect(search).toEqual({ city: 'Cairo', quick: [], stayTypes: [], price: null });
  });
});
