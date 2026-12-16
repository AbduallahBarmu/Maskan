import 'server-only';
import { ageOn, ageRange, validateProfile, type ProfileErrors } from '@/lib/profile-rules';
import type { Member, PublicProfile } from '@/types/member';
import { members } from '../mock/members';

export async function getMember(id: string): Promise<Member | undefined> {
  return members.find((member) => member.id === id);
}

export async function getMemberIds(): Promise<string[]> {
  return members.map((member) => member.id);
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
  Object.assign(member, {
    firstName: update.displayName.trim(),
    bio: update.bio.trim(),
    birthDate: update.birthDate,
    city: update.city.trim(),
    homeCity: update.homeCity?.trim() || member.homeCity,
    languages: update.languages,
    prayerFoodNeeds: update.prayerFoodNeeds?.trim() || undefined,
  });
  return { ok: true };
}
