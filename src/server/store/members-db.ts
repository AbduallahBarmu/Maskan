import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { contactKind, normaliseContact, type Role } from '@/lib/account-rules';
import type { Member } from '@/types/member';
import type { Db } from '../db/connect';
import { profiles, userRoles, users } from '../db/schema';
import type { MemberPatch, MemberStore } from './members';

/** Members as the app knows them, read from users, profiles and user_roles. */
export function databaseMemberStore(db: () => Db): MemberStore {
  const roles = sql<Role[]>`coalesce((
    select array_agg(r.role::text order by r.role) from ${userRoles} r where r.user_id = ${users.id}
  ), '{}')`;

  function select() {
    return db()
      .select({ user: users, profile: profiles, roles })
      .from(users)
      .innerJoin(profiles, eq(profiles.userId, users.id));
  }

  type Row = Awaited<ReturnType<ReturnType<typeof select>['execute']>>[number];

  function toMember({ user, profile, roles }: Row): Member {
    return {
      id: user.id,
      firstName: profile.firstName,
      photo: profile.photoKey ?? undefined,
      contact: user.email ?? user.phone ?? '',
      roles,
      mode: profile.mode ?? undefined,
      tier: user.tier,
      verification: user.verification,
      checkedOn: user.checkedOn ?? undefined,
      birthDate: user.birthDate ?? '',
      city: profile.city,
      homeCity: profile.homeCity ?? undefined,
      bio: profile.bio,
      languages: profile.languages,
      prayerFoodNeeds: profile.prayerFoodNeeds ?? undefined,
      memberSince: user.createdAt.toISOString().slice(0, 10),
      completedStays: profile.completedStays,
      wearsHijab: profile.wearsHijab || undefined,
      standing: user.standing,
      deletedAt: user.deletedAt?.toISOString(),
      hostingNote: profile.hostingNote ?? undefined,
    };
  }

  return {
    async get(id) {
      const [row] = await select().where(eq(users.id, id));
      return row && toMember(row);
    },

    async getMany(ids) {
      const wanted = [...new Set([...ids].filter((id): id is string => !!id))];
      if (wanted.length === 0) return new Map();
      const rows = await select().where(inArray(users.id, wanted));
      return new Map(rows.map((row) => [row.user.id, toMember(row)]));
    },

    async all() {
      return (await select().orderBy(users.createdAt)).map(toMember);
    },

    async findByContact(contact) {
      const normal = normaliseContact(contact);
      const match =
        contactKind(normal) === 'email' ? eq(users.email, normal) : eq(users.phone, normal);
      const [row] = await select().where(and(match, isNull(users.deletedAt)));
      return row && toMember(row);
    },

    async update(id, patch: MemberPatch) {
      await db().transaction(async (tx) => {
        const userPatch = {
          ...(patch.birthDate !== undefined && { birthDate: patch.birthDate || null }),
          ...(patch.standing !== undefined && { standing: patch.standing }),
          ...(patch.tier !== undefined && { tier: patch.tier, tierSince: new Date() }),
          ...(patch.verification !== undefined && { verification: patch.verification }),
          ...('checkedOn' in patch && { checkedOn: patch.checkedOn ?? null }),
          ...('deletedAt' in patch && {
            deletedAt: patch.deletedAt ? new Date(patch.deletedAt) : null,
          }),
        };
        const profilePatch = {
          ...(patch.firstName !== undefined && { firstName: patch.firstName }),
          ...('photo' in patch && { photoKey: patch.photo ?? null }),
          ...(patch.bio !== undefined && { bio: patch.bio }),
          ...(patch.city !== undefined && { city: patch.city }),
          ...('homeCity' in patch && { homeCity: patch.homeCity ?? null }),
          ...(patch.languages !== undefined && { languages: patch.languages }),
          ...('prayerFoodNeeds' in patch && { prayerFoodNeeds: patch.prayerFoodNeeds ?? null }),
          ...(patch.wearsHijab !== undefined && { wearsHijab: patch.wearsHijab }),
          ...('mode' in patch && { mode: patch.mode ?? null }),
        };
        if (Object.keys(userPatch).length > 0) {
          const done = await tx
            .update(users)
            .set(userPatch)
            .where(eq(users.id, id))
            .returning({ id: users.id });
          if (done.length === 0) throw new Error(`No member ${id}`);
        }
        if (Object.keys(profilePatch).length > 0) {
          await tx.update(profiles).set(profilePatch).where(eq(profiles.userId, id));
        }
        if (patch.roles) {
          await tx.delete(userRoles).where(eq(userRoles.userId, id));
          if (patch.roles.length > 0) {
            await tx.insert(userRoles).values(patch.roles.map((role) => ({ userId: id, role })));
          }
        }
      });
    },
  };
}
