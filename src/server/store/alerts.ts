import { getDb } from '../db/client';
import { databaseAlertStore } from './alerts-db';

export type AlertKind = 'stay' | 'event';

/** "Tell me when one is added". `city` is empty for events, which are any city. */
export interface Alert {
  memberId: string;
  kind: AlertKind;
  city: string;
  /** Ids already live when she asked or last looked. */
  known: string[];
  createdAt: string;
}

export interface AlertStore {
  /** Hers, oldest first. */
  forMember(memberId: string): Promise<Alert[]>;
  /** Asking again for the same thing keeps the first one. */
  add(alert: Alert): Promise<void>;
  /** She has seen what is new: it becomes known. */
  setKnown(memberId: string, kind: AlertKind, city: string, known: string[]): Promise<void>;
  remove(memberId: string, kind: AlertKind, city: string): Promise<void>;
}

let current: AlertStore | undefined;

export function alertStore(): AlertStore {
  current ??= databaseAlertStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setAlertStore(store: AlertStore): void {
  current = store;
}

const same = (a: Alert, memberId: string, kind: AlertKind, city: string) =>
  a.memberId === memberId && a.kind === kind && a.city === city;

/** Alerts in memory: the unit tests' store, and the shape both agree on. */
export function memoryAlertStore(rows: Alert[] = []): AlertStore {
  return {
    async forMember(memberId) {
      return rows.filter((a) => a.memberId === memberId).map((a) => ({ ...a }));
    },
    async add(alert) {
      if (!rows.some((a) => same(a, alert.memberId, alert.kind, alert.city))) {
        rows.push({ ...alert, known: [...alert.known] });
      }
    },
    async setKnown(memberId, kind, city, known) {
      const found = rows.find((a) => same(a, memberId, kind, city));
      if (found) found.known = [...known];
    },
    async remove(memberId, kind, city) {
      const i = rows.findIndex((a) => same(a, memberId, kind, city));
      if (i >= 0) rows.splice(i, 1);
    },
  };
}
