import 'server-only';
import { holds } from '../../mock/admin';
import { members } from '../../mock/members';

/**
 * Whether a member's listings, plans and events are hidden from others: her account is
 * deleted or banned, or held with "hide her listings, plans and events" ticked.
 */
export function contentHidden(memberId: string): boolean {
  const member = members.find((m) => m.id === memberId);
  if (!member) return false;
  if (member.deletedAt || member.standing === 'banned') return true;
  return member.standing === 'onHold' && !!holds[memberId]?.hideContent;
}
