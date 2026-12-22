import { and, asc, eq, gt, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import type {
  AccountDecision,
  AuditAction,
  CaseEvent,
  CaseEventKind,
  Dispute,
  IdCheck,
  ModerationRules,
  Shift,
  StaffMember,
  StaffRequest,
} from '@/types/admin';
import { accountRoleOf } from '@/lib/admin-rules';
import { shiftsOverlap } from '@/lib/shift-rules';
import type { Db } from '../db/connect';
import {
  accountDecisions,
  auditLog,
  caseEvents,
  chatReads,
  clearedFlags,
  disputes,
  idChecks,
  idLooks,
  moderationRules,
  neverFlag,
  reports,
  rolePermissions,
  sessions,
  staff,
  staffNotes,
  staffRequests,
  staffSecondSteps,
  staffShifts,
  takenDownEvents,
  takenDownPlans,
  userRoles,
  users,
  warnings,
} from '../db/schema';
import type { AdminStore, DecisionKind } from './admin';

const iso = (d: Date) => d.toISOString();
const isoOrNone = (d: Date | null) => (d ? d.toISOString() : undefined);
const orNone = <T>(v: T | null): T | undefined => v ?? undefined;

type ShiftRow = typeof staffShifts.$inferSelect;
type DecisionRow = typeof accountDecisions.$inferSelect;
type IdCheckRow = typeof idChecks.$inferSelect;
type DisputeRow = typeof disputes.$inferSelect;

const toStaff = ({ leftAt, ...r }: typeof staff.$inferSelect): StaffMember => ({
  ...r,
  ...(leftAt && { leftAt: iso(leftAt) }),
});

function toShift(r: ShiftRow): Shift {
  return {
    id: r.id,
    staffId: r.staffId,
    start: iso(r.startsAt),
    end: iso(r.endsAt),
    addedBy: r.addedBy,
  };
}

/** A shift as its row; the seed uses it too. */
export function shiftRow(s: Shift): typeof staffShifts.$inferInsert {
  return {
    id: s.id,
    staffId: s.staffId,
    startsAt: new Date(s.start),
    endsAt: new Date(s.end),
    addedBy: s.addedBy,
  };
}

function toDecision(r: DecisionRow): AccountDecision {
  return {
    by: r.by,
    at: iso(r.at),
    reason: r.reason as AccountDecision['reason'],
    until: isoOrNone(r.until),
    message: orNone(r.message),
    hideContent: r.hideContent || undefined,
    blockIdentity: r.blockIdentity || undefined,
    caseRef: orNone(r.caseRef),
  };
}

function toIdCheck(r: IdCheckRow): IdCheck {
  return {
    id: r.id,
    memberId: r.memberId,
    reason: r.reason,
    submittedAt: iso(r.submittedAt),
    country: orNone(r.country),
    document: orNone(r.document),
    faceMatch: orNone(r.faceMatch),
    liveness: orNone(r.liveness),
    documentReal: orNone(r.documentReal),
    expires: orNone(r.expires),
    nameMatches: orNone(r.nameMatches),
    age: orNone(r.age),
    status: r.status,
    rejections: r.rejections,
    decidedBy: orNone(r.decidedBy),
    decidedAt: isoOrNone(r.decidedAt),
    rejectReason: orNone(r.rejectReason),
    message: orNone(r.message),
    note: orNone(r.note),
    appeal: orNone(r.appeal),
    firstDecidedBy: orNone(r.firstDecidedBy),
    photosRemovedAt: isoOrNone(r.photosRemovedAt),
  };
}

export function idCheckRow(c: IdCheck): IdCheckRow {
  return {
    ...c,
    submittedAt: new Date(c.submittedAt),
    decidedBy: c.decidedBy ?? null,
    decidedAt: c.decidedAt ? new Date(c.decidedAt) : null,
    rejectReason: c.rejectReason ?? null,
    message: c.message ?? null,
    note: c.note ?? null,
    country: c.country ?? null,
    document: c.document ?? null,
    faceMatch: c.faceMatch ?? null,
    liveness: c.liveness ?? null,
    documentReal: c.documentReal ?? null,
    expires: c.expires ?? null,
    nameMatches: c.nameMatches ?? null,
    age: c.age ?? null,
    appeal: c.appeal ?? null,
    firstDecidedBy: c.firstDecidedBy ?? null,
    photosRemovedAt: c.photosRemovedAt ? new Date(c.photosRemovedAt) : null,
  };
}

function toDispute(r: DisputeRow): Dispute {
  return {
    id: r.id,
    stayId: r.stayId,
    openedBy: r.openedBy,
    openedAt: iso(r.openedAt),
    guestSays: r.guestSays,
    hostSays: r.hostSays,
    status: r.status,
    outcome: orNone(r.outcome),
    incident: orNone(r.incident),
    recheckListing: orNone(r.recheckListing),
    message: orNone(r.message),
    decidedBy: orNone(r.decidedBy),
  };
}

export function disputeRow(d: Dispute): DisputeRow {
  return {
    ...d,
    openedAt: new Date(d.openedAt),
    outcome: d.outcome ?? null,
    incident: d.incident ?? null,
    recheckListing: d.recheckListing ?? null,
    message: d.message ?? null,
    decidedBy: d.decidedBy ?? null,
  };
}

export function decisionRow(kind: DecisionKind, memberId: string, d: AccountDecision): DecisionRow {
  return {
    memberId,
    kind,
    by: d.by,
    at: new Date(d.at),
    reason: d.reason,
    until: d.until ? new Date(d.until) : null,
    message: d.message ?? null,
    hideContent: !!d.hideContent,
    blockIdentity: !!d.blockIdentity,
    caseRef: d.caseRef ?? null,
  };
}

export function caseEventRows(reportId: string, events: CaseEvent[]) {
  return events.map((e) => ({
    reportId,
    at: new Date(e.at),
    kind: e.kind,
    by: e.by ?? null,
    detail: e.detail ?? null,
  }));
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Whether she is the only owner. Holds the owners' rows until the change is done, so two
 * owners who remove each other at once take turns, and one stays.
 */
async function lastOwner(tx: Tx, id: string): Promise<boolean> {
  const owners = await tx
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.role, 'owner'), isNull(staff.leftAt)))
    .orderBy(asc(staff.id))
    .for('update');
  return owners.length === 1 && owners[0].id === id;
}

/** The admin console's records in PostgreSQL. The audit log only ever grows. */
export function databaseAdminStore(db: () => Db): AdminStore {
  const decisionWhere = (kind: DecisionKind, memberId: string) =>
    and(eq(accountDecisions.kind, kind), eq(accountDecisions.memberId, memberId));

  return {
    async staff() {
      const rows = await db()
        .select()
        .from(staff)
        .where(isNull(staff.leftAt))
        .orderBy(asc(staff.id));
      return rows.map(toStaff);
    },
    async everyStaff() {
      return (await db().select().from(staff).orderBy(asc(staff.id))).map(toStaff);
    },
    async saveStaff(member) {
      const role = accountRoleOf(member.role);
      return db().transaction(async (tx) => {
        const [found] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, member.id));
        if (!found) throw new Error(`No account ${member.id}`);
        if (member.role !== 'owner' && (await lastOwner(tx, member.id))) return false;
        await tx
          .delete(userRoles)
          .where(
            and(eq(userRoles.userId, member.id), inArray(userRoles.role, ['admin', 'moderator'])),
          );
        await tx.insert(userRoles).values({ userId: member.id, role });
        const row = { ...member, leftAt: null };
        await tx.insert(staff).values(row).onConflictDoUpdate({ target: staff.id, set: row });
        return true;
      });
    },
    async removeStaff(id, now) {
      return db().transaction(async (tx) => {
        if (await lastOwner(tx, id)) return { ok: false, reason: 'lastOwner' };
        const left = await tx
          .update(staff)
          .set({ leftAt: now })
          .where(and(eq(staff.id, id), isNull(staff.leftAt)))
          .returning({ id: staff.id });
        if (left.length === 0) return { ok: false, reason: 'notFound' };
        await tx
          .delete(userRoles)
          .where(and(eq(userRoles.userId, id), inArray(userRoles.role, ['admin', 'moderator'])));
        await tx.delete(sessions).where(eq(sessions.userId, id));
        await tx.delete(staffSecondSteps).where(eq(staffSecondSteps.userId, id));
        await tx
          .delete(staffShifts)
          .where(and(eq(staffShifts.staffId, id), gt(staffShifts.endsAt, now)));
        const cases = await tx
          .update(reports)
          .set({ assignedTo: null })
          .where(
            and(eq(reports.assignedTo, id), inArray(reports.status, ['open', 'investigating'])),
          )
          .returning({ id: reports.id });
        return { ok: true, cases: cases.map((r) => r.id) };
      });
    },
    async permissionChanges() {
      return db().select().from(rolePermissions);
    },
    async savePermissions(role, settings) {
      await db().transaction(async (tx) => {
        for (const { permission, allowed } of settings) {
          await tx
            .delete(rolePermissions)
            .where(and(eq(rolePermissions.role, role), eq(rolePermissions.permission, permission)));
          if (allowed !== null) {
            await tx.insert(rolePermissions).values({ role, permission, allowed });
          }
        }
      });
    },
    async shifts(since) {
      const rows = await db()
        .select()
        .from(staffShifts)
        .where(gt(staffShifts.endsAt, since))
        .orderBy(asc(staffShifts.startsAt), asc(staffShifts.id));
      return rows.map(toShift);
    },
    async addShifts(staffId, shifts) {
      if (shifts.length === 0) return true;
      return db().transaction(async (tx) => {
        // Holds her row, so two admins planning her at once take turns.
        await tx.select({ id: staff.id }).from(staff).where(eq(staff.id, staffId)).for('update');
        const rows = await tx.select().from(staffShifts).where(eq(staffShifts.staffId, staffId));
        if (shiftsOverlap([...rows.map(toShift), ...shifts])) return false;
        await tx.insert(staffShifts).values(shifts.map(shiftRow));
        return true;
      });
    },
    async removeShift(id) {
      await db().delete(staffShifts).where(eq(staffShifts.id, id));
    },

    async caseHistory() {
      const rows = await db().select().from(caseEvents).orderBy(asc(caseEvents.id));
      const out = new Map<string, CaseEvent[]>();
      for (const r of rows) {
        const list = out.get(r.reportId) ?? [];
        list.push({
          at: iso(r.at),
          kind: r.kind as CaseEventKind,
          by: orNone(r.by),
          detail: orNone(r.detail),
        });
        out.set(r.reportId, list);
      }
      return out;
    },
    async addCaseEvents(reportId, events) {
      if (events.length === 0) return;
      await db().insert(caseEvents).values(caseEventRows(reportId, events));
    },
    async assignments() {
      const rows = await db()
        .select({ id: reports.id, to: reports.assignedTo })
        .from(reports)
        .where(isNotNull(reports.assignedTo));
      return new Map(rows.map((r) => [r.id, r.to!]));
    },
    async assign(reportId, staffId, from) {
      const rows = await db()
        .update(reports)
        .set({ assignedTo: staffId })
        .where(
          and(
            eq(reports.id, reportId),
            from === undefined ? isNull(reports.assignedTo) : eq(reports.assignedTo, from),
          ),
        )
        .returning({ id: reports.id });
      return rows.length > 0;
    },
    async incidents() {
      const rows = await db()
        .select({ id: reports.id })
        .from(reports)
        .where(eq(reports.incident, true));
      return new Set(rows.map((r) => r.id));
    },
    async markIncident(reportId) {
      await db().update(reports).set({ incident: true }).where(eq(reports.id, reportId));
    },

    async decisions(kind) {
      const rows = await db()
        .select()
        .from(accountDecisions)
        .where(eq(accountDecisions.kind, kind));
      return new Map(rows.map((r) => [r.memberId, toDecision(r)]));
    },
    async decision(kind, memberId) {
      const [row] = await db().select().from(accountDecisions).where(decisionWhere(kind, memberId));
      return row ? toDecision(row) : undefined;
    },
    async setDecision(kind, memberId, decision) {
      const row = decisionRow(kind, memberId, decision);
      await db()
        .insert(accountDecisions)
        .values(row)
        .onConflictDoUpdate({
          target: [accountDecisions.memberId, accountDecisions.kind],
          set: row,
        });
    },
    async endDecision(kind, memberId) {
      await db().delete(accountDecisions).where(decisionWhere(kind, memberId));
    },
    async changeStanding(memberId, to, change) {
      await db().transaction(async (tx) => {
        await tx.update(users).set({ standing: to }).where(eq(users.id, memberId));
        for (const kind of change.end ?? []) {
          await tx.delete(accountDecisions).where(decisionWhere(kind, memberId));
        }
        if (change.set) {
          const row = decisionRow(change.set.kind, memberId, change.set.decision);
          await tx
            .insert(accountDecisions)
            .values(row)
            .onConflictDoUpdate({
              target: [accountDecisions.memberId, accountDecisions.kind],
              set: row,
            });
        }
      });
    },
    async endedHolds(now) {
      const rows = await db()
        .select({ memberId: accountDecisions.memberId })
        .from(accountDecisions)
        .where(and(eq(accountDecisions.kind, 'hold'), lte(accountDecisions.until, now)));
      return rows.map((r) => r.memberId);
    },
    async warnings(memberId) {
      const rows = await db()
        .select({ text: warnings.text })
        .from(warnings)
        .where(eq(warnings.memberId, memberId))
        .orderBy(asc(warnings.id));
      return rows.map((r) => r.text);
    },
    async warn(memberId, text) {
      await db().insert(warnings).values({ memberId, text });
    },

    async idChecks() {
      const rows = await db().select().from(idChecks).orderBy(asc(idChecks.submittedAt));
      return rows.map(toIdCheck);
    },
    async saveIdCheck(check) {
      const row = idCheckRow(check);
      await db().insert(idChecks).values(row).onConflictDoUpdate({ target: idChecks.id, set: row });
    },
    async lookedAt(staffId, checkId, what) {
      const [row] = await db()
        .select({ at: idLooks.at })
        .from(idLooks)
        .where(
          and(eq(idLooks.staffId, staffId), eq(idLooks.checkId, checkId), eq(idLooks.what, what)),
        );
      return row?.at;
    },
    async look(staffId, checkId, what, at) {
      await db()
        .insert(idLooks)
        .values({ staffId, checkId, what, at })
        .onConflictDoUpdate({
          target: [idLooks.staffId, idLooks.checkId, idLooks.what],
          set: { at },
        });
    },

    async requests() {
      const rows = await db().select().from(staffRequests).orderBy(asc(staffRequests.at));
      return rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        memberId: orNone(r.memberId),
        reportId: orNone(r.reportId),
        reason: orNone(r.reason) as StaffRequest['reason'],
        note: r.note,
        by: r.by,
        at: iso(r.at),
        status: r.status,
        answeredBy: orNone(r.answeredBy),
        answeredAt: isoOrNone(r.answeredAt),
        answer: orNone(r.answer),
      }));
    },
    async saveRequest(q) {
      const row = {
        ...q,
        at: new Date(q.at),
        answeredAt: q.answeredAt ? new Date(q.answeredAt) : null,
      };
      await db()
        .insert(staffRequests)
        .values(row)
        .onConflictDoUpdate({ target: staffRequests.id, set: row });
    },

    async disputes() {
      const rows = await db().select().from(disputes).orderBy(asc(disputes.openedAt));
      return rows.map(toDispute);
    },
    async saveDispute(dispute) {
      const row = disputeRow(dispute);
      await db().insert(disputes).values(row).onConflictDoUpdate({ target: disputes.id, set: row });
    },

    async rules() {
      const [row] = await db().select().from(moderationRules).where(eq(moderationRules.id, 1));
      const never = await db().select().from(neverFlag).orderBy(asc(neverFlag.at));
      return {
        triggerWords: row?.triggerWords ?? [],
        neverFlag: never.map((n) => ({ phrase: n.phrase, by: n.by, at: iso(n.at) })),
        reviewAbove: (row?.reviewAbove ?? 0.7) as ModerationRules['reviewAbove'],
        pauseAbove: (row ? row.pauseAbove : 0.9) as ModerationRules['pauseAbove'],
      };
    },
    async saveRules(rules) {
      await db().transaction(async (tx) => {
        const row = {
          id: 1,
          triggerWords: rules.triggerWords,
          reviewAbove: rules.reviewAbove,
          pauseAbove: rules.pauseAbove,
        };
        await tx
          .insert(moderationRules)
          .values(row)
          .onConflictDoUpdate({ target: moderationRules.id, set: row });
        await tx.delete(neverFlag);
        if (rules.neverFlag.length > 0) {
          await tx
            .insert(neverFlag)
            .values(rules.neverFlag.map((n) => ({ ...n, at: new Date(n.at) })));
        }
      });
    },

    async notes(memberId) {
      const rows = await db()
        .select()
        .from(staffNotes)
        .where(eq(staffNotes.memberId, memberId))
        .orderBy(asc(staffNotes.id));
      return rows.map((r) => ({ memberId: r.memberId, by: r.by, at: iso(r.at), text: r.text }));
    },
    async addNote(note) {
      await db()
        .insert(staffNotes)
        .values({ ...note, at: new Date(note.at) });
    },

    async clearedFlags() {
      const rows = await db().select({ id: clearedFlags.messageId }).from(clearedFlags);
      return new Set(rows.map((r) => r.id));
    },
    async clearFlag(messageId, by) {
      await db().insert(clearedFlags).values({ messageId, by }).onConflictDoNothing();
    },
    async takenDown(kind) {
      const rows =
        kind === 'plan'
          ? await db()
              .select({
                id: takenDownPlans.planId,
                by: takenDownPlans.by,
                at: takenDownPlans.at,
                reason: takenDownPlans.reason,
              })
              .from(takenDownPlans)
          : await db()
              .select({
                id: takenDownEvents.eventId,
                by: takenDownEvents.by,
                at: takenDownEvents.at,
                reason: takenDownEvents.reason,
              })
              .from(takenDownEvents);
      return new Map(rows.map(({ id, at, ...rest }) => [id, { ...rest, at: iso(at) }]));
    },
    async takeDown(kind, id, takedown) {
      const set = { ...takedown, at: new Date(takedown.at) };
      if (kind === 'plan') {
        await db()
          .insert(takenDownPlans)
          .values({ planId: id, ...set })
          .onConflictDoUpdate({ target: takenDownPlans.planId, set });
      } else {
        await db()
          .insert(takenDownEvents)
          .values({ eventId: id, ...set })
          .onConflictDoUpdate({ target: takenDownEvents.eventId, set });
      }
    },
    async endTakedown(kind, id) {
      if (kind === 'plan') {
        await db().delete(takenDownPlans).where(eq(takenDownPlans.planId, id));
      } else {
        await db().delete(takenDownEvents).where(eq(takenDownEvents.eventId, id));
      }
    },

    async auditLog() {
      const rows = await db().select().from(auditLog).orderBy(asc(auditLog.at), asc(auditLog.id));
      return rows.map((r) => ({
        id: r.id,
        at: iso(r.at),
        staffId: r.staffId,
        action: r.action as AuditAction,
        about: r.about,
        reason: orNone(r.reason),
        ...(r.linkKind && r.linkId && { link: { kind: r.linkKind, id: r.linkId } }),
      }));
    },
    async appendAudit({ link, ...entry }) {
      await db()
        .insert(auditLog)
        .values({
          ...entry,
          at: new Date(entry.at),
          reason: entry.reason ?? null,
          linkKind: link?.kind ?? null,
          linkId: link?.id ?? null,
        })
        // A timed job retried writes its entry once (same id).
        .onConflictDoNothing({ target: auditLog.id });
    },

    async chatReadUntil(staffId, threadId) {
      const [row] = await db()
        .select({ until: chatReads.until })
        .from(chatReads)
        .where(and(eq(chatReads.staffId, staffId), eq(chatReads.threadId, threadId)));
      return row?.until;
    },
    async openChat(staffId, threadId, until) {
      await db()
        .insert(chatReads)
        .values({ staffId, threadId, until })
        .onConflictDoUpdate({ target: [chatReads.staffId, chatReads.threadId], set: { until } });
    },
  };
}
