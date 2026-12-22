import { describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { getAuditLog } from '@/server/services/admin/core';
import { getOwners } from '@/server/services/admin/ownership';
import { getRoleSettings, saveRoleSettings } from '@/server/services/admin/roles';
import { addStaff, changeStaffRole, removeStaff } from '@/server/services/admin/staff';
import { ban } from '@/server/services/admin/accounts';
import { getCase } from '@/server/services/admin/reports';
import { openRecord } from '@/server/services/admin/users';
import { createEvent, rsvp } from '@/server/services/events';
import { askToJoin, postPlan } from '@/server/services/plans';
import { book } from '@/server/services/stays';
import {
  createDraft,
  getHostListings,
  saveDraft,
  submitForReview,
} from '@/server/services/hosting';
import { adminStore } from '@/server/store/admin';
import { listingStore } from '@/server/store/listings';
import { memberStore } from '@/server/store/members';
import type { Permission, PermissionRole } from '@/lib/role-permissions';
import type { StaffMember, StaffRole } from '@/types/admin';

const now = new Date();
const staff = (id: string, role: StaffRole): StaffMember => ({
  id,
  name: id,
  role,
  dutyUntil: '17:00',
});
const owner = staff('staff-admin', 'owner');
const admin = staff('staff-mariam', 'supervisor');
const moderator = staff('staff-moderator', 'moderator');
const words = { role: 'Role', permission: (p: Permission) => p };
const flip = (role: PermissionRole, permission: Permission, allowed: boolean) =>
  saveRoleSettings(owner, role, [{ permission, allowed, was: !allowed }], now, words);
const lastEntry = async (action: string) =>
  (await getAuditLog({})).find((e) => e.action === action);
const m = (id: string) => members.find((x) => x.id === `member-${id}`)!;

describe('the Roles page', () => {
  it('is for owners only', async () => {
    for (const by of [admin, moderator]) {
      expect(await getRoleSettings(by, 'moderator')).toBeNull();
      expect(
        await saveRoleSettings(
          by,
          'moderator',
          [{ permission: 'ban', allowed: true, was: false }],
          now,
          words,
        ),
      ).toEqual({ ok: false, reason: 'notAllowed' });
    }
  });

  it('applies to the next thing she does, and is logged with before and after', async () => {
    const input = { reason: 'fraud' as const, blockIdentity: true, confirm: 'BAN' };
    expect(await ban(moderator, 'nobody', input, now)).toMatchObject({ reason: 'notAllowed' });
    expect(await flip('moderator', 'ban', true)).toEqual({ ok: true });
    expect(await ban(moderator, 'nobody', input, now)).toMatchObject({ reason: 'notFound' });
    expect(await lastEntry('permissionsChanged')).toMatchObject({
      staffId: owner.id,
      about: 'Role',
      reason: 'ban: off → on',
    });
    expect(await flip('moderator', 'ban', false)).toEqual({ ok: true });
    expect(await ban(moderator, 'nobody', input, now)).toMatchObject({ reason: 'notAllowed' });
    // Back as recommended: nothing is kept for it.
    expect(await adminStore().permissionChanges()).toEqual([]);
  });

  it('refuses a locked power, an old page, and a save with nothing in it', async () => {
    expect(await flip('moderator', 'readChat', true)).toEqual({ ok: false, reason: 'invalid' });
    expect(await flip('traveler', 'publishListings', true)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    // She saw it on; it is off.
    expect(await flip('moderator', 'ban', false)).toEqual({ ok: false, reason: 'changed' });
    expect(await saveRoleSettings(owner, 'host', [], now, words)).toEqual({
      ok: false,
      reason: 'nothing',
    });
  });

  it('counts the people one change reaches, not those a second role covers', async () => {
    const found = await getRoleSettings(owner, 'host');
    const hosts = members.filter((x) => x.roles.includes('host'));
    const only = hosts.filter((x) => x.roles.length === 1);
    expect(only.length).toBeLessThan(hosts.length);
    expect(found?.people).toBe(hosts.length);
    const affected = (p: Permission) => found?.settings.find((s) => s.permission === p)?.affected;
    expect(affected('postTrips')).toBe(only.length);
    expect(affected('publishListings')).toBe(hosts.length);
  });
});

describe('something turned off for members', () => {
  const off = { ok: false, reason: 'turnedOff' };

  it('stops new stays, trips and events', async () => {
    const layla = m('layla');
    for (const p of [
      'requestStays',
      'postTrips',
      'joinTrips',
      'createEvents',
      'joinEvents',
    ] as const) {
      expect(await flip('traveler', p, false), p).toEqual({ ok: true });
    }
    expect(await book(layla, {} as Parameters<typeof book>[1], now)).toEqual(off);
    expect(await postPlan(layla, {} as Parameters<typeof postPlan>[1], now)).toEqual(off);
    expect(await askToJoin(layla, 'umrah-season', 'Salam', now)).toEqual(off);
    expect(await createEvent(layla, {} as Parameters<typeof createEvent>[1], now)).toEqual(off);
    expect(await rsvp(layla, 'turkish-circle', now)).toEqual(off);
    // Sena is a host too, and hosts may still post.
    expect(await askToJoin(m('sena'), 'umrah-season', 'Salam', now)).not.toEqual(off);
    for (const p of [
      'requestStays',
      'postTrips',
      'joinTrips',
      'createEvents',
      'joinEvents',
    ] as const)
      await flip('traveler', p, true);
    expect(await askToJoin(layla, 'umrah-season', 'Salam', now)).not.toEqual(off);
  });

  it('stops a listing nobody has seen, not one she already sent', async () => {
    const host = 'member-maryam';
    const live = (await getHostListings(host)).find((l) => l.state === 'live')!;
    const { id } = await createDraft(host);
    expect((await saveDraft(host, id, live.draft)).ok).toBe(true);
    await flip('host', 'publishListings', false);
    expect(await submitForReview(host, id, now)).toEqual(off);
    // The moderator asked for changes: that goes on.
    await listingStore().update(id, { state: 'changesNeeded' });
    expect((await submitForReview(host, id, now)).ok).toBe(true);
    await flip('host', 'publishListings', true);
  });
});

describe('who is on the staff', () => {
  const input = { contact: 'noor@maskan.com', name: 'Noor B.', role: 'moderator' as const };

  it('an admin manages moderators; only an owner manages admins and owners', async () => {
    expect(await addStaff(moderator, input, now)).toMatchObject({ reason: 'notAllowed' });
    for (const role of ['supervisor', 'owner'] as const) {
      expect(await addStaff(admin, { ...input, role }, now)).toMatchObject({
        reason: 'notAllowed',
      });
    }
    expect(await changeStaffRole(admin, moderator.id, 'supervisor', now)).toMatchObject({
      reason: 'notAllowed',
    });
    expect(await removeStaff(admin, owner.id, now)).toMatchObject({ reason: 'notAllowed' });
    expect(await removeStaff(moderator, admin.id, now)).toMatchObject({ reason: 'notAllowed' });
  });

  it('needs a checked, active account with nothing still to come', async () => {
    const add = (contact: string, name = 'Name') =>
      addStaff(owner, { contact, name, role: 'moderator' }, now);
    expect(await add('nobody@maskan.com')).toMatchObject({ reason: 'noAccount' });
    expect(await add('noor@maskan.com', ' ')).toMatchObject({ reason: 'name' });
    expect(await add('moderator@maskan.com')).toMatchObject({ reason: 'alreadyStaff' });
    expect(await add('selin.ist@mail.com')).toMatchObject({ reason: 'notActive' });
    expect(await add('nur.ahmad@mail.com')).toMatchObject({ reason: 'notVerified' });
    expect(await add('maryam@maskan.com')).toMatchObject({ reason: 'stillActive' });
  });

  it('nobody changes or removes herself, so an owner always stays', async () => {
    expect(await removeStaff(owner, owner.id, now)).toMatchObject({ reason: 'self' });
    expect(await changeStaffRole(owner, owner.id, 'moderator', now)).toMatchObject({
      reason: 'self',
    });
    // Another owner whose own role was taken a moment ago: the last one still stays.
    const other = staff('staff-mariam', 'owner');
    expect(await removeStaff(other, owner.id, now)).toMatchObject({ reason: 'lastOwner' });
    expect(await changeStaffRole(other, owner.id, 'supervisor', now)).toMatchObject({
      reason: 'lastOwner',
    });
  });

  it('a new role changes her account and is logged', async () => {
    expect(await changeStaffRole(owner, moderator.id, 'supervisor', now)).toEqual({ ok: true });
    expect((await memberStore().get(moderator.id))?.roles).toEqual(['admin']);
    expect(await lastEntry('staffChanged')).toMatchObject({
      about: 'Elif S.',
      reason: 'Moderator → Admin',
    });
    expect(await changeStaffRole(owner, moderator.id, 'moderator', now)).toEqual({ ok: true });
  });

  it('removing her gives her cases back and keeps her name on what she did', async () => {
    expect((await getOwners()).get('report-2')).toBe(moderator.id);
    expect(await removeStaff(admin, moderator.id, now)).toEqual({ ok: true });
    expect((await getOwners()).get('report-2')).toBeUndefined();
    expect((await getCase('report-2', now))?.history.some((e) => e.by === moderator.id)).toBe(true);
    expect((await memberStore().get(moderator.id))?.roles).toEqual([]);
    expect((await adminStore().staff()).map((s) => s.id)).not.toContain(moderator.id);
    expect((await adminStore().everyStaff()).map((s) => s.id)).toContain(moderator.id);
    expect(await lastEntry('staffRemoved')).toMatchObject({
      about: 'Elif S.',
      reason: 'Moderator; open cases given back: 1',
    });
  });
});

describe('opening a record', () => {
  it('is logged once for each half hour, with a link to her', async () => {
    const at = new Date('2026-12-22T10:01:00Z');
    const name = (id: string) => id;
    const opened = async () =>
      (await getAuditLog({ action: 'openedRecord' })).filter((e) => e.staffId === admin.id);
    await openRecord(admin, 'member-layla', name, at);
    await openRecord(admin, 'member-layla', name, new Date(at.getTime() + 60_000));
    expect(await opened()).toHaveLength(1);
    expect((await opened())[0]).toMatchObject({
      about: 'Layla',
      link: { kind: 'member', id: 'member-layla' },
    });
    await openRecord(admin, 'member-layla', name, new Date(at.getTime() + 31 * 60_000));
    expect(await opened()).toHaveLength(2);
    expect(await openRecord(admin, 'nobody', name, at)).toBeNull();
  });
});
