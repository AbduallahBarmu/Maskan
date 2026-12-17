import { asc, eq, sql } from 'drizzle-orm';
import type { Appeal, Report } from '@/types/report';
import type { Db } from '../db/connect';
import { appeals, reports } from '../db/schema';
import type { ReportStore } from './reports';

type ReportRow = typeof reports.$inferSelect;
type AppealRow = typeof appeals.$inferSelect;

/** Reports in `reports`, numbered by the `report_numbers` sequence; appeals in `appeals`. */
export function databaseReportStore(db: () => Db): ReportStore {
  async function read(id?: string) {
    const rows = await db()
      .select()
      .from(reports)
      .where(id === undefined ? undefined : eq(reports.id, id))
      .orderBy(asc(reports.createdAt), asc(reports.id));
    return rows.map(toReport);
  }
  return {
    all: () => read(),
    async get(id) {
      return (await read(id))[0];
    },
    async nextNumber() {
      const result = await db().execute<{ n: string }>(sql`select nextval('report_numbers') as n`);
      return Number(result.rows[0].n);
    },
    async insert(report) {
      await db().insert(reports).values(toReportRow(report));
    },
    async save(report) {
      const { id, ...fields } = toReportRow(report);
      await db().update(reports).set(fields).where(eq(reports.id, id));
    },
    async appeals() {
      const rows = await db().select().from(appeals).orderBy(asc(appeals.at), asc(appeals.id));
      return rows.map(toAppeal);
    },
    async insertAppeal(appeal) {
      await db().insert(appeals).values(toAppealRow(appeal));
    },
    async saveAppeal(appeal) {
      const { id, ...fields } = toAppealRow(appeal);
      await db().update(appeals).set(fields).where(eq(appeals.id, id));
    },
  };
}

export function toReportRow(r: Report) {
  return {
    id: r.id,
    reference: r.reference,
    reporterId: r.reporterId,
    target: r.target,
    subjectId: r.subjectId ?? null,
    category: r.category,
    details: r.details,
    pictures: r.pictures ?? null,
    urgent: r.urgent,
    status: r.status,
    outcome: r.outcome ?? null,
    createdAt: new Date(r.createdAt),
  };
}

export function toAppealRow(a: Appeal) {
  return {
    id: a.id,
    memberId: a.memberId,
    about: a.about,
    subjectId: a.subjectId ?? null,
    text: a.text,
    at: new Date(a.at),
    decision: a.decision ?? null,
    decidedBy: a.decidedBy ?? null,
    decidedAt: a.decidedAt ? new Date(a.decidedAt) : null,
  };
}

function toReport(row: ReportRow): Report {
  return {
    id: row.id,
    reference: row.reference,
    reporterId: row.reporterId,
    target: row.target,
    ...(row.subjectId ? { subjectId: row.subjectId } : {}),
    category: row.category,
    details: row.details,
    ...(row.pictures && row.pictures.length > 0 ? { pictures: row.pictures } : {}),
    urgent: row.urgent,
    status: row.status,
    ...(row.outcome ? { outcome: row.outcome } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

function toAppeal(row: AppealRow): Appeal {
  return {
    id: row.id,
    memberId: row.memberId,
    text: row.text,
    at: row.at.toISOString(),
    about: row.about,
    ...(row.subjectId ? { subjectId: row.subjectId } : {}),
    ...(row.decision ? { decision: row.decision } : {}),
    ...(row.decidedBy ? { decidedBy: row.decidedBy } : {}),
    ...(row.decidedAt ? { decidedAt: row.decidedAt.toISOString() } : {}),
  };
}
