import { describe, expect, it } from 'vitest';
import {
  canManage,
  hasPlaceDetail,
  isExpired,
  joinState,
  matchesPlan,
  validatePlan,
} from '@/lib/plan-rules';
import { addDays, isoDay } from '@/lib/stay-rules';
import type { PlanInput, PlanMember, TravelPlan } from '@/types/plan';

const now = new Date('2026-12-16T10:00:00Z');
const today = isoDay(now);

const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  route: ['Istanbul', 'Cappadocia'],
  startDate: addDays(today, 2),
  endDate: addDays(today, 5),
  purpose: 'tourism',
  transport: 'bus',
  companions: true,
  meetups: true,
  description: 'Balloons at dawn.',
  visibility: 'all',
  places: 3,
  ...over,
});

const member = (memberId: string, over: Partial<PlanMember> = {}): PlanMember => ({
  memberId,
  status: 'accepted',
  role: 'member',
  message: '',
  requestedAt: now.toISOString(),
  ...over,
});

const plan = (over: Partial<TravelPlan> = {}): TravelPlan => ({
  state: 'live',
  id: 'p',
  posterId: 'poster',
  route: ['Istanbul', 'Cappadocia', 'Bursa'],
  startDate: addDays(today, 1),
  endDate: addDays(today, 5),
  purpose: 'tourism',
  transport: 'bus',
  companions: true,
  meetups: false,
  description: '',
  visibility: 'all',
  places: 2,
  members: [],
  createdAt: now.toISOString(),
  ...over,
});

describe('validatePlan', () => {
  it('accepts a plan with cities and dates', () => {
    expect(validatePlan(input(), today)).toEqual({});
  });

  it('asks for every required field', () => {
    const errors = validatePlan(
      input({
        route: ['', ''],
        startDate: '',
        endDate: '',
        purpose: undefined,
        transport: undefined,
      }),
      today,
    );
    expect(errors).toMatchObject({
      from: 'required',
      to: 'required',
      startDate: 'required',
      endDate: 'required',
      purpose: 'required',
      transport: 'required',
    });
  });

  it('refuses past dates and an end before the start', () => {
    expect(validatePlan(input({ startDate: addDays(today, -1) }), today).startDate).toBe('past');
    expect(validatePlan(input({ endDate: addDays(today, 1) }), today).endDate).toBe('beforeStart');
  });

  it('refuses hotels, streets and phone numbers', () => {
    expect(hasPlaceDetail('Hotel Sultanahmet')).toBe(true);
    expect(hasPlaceDetail('Divanyolu Caddesi no: 12')).toBe(true);
    expect(hasPlaceDetail('call +90 532 000 00 00')).toBe(true);
    expect(hasPlaceDetail('Istanbul then Bursa by bus')).toBe(false);
    expect(validatePlan(input({ description: 'We stay at Otel Pera' }), today).description).toBe(
      'placeDetail',
    );
    expect(validatePlan(input({ route: ['Istanbul', 'Akbıyık Sokak'] }), today).to).toBe(
      'placeDetail',
    );
  });

  it('keeps places between 1 and 10', () => {
    expect(validatePlan(input({ places: 0 }), today).places).toBe('range');
    expect(validatePlan(input({ places: 11 }), today).places).toBe('range');
  });
});

describe('joinState', () => {
  it('follows her place in the plan', () => {
    expect(joinState(plan(), 'poster', now)).toBe('own');
    expect(joinState(plan(), 'her', now)).toBe('open');
    expect(joinState(plan({ members: [member('her', { status: 'requested' })] }), 'her', now)).toBe(
      'requested',
    );
    expect(joinState(plan({ members: [member('her')] }), 'her', now)).toBe('accepted');
    expect(joinState(plan({ members: [member('her', { status: 'declined' })] }), 'her', now)).toBe(
      'declined',
    );
  });

  it('closes a request after 7 days', () => {
    const old = member('her', {
      status: 'requested',
      requestedAt: new Date(now.getTime() - 7 * 86_400_000).toISOString(),
    });
    expect(isExpired(old, now)).toBe(true);
    expect(joinState(plan({ members: [old] }), 'her', now)).toBe('expired');
  });

  it('shows full, cancelled and archived plans', () => {
    expect(joinState(plan({ members: [member('a'), member('b')] }), 'her', now)).toBe('full');
    expect(joinState(plan({ cancelled: true }), 'her', now)).toBe('cancelled');
    expect(joinState(plan({ endDate: addDays(today, -1) }), 'her', now)).toBe('archived');
  });
});

describe('canManage', () => {
  it('lets the poster and accepted co-hosts approve members', () => {
    const p = plan({ members: [member('co', { role: 'cohost' }), member('m')] });
    expect(canManage(p, 'poster')).toBe(true);
    expect(canManage(p, 'co')).toBe(true);
    expect(canManage(p, 'm')).toBe(false);
  });
});

describe('matchesPlan', () => {
  it('matches From on cities she leaves from and To on cities she goes to', () => {
    expect(matchesPlan(plan(), { from: 'istanbul', to: 'bursa' }, today)).toBe(true);
    expect(matchesPlan(plan(), { from: 'bursa' }, today)).toBe(false);
    expect(matchesPlan(plan(), { to: 'istanbul' }, today)).toBe(false);
  });

  it('filters by purpose and date', () => {
    expect(matchesPlan(plan(), { purpose: 'umrah' }, today)).toBe(false);
    expect(matchesPlan(plan(), { after: addDays(today, 10) }, today)).toBe(false);
  });

  it('hides cancelled, archived and link-only plans', () => {
    expect(matchesPlan(plan({ cancelled: true }), {}, today)).toBe(false);
    expect(matchesPlan(plan({ endDate: addDays(today, -1) }), {}, today)).toBe(false);
    expect(matchesPlan(plan({ visibility: 'link' }), {}, today)).toBe(false);
  });
});
