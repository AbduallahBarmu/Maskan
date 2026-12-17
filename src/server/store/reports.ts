import type { Appeal, Report } from '@/types/report';
import { getDb } from '../db/client';
import { databaseReportStore } from './reports-db';

/** Reports and appeals. A service reads one, changes it and saves it whole. */
export interface ReportStore {
  /** Every report, oldest first. */
  all(): Promise<Report[]>;
  get(id: string): Promise<Report | undefined>;
  /** The next report number, never handed out twice. */
  nextNumber(): Promise<number>;
  insert(report: Report): Promise<void>;
  save(report: Report): Promise<void>;
  /** Every appeal, oldest first. */
  appeals(): Promise<Appeal[]>;
  insertAppeal(appeal: Appeal): Promise<void>;
  saveAppeal(appeal: Appeal): Promise<void>;
}

let current: ReportStore | undefined;

export function reportStore(): ReportStore {
  current ??= databaseReportStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setReportStore(store: ReportStore): void {
  current = store;
}

/** Reports and appeals in memory: the unit tests' store, and the shape both agree on. */
export function memoryReportStore(list: Report[], appealList: Appeal[]): ReportStore {
  let last = list.length;
  return {
    async all() {
      return list;
    },
    async get(id) {
      return list.find((r) => r.id === id);
    },
    async nextNumber() {
      return ++last;
    },
    async insert(report) {
      list.push(report);
    },
    async save(report) {
      const i = list.findIndex((r) => r.id === report.id);
      if (i >= 0) list[i] = report;
    },
    async appeals() {
      return appealList;
    },
    async insertAppeal(appeal) {
      appealList.push(appeal);
    },
    async saveAppeal(appeal) {
      const i = appealList.findIndex((a) => a.id === appeal.id);
      if (i >= 0) appealList[i] = appeal;
    },
  };
}
