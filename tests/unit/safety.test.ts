import { describe, expect, it } from 'vitest';
import { isShareOpen, shareClosesOn, validateContact } from '@/lib/safety-rules';
import {
  addContact,
  getContacts,
  getSharedTrip,
  getShareState,
  removeContact,
  startShare,
  stopShare,
} from '@/server/services/safety';
import { stays } from '@/server/db/sample/stays';

const now = new Date();

describe('validateContact', () => {
  const one = [{ id: 'c1', name: 'Amina', contact: '+90 555 111 2233' }];
  it('needs a name and a phone number or email, once', () => {
    expect(validateContact('', 'nope', [])).toEqual({ name: 'required', contact: 'format' });
    expect(validateContact('Sister', '+905551112233', one).contact).toBe('duplicate');
    expect(validateContact('Mum', 'mum@maskan.com', one)).toEqual({});
  });

  it('allows 3 at most', () => {
    const three = [...one, { ...one[0], id: 'c2' }, { ...one[0], id: 'c3' }];
    expect(validateContact('Mum', 'mum@maskan.com', three).contact).toBe('full');
  });
});

describe('share link dates', () => {
  it('closes the day after the trip, or when stopped', () => {
    expect(shareClosesOn('2027-03-01')).toBe('2027-03-02');
    expect(isShareOpen('2027-03-01', false, new Date('2027-03-02T20:00:00Z'))).toBe(true);
    expect(isShareOpen('2027-03-01', false, new Date('2027-03-03T00:00:00Z'))).toBe(false);
    expect(isShareOpen('2027-03-01', true, new Date('2027-02-01T00:00:00Z'))).toBe(false);
  });
});

describe('trusted contacts', () => {
  it('adds and removes her contacts', async () => {
    const before = (await getContacts('member-sena')).length;
    expect((await addContact('member-sena', 'Mum', 'mum@maskan.com')).ok).toBe(true);
    const list = await getContacts('member-sena');
    expect(list).toHaveLength(before + 1);
    expect((await removeContact('member-sena', list.at(-1)!.id)).ok).toBe(true);
    expect(await getContacts('member-sena')).toHaveLength(before);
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

  it('needs a trusted contact, and her own trip', async () => {
    expect(await startShare('member-maryam', 'stay', upcoming.id, now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
    const noContacts = await startShare('member-fatima', 'plan', 'izmir-weekend', now);
    expect(noContacts.ok).toBe(false);
  });

  it('does not exist for an unknown link', async () => {
    expect(await getSharedTrip('tsh-nope', now)).toBeNull();
  });
});
