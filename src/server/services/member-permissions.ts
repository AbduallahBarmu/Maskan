import 'server-only';
import { memberAllowed, type MemberPermission } from '@/lib/role-permissions';
import type { Member } from '@/types/member';
import { adminStore } from '../store/admin';

/**
 * Whether she may start this now, by the settings an owner chose for her roles (the Roles
 * page). Asked where something new begins; what she already has goes on.
 */
export async function memberMay(
  member: Pick<Member, 'roles'>,
  permission: MemberPermission,
): Promise<boolean> {
  return memberAllowed(member.roles, permission, await adminStore().permissionChanges());
}
