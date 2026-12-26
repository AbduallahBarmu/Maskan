import { describe, expect, it } from 'vitest';
import { AUDIT_GROUPS, auditHref, csvCell } from '@/lib/audit';
import {
  ALWAYS_FOR_MEMBERS,
  lockedFor,
  MEMBER_PERMISSIONS,
  memberAllowed,
  OWNER_ONLY,
  PERMISSION_ROLES,
  recommended,
  settingFor,
  settingsOf,
  STAFF_PERMISSIONS,
  staffAllowed,
  type PermissionChange,
} from '@/lib/role-permissions';
import { AUDIT_ACTIONS } from '@/types/admin';

describe('what each staff role may do before anyone changes it', () => {
  it('an admin does all of it but what is for owners alone', () => {
    for (const p of STAFF_PERMISSIONS) expect(staffAllowed('supervisor', p, []), p).toBe(true);
    for (const p of OWNER_ONLY) expect(staffAllowed('supervisor', p, []), p).toBe(false);
  });

  it('a moderator does the daily work', () => {
    expect(STAFF_PERMISSIONS.filter((p) => staffAllowed('moderator', p, []))).toEqual([
      'reports',
      'appeals',
      'idChecks',
      'listings',
      'deleteListings',
      'posts',
      'reviews',
      'bookings',
      'members',
      'contact',
      'hold',
    ]);
  });
});

describe('locked for safety', () => {
  it('nothing stored gives a moderator chats, the audit log or an owner’s powers', () => {
    const locked = lockedFor('moderator');
    expect(locked).toEqual(expect.arrayContaining(['readChat', 'auditLog', 'permissions']));
    const changes = locked.map((permission) => ({
      role: 'moderator',
      permission,
      allowed: true,
    })) as PermissionChange[];
    for (const p of locked) expect(staffAllowed('moderator', p, changes), p).toBe(false);
  });

  it('nothing stored gives an admin an owner’s powers, or takes one from an owner', () => {
    const give = OWNER_ONLY.map((permission) => ({
      role: 'supervisor',
      permission,
      allowed: true,
    })) as unknown as PermissionChange[];
    for (const p of OWNER_ONLY) {
      expect(staffAllowed('supervisor', p, give), p).toBe(false);
      expect(staffAllowed('owner', p, give), p).toBe(true);
    }
  });

  it('no role has a setting for what members can always do', () => {
    const all = PERMISSION_ROLES.flatMap(settingsOf) as string[];
    // Staff delete an account when she asks; her own button has no setting.
    for (const p of ALWAYS_FOR_MEMBERS) expect(MEMBER_PERMISSIONS as string[]).not.toContain(p);
    for (const p of ['report', 'block', 'appeal', 'downloadData']) expect(all).not.toContain(p);
  });
});

describe('a changed setting', () => {
  const off: PermissionChange[] = [{ role: 'host', permission: 'postTrips', allowed: false }];

  it('counts for that role alone', () => {
    expect(settingFor('host', 'postTrips', off)).toBe(false);
    expect(settingFor('traveler', 'postTrips', off)).toBe(true);
    expect(recommended('host', 'postTrips')).toBe(true);
  });

  it('a woman with two roles keeps what the other allows', () => {
    expect(memberAllowed(['host'], 'postTrips', off)).toBe(false);
    expect(memberAllowed(['host', 'traveler'], 'postTrips', off)).toBe(true);
  });

  it('a woman with no role yet counts as a guest', () => {
    expect(memberAllowed([], 'postTrips', off)).toBe(true);
    const guestOff: PermissionChange[] = [
      { role: 'traveler', permission: 'postTrips', allowed: false },
    ];
    expect(memberAllowed([], 'postTrips', guestOff)).toBe(false);
  });
});

describe('the audit log', () => {
  it('filters by every action, each in one group', () => {
    expect(Object.values(AUDIT_GROUPS).flat().sort()).toEqual([...AUDIT_ACTIONS].sort());
  });

  it('links an entry to its page', () => {
    expect(auditHref({ kind: 'member', id: 'member-layla' })).toBe('/admin/users/member-layla');
    expect(auditHref({ kind: 'plan', id: 'p' })).toBe('/admin/posts/plan/p');
  });

  it('downloads text as text: no cell runs as a formula', () => {
    expect(csvCell('Said "hi", then left')).toBe('"Said ""hi"", then left"');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+90 555')).toBe(`"'+90 555"`);
  });
});
