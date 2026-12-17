import 'server-only';
import type { Member } from '@/types/member';
import { holds } from '../../mock/admin';
import { memberStore } from '../../store/members';

/**
 * Whether a member's listings, plans and events are hidden from others: her account is
 * deleted or banned, or held with "hide her listings, plans and events" ticked.
 */
function hidden(member: Member | undefined): boolean {
  if (!member) return false;
  if (member.deletedAt || member.standing === 'banned') return true;
  return member.standing === 'onHold' && !!holds[member.id]?.hideContent;
}

export async function contentHidden(memberId: string): Promise<boolean> {
  return hidden(await memberStore().get(memberId));
}

/** Of these members, the ones whose content is hidden; one read for a whole list. */
export async function hiddenAmong(memberIds: Iterable<string>): Promise<Set<string>> {
  const found = await memberStore().getMany(memberIds);
  return new Set([...found.values()].filter(hidden).map((m) => m.id));
}
