import { describe, expect, it } from 'vitest';
import { isShareOpen, shareClosesOn } from '@/lib/safety-rules';
import { getSharedTrip, getShareState, startShare, stopShare } from '@/server/services/safety';
import { plans } from '@/server/db/sample/plans';
import { stays } from '@/server/db/sample/stays';

const now = new Date();

describe('share link dates', () => {
  it('closes the day after the trip, or when stopped', () => {
    expect(shareClosesOn('2027-03-01')).toBe('2027-03-02');
    expect(isShareOpen('2027-03-01', false, new Date('2027-03-02T20:00:00Z'))).toBe(true);
    expect(isShareOpen('2027-03-01', false, new Date('2027-03-03T00:00:00Z'))).toBe(false);
    expect(isShareOpen('2027-03-01', true, new Date('2027-02-01T00:00:00Z'))).toBe(false);
  });
});

describe('Trip Share', () => {
  const upcoming = stays.find((s) => s.id === 'stay-1071')!;

  it('shows city, dates and the host first name, never the address', async () => {
    const trip = await getSharedTrip('tsh-7f3a9c', now);
    expect(trip?.open).toBe(true);
    expect(trip?.with).toEqual(['Hatice']);
    expect(JSON.stringify(trip)).not.toMatch(/address|street|sokak/i);
  });

  it('stops and starts again with a new link', async () => {
    expect((await stopShare('member-layla', 'stay', upcoming.id, now)).ok).toBe(true);
    expect((await getSharedTrip('tsh-7f3a9c', now))?.open).toBe(false);
    expect(upcoming.shareWithContacts).toBe(false);
    const again = await startShare('member-layla', 'stay', upcoming.id, now);
    expect(again.ok && again.token).not.toBe('tsh-7f3a9c');
    expect((await getShareState('member-layla', 'stay', upcoming.id, now)).share).not.toBeNull();
  });

  it('needs only a trip of her own that is not over', async () => {
    expect(await startShare('member-maryam', 'stay', upcoming.id, now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
    const over = await startShare('member-fatima', 'plan', 'izmir-weekend', now);
    expect(over).toEqual({ ok: false, reason: 'notFound' });
    const today = now.toISOString().slice(0, 10);
    const plan = plans.find(
      (p) =>
        p.state === 'live' && !p.cancelled && p.endDate > today && p.posterId !== 'member-layla',
    )!;
    expect((await startShare(plan.posterId, 'plan', plan.id, now)).ok).toBe(true);
  });

  it('does not exist for an unknown link', async () => {
    expect(await getSharedTrip('tsh-nope', now)).toBeNull();
  });
});
