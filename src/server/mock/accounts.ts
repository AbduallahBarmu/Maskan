import type { Role } from '@/lib/account-rules';
import { members } from './members';

/**
 * The roles of a signed-in account, or null when the session names no account.
 * Read by the proxy. TODO(Phase 2): roles come with the real session.
 */
export function rolesOf(memberId: string): Role[] | null {
  const member = members.find((m) => m.id === memberId);
  // A deleted account's old session cookie counts as signed out.
  return member && !member.deletedAt ? member.roles : null;
}
