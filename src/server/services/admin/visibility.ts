import 'server-only';
import type { AccountDecision } from '@/types/admin';
import type { Member } from '@/types/member';
import { adminStore } from '../../store/admin';
import { memberStore } from '../../store/members';

/**
 * Whether a member's listings, plans and events are hidden from others: her account is
 * deleted or banned, or held with "hide her listings, plans and events" ticked.
 */
function hidden(member: Member | undefined, holds: Map<string, AccountDecision>): boolean {
  if (!member) return false;
  if (member.deletedAt || member.standing === 'banned') return true;
  return member.standing === 'onHold' && !!holds.get(member.id)?.hideContent;
}

export async function contentHidden(memberId: string): Promise<boolean> {
  return (await hiddenAmong([memberId])).has(memberId);
}

/** Of these members, the ones whose content is hidden; one read for a whole list. */
export async function hiddenAmong(memberIds: Iterable<string>): Promise<Set<string>> {
  const found = await memberStore().getMany(memberIds);
  const held = [...found.values()].some((m) => m.standing === 'onHold');
  const holds = held ? await adminStore().decisions('hold') : new Map();
  return new Set([...found.values()].filter((m) => hidden(m, holds)).map((m) => m.id));
}
