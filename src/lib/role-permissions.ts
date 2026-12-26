import { ACCOUNT_MODES, type AccountMode, type Role } from './account-rules';
import type { StaffRole } from '@/types/admin';

/**
 * What each role may do. This list holds the recommended settings; owners change them on
 * the Roles page, and the database keeps only what differs. The services check the result
 * before they change or show anything, whatever the screen offers.
 */

/** The roles with settings of their own. An owner always holds every permission. */
export const PERMISSION_ROLES = [
  'supervisor',
  'moderator',
  'traveler',
  'host',
  'organizer',
] as const;
export type PermissionRole = (typeof PERMISSION_ROLES)[number];

export const STAFF_GROUPS = ['queues', 'members', 'platform'] as const;
export type StaffGroup = (typeof STAFF_GROUPS)[number];

/**
 * Admins hold all of these unless an owner turns one off. For moderators each is on, off,
 * or `never`: private or lasting powers that no setting can give them.
 */
const STAFF = {
  reports: { group: 'queues', moderator: 'on' },
  appeals: { group: 'queues', moderator: 'on' },
  idChecks: { group: 'queues', moderator: 'on' },
  listings: { group: 'queues', moderator: 'on' },
  deleteListings: { group: 'queues', moderator: 'on' },
  posts: { group: 'queues', moderator: 'on' },
  reviews: { group: 'queues', moderator: 'on' },
  bookings: { group: 'queues', moderator: 'on' },
  undoAdminTakedown: { group: 'queues', moderator: 'never' },
  stepIn: { group: 'queues', moderator: 'never' },
  members: { group: 'members', moderator: 'on' },
  contact: { group: 'members', moderator: 'on' },
  hold: { group: 'members', moderator: 'on' },
  longHold: { group: 'members', moderator: 'off' },
  liftAdminHold: { group: 'members', moderator: 'never' },
  ban: { group: 'members', moderator: 'off' },
  reverseBan: { group: 'members', moderator: 'never' },
  tier: { group: 'members', moderator: 'off' },
  deleteAccount: { group: 'members', moderator: 'never' },
  readChat: { group: 'platform', moderator: 'never' },
  answerRequests: { group: 'platform', moderator: 'never' },
  announce: { group: 'platform', moderator: 'never' },
  rules: { group: 'platform', moderator: 'never' },
  search: { group: 'platform', moderator: 'never' },
  platformNumbers: { group: 'platform', moderator: 'off' },
  staff: { group: 'platform', moderator: 'never' },
  auditLog: { group: 'platform', moderator: 'never' },
} as const satisfies Record<string, { group: StaffGroup; moderator: 'on' | 'off' | 'never' }>;

export type StaffPermission = keyof typeof STAFF;
export const STAFF_PERMISSIONS = Object.keys(STAFF) as StaffPermission[];

/** For owners alone: no setting gives these to anyone else. */
export const OWNER_ONLY = ['permissions', 'manageAdmins', 'exportAudit'] as const;
export type StaffAction = StaffPermission | (typeof OWNER_ONLY)[number];

/**
 * What members may start, and which roles it can be set for. Reporting, blocking,
 * appealing, downloading her data and deleting her account are not here on purpose:
 * nobody can turn them off.
 */
const MEMBER = {
  requestStays: ['traveler'],
  publishListings: ['host'],
  postTrips: ACCOUNT_MODES,
  joinTrips: ACCOUNT_MODES,
  createEvents: ACCOUNT_MODES,
  joinEvents: ACCOUNT_MODES,
  writeReviews: ACCOUNT_MODES,
} as const satisfies Record<string, readonly AccountMode[]>;

export type MemberPermission = keyof typeof MEMBER;
export const MEMBER_PERMISSIONS = Object.keys(MEMBER) as MemberPermission[];
/** What members can always do, shown as locked on the Roles page. */
export const ALWAYS_FOR_MEMBERS = [
  'report',
  'block',
  'appeal',
  'downloadData',
  'deleteAccount',
] as const;

export type Permission = StaffPermission | MemberPermission;

/** One setting that differs from the recommended one. */
export interface PermissionChange {
  role: PermissionRole;
  permission: Permission;
  allowed: boolean;
}

export const isPermissionRole = (value: unknown): value is PermissionRole =>
  (PERMISSION_ROLES as readonly unknown[]).includes(value);

export const isStaffRole = (role: PermissionRole): role is 'supervisor' | 'moderator' =>
  role === 'supervisor' || role === 'moderator';

export const staffGroupOf = (permission: StaffPermission): StaffGroup => STAFF[permission].group;

/** The settings a role has; the locked ones are left out. */
export function settingsOf(role: PermissionRole): Permission[] {
  if (role === 'supervisor') return STAFF_PERMISSIONS;
  if (role === 'moderator') return STAFF_PERMISSIONS.filter((p) => STAFF[p].moderator !== 'never');
  return MEMBER_PERMISSIONS.filter((p) => (MEMBER[p] as readonly string[]).includes(role));
}

/** What a role can never be given. */
export function lockedFor(role: PermissionRole): StaffAction[] {
  if (role === 'supervisor') return [...OWNER_ONLY];
  if (role === 'moderator') {
    return [...STAFF_PERMISSIONS.filter((p) => STAFF[p].moderator === 'never'), ...OWNER_ONLY];
  }
  return [];
}

/** The setting before anyone changed it. */
export function recommended(role: PermissionRole, permission: Permission): boolean {
  return role === 'moderator' ? STAFF[permission as StaffPermission]?.moderator === 'on' : true;
}

/** The setting as it is now. False for a permission the role can never have. */
export function settingFor(
  role: PermissionRole,
  permission: Permission,
  changes: readonly PermissionChange[],
): boolean {
  if (!settingsOf(role).includes(permission)) return false;
  const change = changes.find((c) => c.role === role && c.permission === permission);
  return change ? change.allowed : recommended(role, permission);
}

/** Whether staff with this role may do it now. */
export function staffAllowed(
  role: StaffRole,
  action: StaffAction,
  changes: readonly PermissionChange[],
): boolean {
  if (role === 'owner') return true;
  if ((OWNER_ONLY as readonly string[]).includes(action)) return false;
  return settingFor(role, action as StaffPermission, changes);
}

/** Whether a member may start it: any one of her roles is enough. */
export function memberAllowed(
  roles: readonly Role[],
  permission: MemberPermission,
  changes: readonly PermissionChange[],
): boolean {
  const hers = ACCOUNT_MODES.filter((mode) => roles.includes(mode));
  // With no role yet she counts as a guest, as her account page does.
  return (hers.length > 0 ? hers : (['traveler'] as const)).some((role) =>
    settingFor(role, permission, changes),
  );
}
