import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkAnnouncement,
  isFor,
  stateOf,
  type AnnouncementInput,
} from '@/lib/announcement-rules';
import { members } from '@/server/db/sample/members';
import {
  announce,
  audienceSizes,
  getAnnouncement,
  getAnnouncements,
  withdrawAnnouncement,
} from '@/server/services/admin/announcements';
import { getAuditLog } from '@/server/services/admin/core';
import { getBell, getNews, getNewsBanner, markNewsRead } from '@/server/services/news';
import { notify } from '@/server/services/notices';
import { deleteAccount, exportData } from '@/server/services/privacy';
import { memoryAnnouncementStore, setAnnouncementStore } from '@/server/store/announcements';
import type { StaffMember } from '@/types/admin';

// 15:00 in Istanbul.
const now = new Date('2026-12-22T12:00:00.000Z');
const HOUR = 3_600_000;
const later = (hours: number) => new Date(now.getTime() + hours * HOUR);

const admin: StaffMember = {
  id: 'staff-mariam',
  name: 'Mariam A.',
  role: 'supervisor',
  dutyUntil: '09:00',
};
const moderator: StaffMember = {
  id: 'staff-moderator',
  name: 'Elif S.',
  role: 'moderator',
  dutyUntil: '22:00',
};

const input = (patch: Partial<AnnouncementInput> = {}): AnnouncementInput => ({
  title: 'New map',
  body: 'You can now see mosques on the map.',
  audience: 'everyone',
  important: false,
  day: '',
  time: '',
  lastDay: '',
  ...patch,
});
const guest = { id: 'reader-guest', roles: ['traveler' as const], memberSince: '2026-01-01' };
const host = { id: 'reader-host', roles: ['host' as const], memberSince: '2026-01-01' };

async function add(patch: Partial<AnnouncementInput> = {}, at = now) {
  const result = await announce(admin, input(patch), at);
  if (!result.ok) throw new Error(result.reason);
  return result.id;
}

beforeEach(() => setAnnouncementStore(memoryAnnouncementStore()));

describe('when an announcement shows', () => {
  it('starts now, or at the Istanbul time chosen, and ends after its last day', () => {
    expect(checkAnnouncement(input(), now)).toEqual({ ok: true, startsAt: now.toISOString() });
    expect(
      checkAnnouncement(input({ day: '2026-12-24', time: '09:00', lastDay: '2026-12-24' }), now),
    ).toEqual({
      ok: true,
      startsAt: '2026-12-24T06:00:00.000Z',
      endsAt: '2026-12-24T21:00:00.000Z',
    });
  });

  it('accepts the minute it is and today as the last day', () => {
    const half = new Date(now.getTime() + 30_000);
    expect(checkAnnouncement(input({ day: '2026-12-22', time: '15:00' }), half).ok).toBe(true);
    expect(checkAnnouncement(input({ lastDay: '2026-12-22' }), now).ok).toBe(true);
  });

  it.each([
    ['title', { title: '  ' }],
    ['title', { title: 'x'.repeat(81) }],
    ['body', { body: '' }],
    ['body', { body: 'x'.repeat(1001) }],
    ['start', { day: '2026-12-24' }],
    ['start', { day: '2026-12-24', time: '25:00' }],
    ['past', { day: '2026-12-22', time: '14:59' }],
    ['end', { lastDay: '2026-12-21' }],
    ['end', { lastDay: 'soon' }],
    ['end', { day: '2026-12-24', time: '09:00', lastDay: '2026-12-23' }],
  ] as const)('refuses a wrong %s', (reason, patch) => {
    expect(checkAnnouncement(input(patch), now)).toEqual({ ok: false, reason });
  });

  it('is scheduled, live, ended or withdrawn', () => {
    const a = { startsAt: later(1).toISOString(), endsAt: later(2).toISOString() };
    expect(stateOf(a, now)).toBe('scheduled');
    expect(stateOf(a, later(1))).toBe('live');
    expect(stateOf(a, later(2))).toBe('ended');
    expect(stateOf({ ...a, withdrawnAt: now.toISOString() }, later(1))).toBe('withdrawn');
  });
});

describe('who reads it', () => {
  it('goes to everyone or to one role; without a role yet she counts as a guest', () => {
    expect(isFor('everyone', [])).toBe(true);
    expect(isFor('host', ['host', 'traveler'])).toBe(true);
    expect(isFor('organizer', ['host'])).toBe(false);
    expect(isFor('traveler', [])).toBe(true);
    expect(isFor('traveler', ['host'])).toBe(false);
  });

  it('shows her only what is live and for her, without who wrote it', async () => {
    await add({ title: 'All' });
    await add({ title: 'Hosts', audience: 'host' });
    await add({ title: 'Later', day: '2026-12-24', time: '09:00' });
    expect((await getNews(guest, now)).map((n) => n.title)).toEqual(['All']);
    expect((await getNews(host, now)).map((n) => n.title).sort()).toEqual(['All', 'Hosts']);
    expect((await getNews(guest, new Date('2026-12-24T06:00:00Z'))).map((n) => n.title)).toEqual([
      'Later',
      'All',
    ]);
    expect(JSON.stringify(await getNews(host, now))).not.toContain('staff');
    expect(await getNews({ ...guest, roles: ['moderator'] }, now)).toEqual([]);
  });

  it('is never new to her when it is older than her account', async () => {
    await add({ important: true });
    const joined = { ...guest, memberSince: '2026-12-23' };
    expect((await getNews(joined, now))[0].unread).toBe(false);
    expect(await getNewsBanner(joined, now)).toBeNull();
  });

  it('Home shows important news one at a time until she closes it', async () => {
    const first = await add({ title: 'First', important: true }, later(-2));
    const second = await add({ title: 'Second', important: true }, later(-1));
    await add({ title: 'Small' });
    expect((await getNewsBanner(guest, now))?.id).toBe(second);
    await markNewsRead(guest, [second], now);
    expect((await getNewsBanner(guest, now))?.id).toBe(first);
    await markNewsRead(guest, [first], now);
    expect(await getNewsBanner(guest, now)).toBeNull();
    expect((await getNewsBanner(host, now))?.id).toBe(second);
  });

  it('the bell counts her own messages and the news', async () => {
    const layla = members.find((m) => m.id === 'member-layla')!;
    const id = await add();
    await notify(layla.id, { kind: 'message', by: admin.id, text: 'Salam' }, now);
    expect(await getBell(layla, now)).toEqual({ forYou: 1, news: 1, total: 2 });
    await markNewsRead(layla, [id], now);
    expect(await getBell(layla, now)).toEqual({ forYou: 1, news: 0, total: 1 });
  });

  it('she cannot mark as read what is not out for her', async () => {
    const id = await add({ audience: 'host' });
    await markNewsRead(guest, [id, 'nothing'], now);
    expect((await getAnnouncement(admin, id, now))?.read).toBe(0);
    await markNewsRead({ ...guest, roles: ['host'] }, [id], now);
    expect((await getNews({ ...guest, roles: ['host'] }, now))[0].unread).toBe(false);
  });
});

describe('writing and withdrawing', () => {
  it('is for admins only', async () => {
    const id = await add();
    expect(await announce(moderator, input(), now)).toEqual({ ok: false, reason: 'notAllowed' });
    expect(await withdrawAnnouncement(moderator, id, now)).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(await getAnnouncements(moderator, now)).toBeNull();
    expect(await getAnnouncement(moderator, id, now)).toBeNull();
  });

  it('withdrawing takes it from every member at once, keeps it for staff, and is logged', async () => {
    const id = await add({ title: 'Mistake', audience: 'host', important: true });
    expect(await withdrawAnnouncement(admin, id, now)).toEqual({ ok: true });
    expect(await getNews(host, now)).toEqual([]);
    expect(await getAnnouncement(admin, id, now)).toMatchObject({
      state: 'withdrawn',
      announcement: { withdrawnBy: admin.id },
    });
    expect(await withdrawAnnouncement(admin, id, now)).toEqual({ ok: false, reason: 'closed' });
    expect(await withdrawAnnouncement(admin, 'nothing', now)).toEqual({
      ok: false,
      reason: 'notFound',
    });
    const log = (await getAuditLog({})).filter((e) => e.about === 'Mistake');
    expect(log.map((e) => e.action).sort()).toEqual(['announced', 'withdrewNews']);
    expect(log.every((e) => e.link?.kind === 'announcement' && e.link.id === id)).toBe(true);
    expect(log.find((e) => e.action === 'announced')?.reason).toBe(
      'For hosts, from 2026-12-22 15:00, on Home',
    );
  });

  it('counts who it is for and who read it', async () => {
    const sizes = await audienceSizes();
    expect(sizes.everyone).toBeGreaterThanOrEqual(sizes.host);
    const reader = members.find(
      (m) => m.roles.includes('host') && !m.deletedAt && m.standing !== 'banned',
    )!;
    const id = await add({ audience: 'host' });
    await markNewsRead(reader, [id], now);
    expect(await getAnnouncement(admin, id, now)).toMatchObject({ people: sizes.host, read: 1 });
  });

  it('what she read is in her download, and goes with her account', async () => {
    const reader = { ...members.find((m) => m.id === 'member-noor')! };
    const id = await add({ title: 'Read me' });
    await markNewsRead(reader, [id], now);
    expect((await exportData(reader, now)).newsRead).toEqual([
      { title: 'Read me', readAt: now.toISOString() },
    ]);
    const far = new Date('2030-01-01T00:00:00Z');
    expect(await deleteAccount(reader, far)).toEqual({ ok: true });
    expect((await exportData(reader, now)).newsRead).toEqual([]);
  });
});
