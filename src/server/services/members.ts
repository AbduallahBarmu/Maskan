import 'server-only';
import { isAccountMode } from '@/lib/account-rules';
import { ageOn, ageRange, validateProfile, type ProfileErrors } from '@/lib/profile-rules';
import type { Member, PublicProfile } from '@/types/member';
import { memberStore } from '../store/members';
import { saveProfilePhoto } from './profile-photos';

export async function getMember(id: string): Promise<Member | undefined> {
  return memberStore().get(id);
}

/** Members by id, for names in lists; one read for the whole list. */
export async function getMembers(ids: Iterable<string | undefined>): Promise<Map<string, Member>> {
  return memberStore().getMany(ids);
}

/** Only what another verified woman may see: no contact, no date of birth, never her ID. */
export function toPublicProfile(member: Member, today: Date): PublicProfile {
  return {
    id: member.id,
    firstName: member.firstName,
    photo: member.photo,
    ageRange: ageRange(ageOn(member.birthDate, today) ?? 18),
    languages: member.languages,
    city: member.city,
    homeCity: member.homeCity,
    bio: member.bio,
    roles: member.roles,
    tier: member.tier,
    checkedOn: member.checkedOn,
    memberSince: member.memberSince,
    completedStays: member.completedStays,
    prayerFoodNeeds: member.prayerFoodNeeds,
    hostingNote: member.hostingNote,
  };
}

export async function getPublicProfile(id: string, today: Date): Promise<PublicProfile | null> {
  const member = await getMember(id);
  return member && !member.deletedAt ? toPublicProfile(member, today) : null;
}

export interface ProfileUpdate {
  displayName: string;
  bio: string;
  birthDate: string | null;
  city: string;
  homeCity?: string;
  languages: string[];
  prayerFoodNeeds?: string;
  /** Only Edit profile asks; left out, it stays as it is. */
  wearsHijab?: boolean;
  /** A new photo she already sent (startProfilePhotoAction); left out, hers stays. */
  photoId?: string;
}

export type UpdateProfileResult = { ok: true } | { ok: false; errors: ProfileErrors };

export async function updateProfile(
  id: string,
  update: ProfileUpdate,
  today: Date,
): Promise<UpdateProfileResult> {
  const errors = validateProfile(update, today);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const member = await getMember(id);
  if (!member) throw new Error(`No member ${id}`);
  if (update.photoId && !(await saveProfilePhoto(member, update.photoId))) {
    return { ok: false, errors: { photo: 'notImage' } };
  }
  await memberStore().update(id, {
    firstName: update.displayName.trim(),
    bio: update.bio.trim(),
    birthDate: update.birthDate ?? '',
    city: update.city.trim(),
    homeCity: update.homeCity?.trim() || member.homeCity,
    languages: update.languages,
    prayerFoodNeeds: update.prayerFoodNeeds?.trim() || undefined,
    ...(update.wearsHijab !== undefined && { wearsHijab: update.wearsHijab }),
  });
  return { ok: true };
}

/** Saves which side of Maskan she is using now. Refuses anything but the three modes. */
export async function setMode(memberId: string, mode: unknown): Promise<boolean> {
  if (!isAccountMode(mode)) return false;
  await memberStore().update(memberId, { mode });
  return true;
}
