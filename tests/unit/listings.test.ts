import { describe, expect, it } from 'vitest';
import {
  forVisitor,
  addMonths,
  formatDayMonth,
  listingCopy,
  listingTitle,
  nightsBetween,
  priceParts,
  stayCost,
} from '@/lib/listings';
import { listings } from '@/server/db/sample/listings';
import { tEn } from '../support/i18n';

const byId = (id: string) => listings.find((listing) => listing.id === id)!;

describe('forVisitor', () => {
  it("drops the host's face and keeps the room, area and price (D-15)", () => {
    const listing = listings.find((l) => l.host.photo)!;
    const seen = forVisitor(listing);
    expect(seen.host.photo).toBeUndefined();
    expect(seen.host.firstName).toBe(listing.host.firstName);
    expect(seen.photo).toEqual(listing.photo);
    expect(seen.neighbourhood).toBe(listing.neighbourhood);
    expect(seen.price).toEqual(listing.price);
    expect(listing.host.photo).toBeDefined();
  });
});

describe('priceParts', () => {
  it('formats a monthly price', () => {
    const price = { amount: 260, currency: 'USD', period: 'month' } as const;
    expect(priceParts(price, tEn)).toEqual({ amount: '$260', unit: 'a month' });
  });

  it('shows free stays as Free', () => {
    expect(priceParts({ amount: null, currency: 'USD', period: 'night' }, tEn)).toEqual({
      amount: 'Free',
      unit: 'stay',
    });
  });

  it('groups thousands in lira', () => {
    expect(priceParts({ amount: 11000, currency: 'TRY', period: 'month' }, tEn).amount).toBe(
      '₺11,000',
    );
  });
});

describe('stayCost', () => {
  const monthly = { amount: 260, currency: 'USD', period: 'month' } as const;

  it('counts months for a monthly room', () => {
    expect(stayCost(monthly, '2027-01-12', '2027-03-12', tEn)).toEqual({
      label: '2 months × $260',
      total: '$520',
    });
  });

  it('counts nights for a nightly room, and one of anything', () => {
    const nightly = { amount: 45, currency: 'USD', period: 'night' } as const;
    expect(stayCost(nightly, '2027-01-02', '2027-01-03', tEn)).toEqual({
      label: '1 night × $45',
      total: '$45',
    });
  });

  it('is free for a free stay, and empty without valid dates', () => {
    const free = { amount: null, currency: 'USD', period: 'night' } as const;
    expect(stayCost(free, '2027-01-05', '2027-01-08', tEn)).toEqual({
      label: '3 nights',
      total: 'Free',
    });
    expect(stayCost(monthly, '2027-03-12', '2027-01-12', tEn)).toBeNull();
  });
});

describe('dates', () => {
  it('counts nights and adds months', () => {
    expect(nightsBetween('2027-01-12', '2027-01-19')).toBe(7);
    expect(nightsBetween('bad', '2027-01-19')).toBe(0);
    expect(addMonths('2027-01-12', 2)).toBe('2027-03-12');
  });

  it('writes day and month', () => {
    expect(formatDayMonth('2027-01-12')).toBe('12 Jan');
    expect(formatDayMonth('2027-01-12', 'en', 'long')).toBe('12 January');
  });
});

describe('listingCopy', () => {
  it('uses the written copy when there is one', () => {
    const listing = byId('room-near-university');
    expect(listingCopy(listing, 'en', tEn).roomDescription).toMatch(/desk/);
    expect(listingTitle(listing, 'en')).toBe('Room near the university');
  });

  it('builds plain copy from card facts when nothing is written', () => {
    const copy = listingCopy(byId('guesthouse-sultanahmet'), 'en', tEn);
    expect(copy.hostSummary).toBe('Speaks Arabic, English and Turkish');
    expect(copy.guestsHint).toBe('Up to 2 guests in this room');
    expect(copy.mapCaption).toBe('Sultanahmet, Istanbul. Masjid 6 min.');
    expect(copy.rules).toEqual([]);
  });
});
