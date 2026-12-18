import { normaliseContact } from '@/lib/account-rules';
import type { Member } from '@/types/member';
import { getDb } from '../db/client';
import { databaseMemberStore } from './members-db';

/**
 * Where members are kept. The app uses the database (./members-db.ts); unit tests use the
 * sample data in memory (memoryMemberStore below, set in tests/support/setup.ts). Services
 * read and change members only through this, so there is one source of truth.
 */
export interface MemberStore {
  get(id: string): Promise<Member | undefined>;
  /** Members by id, for showing names in lists. Missing ids are left out. */
  getMany(ids: Iterable<string | undefined>): Promise<Map<string, Member>>;
  all(): Promise<Member[]>;
  /** The account signed up with this email or phone number, unless it was deleted. */
  findByContact(contact: string): Promise<Member | undefined>;
  update(id: string, patch: MemberPatch): Promise<void>;
}

/** What services may change about a member. Accounts are created by sign up (src/server/auth). */
export type MemberPatch = Partial<
  Pick<
    Member,
    | 'firstName'
    | 'photo'
    | 'bio'
    | 'birthDate'
    | 'city'
    | 'homeCity'
    | 'languages'
    | 'prayerFoodNeeds'
    | 'wearsHijab'
    | 'roles'
    | 'mode'
    | 'standing'
    | 'tier'
    | 'verification'
    | 'checkedOn'
    | 'deletedAt'
  >
>;

let current: MemberStore | undefined;

/** The database, unless a test chose another store. */
export function memberStore(): MemberStore {
  current ??= databaseMemberStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setMemberStore(store: MemberStore): void {
  current = store;
}

/** The members in a list, in memory: the unit tests' store, and the shape both agree on. */
export function memoryMemberStore(list: Member[]): MemberStore {
  const live = () => list.filter((m) => !m.deletedAt);
  return {
    async get(id) {
      return list.find((m) => m.id === id);
    },
    async getMany(ids) {
      const wanted = new Set([...ids].filter((id): id is string => !!id));
      return new Map(list.filter((m) => wanted.has(m.id)).map((m) => [m.id, m]));
    },
    async all() {
      return list;
    },
    async findByContact(contact) {
      const normal = normaliseContact(contact);
      return live().find((m) => normaliseContact(m.contact) === normal);
    },
    async update(id, patch) {
      const member = list.find((m) => m.id === id);
      if (!member) throw new Error(`No member ${id}`);
      Object.assign(member, patch);
    },
  };
}
