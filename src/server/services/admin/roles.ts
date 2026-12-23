import 'server-only';
import {
  isStaffRole,
  lockedFor,
  memberAllowed,
  recommended,
  settingFor,
  settingsOf,
  type MemberPermission,
  type Permission,
  type PermissionRole,
  type StaffAction,
} from '@/lib/role-permissions';
import type { StaffMember } from '@/types/admin';
import { adminStore } from '../../store/admin';
import { audit, may, realMembers } from './core';

/** What each role may do, as owners set it on the Roles page. */

export interface RoleSetting {
  permission: Permission;
  allowed: boolean;
  recommended: boolean;
  /** How many people gain or lose it if this one setting changes. */
  affected: number;
}

export interface RoleSettings {
  settings: RoleSetting[];
  /** Powers this role can never have. */
  locked: StaffAction[];
  /** People with this role now. */
  people: number;
}

/** Owners only; null for anyone else. */
export async function getRoleSettings(
  by: StaffMember,
  role: PermissionRole,
): Promise<RoleSettings | null> {
  if (!(await may(by, 'permissions'))) return null;
  const changes = await adminStore().permissionChanges();
  const members = isStaffRole(role) ? [] : (await realMembers()).filter((m) => !m.deletedAt);
  const people = isStaffRole(role)
    ? (await adminStore().staff()).filter((s) => s.role === role).length
    : members.filter((m) => m.roles.includes(role)).length;
  const settings = settingsOf(role).map((permission) => {
    const allowed = settingFor(role, permission, changes);
    // A woman with a second role keeps what that one allows, so she is not counted.
    const flipped = [
      { role, permission, allowed: !allowed },
      ...changes.filter((c) => c.role !== role || c.permission !== permission),
    ];
    const key = permission as MemberPermission;
    return {
      permission,
      allowed,
      recommended: recommended(role, permission),
      affected: isStaffRole(role)
        ? people
        : members.filter(
            (m) => memberAllowed(m.roles, key, changes) !== memberAllowed(m.roles, key, flipped),
          ).length,
    };
  });
  return { settings, locked: lockedFor(role), people };
}

export type RoleResult =
  { ok: true } | { ok: false; reason: 'notAllowed' | 'invalid' | 'nothing' | 'changed' };

/**
 * Saves the settings an owner changed. `was` is what she saw: if another owner changed it
 * since, nothing is saved and she looks again. Applies from each person's next click.
 */
export async function saveRoleSettings(
  by: StaffMember,
  role: PermissionRole,
  wanted: Array<{ permission: Permission; allowed: boolean; was: boolean }>,
  now: Date,
  words: { role: string; permission: (permission: Permission) => string },
): Promise<RoleResult> {
  if (!(await may(by, 'permissions'))) return { ok: false, reason: 'notAllowed' };
  const open = settingsOf(role);
  if (wanted.some((w) => !open.includes(w.permission))) return { ok: false, reason: 'invalid' };
  const changes = await adminStore().permissionChanges();
  if (wanted.some((w) => settingFor(role, w.permission, changes) !== w.was)) {
    return { ok: false, reason: 'changed' };
  }
  const different = wanted.filter((w) => w.allowed !== w.was);
  if (different.length === 0) return { ok: false, reason: 'nothing' };
  await adminStore().savePermissions(
    role,
    different.map(({ permission, allowed }) => ({
      permission,
      allowed: allowed === recommended(role, permission) ? null : allowed,
    })),
  );
  const word = (allowed: boolean) => (allowed ? 'on' : 'off');
  for (const { permission, allowed, was } of different) {
    await audit(
      by.id,
      'permissionsChanged',
      words.role,
      `${words.permission(permission)}: ${word(was)} → ${word(allowed)}`,
      now,
    );
  }
  return { ok: true };
}
