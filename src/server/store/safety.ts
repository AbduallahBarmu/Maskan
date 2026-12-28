import type { TripShare, TrustedContact } from '@/types/safety';
import { getDb } from '../db/client';
import { databaseSafetyStore } from './safety-db';

/** Her Trip Share links, and contacts saved before that feature was removed. */
export interface SafetyStore {
  /** Her contacts, in the order she added them. */
  contacts(memberId: string): Promise<TrustedContact[]>;
  addContact(memberId: string, contact: TrustedContact): Promise<void>;
  /** False when she has no such contact. */
  removeContact(memberId: string, id: string): Promise<boolean>;
  deleteContactsOf(memberId: string): Promise<void>;
  /** Her links, newest first; every link with no member given. */
  shares(memberId?: string): Promise<TripShare[]>;
  share(token: string): Promise<TripShare | undefined>;
  addShare(share: TripShare): Promise<void>;
  stopShare(token: string, at: string): Promise<void>;
  /** Stops every link she still has open, when she leaves or is banned. */
  stopSharesOf(memberId: string, at: string): Promise<void>;
}

let current: SafetyStore | undefined;

export function safetyStore(): SafetyStore {
  current ??= databaseSafetyStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setSafetyStore(store: SafetyStore): void {
  current = store;
}

const newestFirst = (a: TripShare, b: TripShare) => b.createdAt.localeCompare(a.createdAt);

/** Contacts and links in memory: the unit tests' store, and the shape both agree on. */
export function memorySafetyStore(
  contacts: Record<string, TrustedContact[]>,
  shares: TripShare[],
): SafetyStore {
  return {
    async contacts(memberId) {
      return contacts[memberId] ?? [];
    },
    async addContact(memberId, contact) {
      (contacts[memberId] ??= []).push(contact);
    },
    async removeContact(memberId, id) {
      const list = contacts[memberId] ?? [];
      const i = list.findIndex((c) => c.id === id);
      if (i === -1) return false;
      list.splice(i, 1);
      return true;
    },
    async deleteContactsOf(memberId) {
      delete contacts[memberId];
    },
    async shares(memberId) {
      return shares.filter((s) => !memberId || s.memberId === memberId).sort(newestFirst);
    },
    async share(token) {
      return shares.find((s) => s.token === token);
    },
    async addShare(share) {
      shares.push(share);
    },
    async stopShare(token, at) {
      const share = shares.find((s) => s.token === token);
      if (share) share.stoppedAt ??= at;
    },
    async stopSharesOf(memberId, at) {
      for (const share of shares) if (share.memberId === memberId) share.stoppedAt ??= at;
    },
  };
}
