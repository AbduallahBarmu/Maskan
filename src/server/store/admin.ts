import type {
  AccountDecision,
  AdminNote,
  AuditEntry,
  CaseEvent,
  Dispute,
  IdCheck,
  ModerationRules,
  PostKind,
  Shift,
  StaffMember,
  StaffRequest,
  Takedown,
} from '@/types/admin';
import { accountRoleOf } from '@/lib/admin-rules';
import type { Permission, PermissionChange, PermissionRole } from '@/lib/role-permissions';
import { shiftsOverlap } from '@/lib/shift-rules';
import type { Standing } from '@/types/report';
import { getDb } from '../db/client';
import { databaseAdminStore } from './admin-db';
import { memberStore } from './members';
import { reportStore } from './reports';

export type DecisionKind = 'hold' | 'ban';

export type StaffRemoval =
  | { ok: true; /** The open reports she was working on. */ cases: string[] }
  | { ok: false; reason: 'notFound' | 'lastOwner' };

/** What else changes with her standing: records ended, and one record set. */
export interface StandingChange {
  end?: DecisionKind[];
  set?: { kind: DecisionKind; decision: AccountDecision };
}

/**
 * The admin console's own records (Stage 1.8): staff, case histories, holds and bans,
 * ID checks, disputes, moderation rules, notes and the audit log. The app uses the
 * database (./admin-db.ts); unit tests keep the sample records in memory.
 */
export interface AdminStore {
  /** Who is on the staff now. */
  staff(): Promise<StaffMember[]>;
  /** Everyone who is or was on the staff, for the names on old decisions. */
  everyStaff(): Promise<StaffMember[]>;
  /**
   * Adds her to the staff list, or changes her role and shift, and gives her account the
   * matching role, in one transaction: the staff list owns who is staff and with what role.
   * False, and nothing changes, when it would leave Maskan without an owner.
   */
  saveStaff(member: StaffMember): Promise<boolean>;
  /**
   * Takes her off the staff in one transaction: her role, sessions, second step and shifts
   * go, and her open cases belong to nobody again. Her name stays on what she decided.
   */
  removeStaff(id: string, now: Date): Promise<StaffRemoval>;

  /** The permissions an owner changed; all others are as recommended. */
  permissionChanges(): Promise<PermissionChange[]>;
  /** Sets a role's permissions; null puts one back to the recommended setting. */
  savePermissions(
    role: PermissionRole,
    settings: Array<{ permission: Permission; allowed: boolean | null }>,
  ): Promise<void>;

  /** Shifts that end after `since`, earliest first. */
  shifts(since: Date): Promise<Shift[]>;
  /** Adds them all, or none (false) when one overlaps another of the same person. */
  addShifts(staffId: string, shifts: Shift[]): Promise<boolean>;
  removeShift(id: string): Promise<void>;

  /** Every report's action chain, by report id. A report with none starts at "received". */
  caseHistory(): Promise<Map<string, CaseEvent[]>>;
  addCaseEvents(reportId: string, events: CaseEvent[]): Promise<void>;
  /** Who works each report, by report id. */
  assignments(): Promise<Map<string, string>>;
  /**
   * Gives a report to `staffId` (null: to nobody). False when it is no longer with `from`:
   * two people who take the same case at once cannot both get it.
   */
  assign(reportId: string, staffId: string | null, from: string | undefined): Promise<boolean>;
  /** Reports marked a safety incident. */
  incidents(): Promise<Set<string>>;
  markIncident(reportId: string): Promise<void>;

  /** Holds or bans in force, by member id. */
  decisions(kind: DecisionKind): Promise<Map<string, AccountDecision>>;
  decision(kind: DecisionKind, memberId: string): Promise<AccountDecision | undefined>;
  setDecision(kind: DecisionKind, memberId: string, decision: AccountDecision): Promise<void>;
  endDecision(kind: DecisionKind, memberId: string): Promise<void>;
  /**
   * Her standing and its hold or ban record change together, in one transaction, so the
   * two never disagree. Every hold, lift, ban and unban goes through here.
   */
  changeStanding(memberId: string, standing: Standing, change: StandingChange): Promise<void>;
  /** Holds whose end date has passed, still in force: the upkeep job lifts them. */
  endedHolds(now: Date): Promise<string[]>;
  warnings(memberId: string): Promise<string[]>;
  warn(memberId: string, text: string): Promise<void>;

  idChecks(): Promise<IdCheck[]>;
  saveIdCheck(check: IdCheck): Promise<void>;
  /** When this staff member last chose to see this check's photo (logged). */
  lookedAt(staffId: string, checkId: string, what: 'id' | 'selfie'): Promise<Date | undefined>;
  look(staffId: string, checkId: string, what: 'id' | 'selfie', at: Date): Promise<void>;

  /** What moderators asked an admin, oldest first. */
  requests(): Promise<StaffRequest[]>;
  saveRequest(request: StaffRequest): Promise<void>;

  disputes(): Promise<Dispute[]>;
  saveDispute(dispute: Dispute): Promise<void>;

  rules(): Promise<ModerationRules>;
  saveRules(rules: ModerationRules): Promise<void>;

  notes(memberId: string): Promise<AdminNote[]>;
  addNote(note: AdminNote): Promise<void>;

  clearedFlags(): Promise<Set<string>>;
  clearFlag(messageId: string, by: string): Promise<void>;
  /** The trips or events staff took down, by id. */
  takenDown(kind: PostKind): Promise<Map<string, Takedown>>;
  takeDown(kind: PostKind, id: string, takedown: Takedown): Promise<void>;
  /** Restored: the takedown is over. */
  endTakedown(kind: PostKind, id: string): Promise<void>;

  /** Every entry, oldest first. */
  auditLog(): Promise<AuditEntry[]>;
  /** Adds an entry. Nothing can change or remove one. */
  appendAudit(entry: AuditEntry): Promise<void>;

  /** When this staff member's logged read of a chat ends; none if she has not opened it. */
  chatReadUntil(staffId: string, threadId: string): Promise<Date | undefined>;
  openChat(staffId: string, threadId: string, until: Date): Promise<void>;
}

let current: AdminStore | undefined;

export function adminStore(): AdminStore {
  current ??= databaseAdminStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setAdminStore(store: AdminStore): void {
  current = store;
}

/** The admin records in memory, as the sample data gives them. */
export interface AdminRecords {
  staff: StaffMember[];
  shifts: Shift[];
  caseHistory: Record<string, CaseEvent[]>;
  assignments: Record<string, string>;
  incidents: string[];
  holds: Record<string, AccountDecision>;
  bans: Record<string, AccountDecision>;
  warnings: Record<string, string[]>;
  idChecks: IdCheck[];
  disputes: Dispute[];
  rules: ModerationRules;
  notes: AdminNote[];
  clearedFlags: string[];
  auditLog: AuditEntry[];
}

/** The admin records in memory: the unit tests' store, and the shape both agree on. */
export function memoryAdminStore(records: AdminRecords): AdminStore {
  const r = structuredClone(records);
  const looks = new Map<string, Date>();
  const requests: StaffRequest[] = [];
  const reads = new Map<string, Date>();
  let permissions: PermissionChange[] = [];
  const takedowns: Record<PostKind, Map<string, Takedown>> = { plan: new Map(), event: new Map() };
  const pick = (kind: DecisionKind) => (kind === 'hold' ? r.holds : r.bans);
  const lastOwner = (id: string) => {
    const owners = r.staff.filter((s) => s.role === 'owner' && !s.leftAt);
    return owners.length === 1 && owners[0].id === id;
  };
  return {
    async staff() {
      return r.staff.filter((s) => !s.leftAt);
    },
    async everyStaff() {
      return r.staff;
    },
    async saveStaff(member) {
      const found = await memberStore().get(member.id);
      if (!found) throw new Error(`No account ${member.id}`);
      if (member.role !== 'owner' && lastOwner(member.id)) return false;
      const roles = found.roles.filter((role) => role !== 'admin' && role !== 'moderator');
      await memberStore().update(member.id, {
        roles: [...roles, accountRoleOf(member.role)],
      });
      const i = r.staff.findIndex((s) => s.id === member.id);
      if (i >= 0) r.staff[i] = member;
      else r.staff.push(member);
      return true;
    },
    async removeStaff(id, now) {
      const person = r.staff.find((s) => s.id === id && !s.leftAt);
      if (!person) return { ok: false, reason: 'notFound' };
      if (lastOwner(id)) return { ok: false, reason: 'lastOwner' };
      person.leftAt = now.toISOString();
      const account = await memberStore().get(id);
      if (account) {
        await memberStore().update(id, {
          roles: account.roles.filter((role) => role !== 'admin' && role !== 'moderator'),
        });
      }
      r.shifts = r.shifts.filter((s) => s.staffId !== id || Date.parse(s.end) <= now.getTime());
      const cases: string[] = [];
      for (const report of await reportStore().all()) {
        const live = report.status === 'open' || report.status === 'investigating';
        if (!live || r.assignments[report.id] !== id) continue;
        delete r.assignments[report.id];
        cases.push(report.id);
      }
      return { ok: true, cases };
    },
    async permissionChanges() {
      return [...permissions];
    },
    async savePermissions(role, settings) {
      for (const { permission, allowed } of settings) {
        permissions = permissions.filter((c) => c.role !== role || c.permission !== permission);
        if (allowed !== null) permissions.push({ role, permission, allowed });
      }
    },
    async shifts(since) {
      return r.shifts
        .filter((s) => Date.parse(s.end) > since.getTime())
        .sort((a, b) => a.start.localeCompare(b.start));
    },
    async addShifts(staffId, shifts) {
      const all = [...r.shifts.filter((s) => s.staffId === staffId), ...shifts];
      if (shiftsOverlap(all)) return false;
      r.shifts.push(...shifts);
      return true;
    },
    async removeShift(id) {
      r.shifts = r.shifts.filter((s) => s.id !== id);
    },
    async caseHistory() {
      return new Map(Object.entries(r.caseHistory));
    },
    async addCaseEvents(reportId, events) {
      r.caseHistory[reportId] = [...(r.caseHistory[reportId] ?? []), ...events];
    },
    async assignments() {
      return new Map(Object.entries(r.assignments));
    },
    async assign(reportId, staffId, from) {
      if (r.assignments[reportId] !== from) return false;
      if (staffId) r.assignments[reportId] = staffId;
      else delete r.assignments[reportId];
      return true;
    },
    async incidents() {
      return new Set(r.incidents);
    },
    async markIncident(reportId) {
      if (!r.incidents.includes(reportId)) r.incidents.push(reportId);
    },
    async decisions(kind) {
      return new Map(Object.entries(pick(kind)));
    },
    async decision(kind, memberId) {
      return pick(kind)[memberId];
    },
    async setDecision(kind, memberId, decision) {
      pick(kind)[memberId] = decision;
    },
    async endDecision(kind, memberId) {
      delete pick(kind)[memberId];
    },
    async changeStanding(memberId, standing, change) {
      await memberStore().update(memberId, { standing });
      for (const kind of change.end ?? []) delete pick(kind)[memberId];
      if (change.set) pick(change.set.kind)[memberId] = change.set.decision;
    },
    async endedHolds(now) {
      return Object.entries(r.holds)
        .filter(([, d]) => d.until !== undefined && Date.parse(d.until) <= now.getTime())
        .map(([memberId]) => memberId);
    },
    async warnings(memberId) {
      return r.warnings[memberId] ?? [];
    },
    async warn(memberId, text) {
      r.warnings[memberId] = [...(r.warnings[memberId] ?? []), text];
    },
    async idChecks() {
      return r.idChecks;
    },
    async saveIdCheck(check) {
      const i = r.idChecks.findIndex((c) => c.id === check.id);
      if (i >= 0) r.idChecks[i] = check;
      else r.idChecks.push(check);
    },
    async lookedAt(staffId, checkId, what) {
      return looks.get(`${staffId}:${checkId}:${what}`);
    },
    async look(staffId, checkId, what, at) {
      looks.set(`${staffId}:${checkId}:${what}`, at);
    },
    async requests() {
      return structuredClone(requests);
    },
    async saveRequest(request) {
      const i = requests.findIndex((q) => q.id === request.id);
      if (i >= 0) requests[i] = request;
      else requests.push(request);
    },
    async disputes() {
      return r.disputes;
    },
    async saveDispute(dispute) {
      const i = r.disputes.findIndex((d) => d.id === dispute.id);
      if (i >= 0) r.disputes[i] = dispute;
      else r.disputes.push(dispute);
    },
    async rules() {
      return r.rules;
    },
    async saveRules(rules) {
      r.rules = rules;
    },
    async notes(memberId) {
      return r.notes.filter((n) => n.memberId === memberId);
    },
    async addNote(note) {
      r.notes.push(note);
    },
    async clearedFlags() {
      return new Set(r.clearedFlags);
    },
    async clearFlag(messageId) {
      if (!r.clearedFlags.includes(messageId)) r.clearedFlags.push(messageId);
    },
    async takenDown(kind) {
      return new Map(takedowns[kind]);
    },
    async takeDown(kind, id, takedown) {
      takedowns[kind].set(id, takedown);
    },
    async endTakedown(kind, id) {
      takedowns[kind].delete(id);
    },
    async auditLog() {
      return [...r.auditLog];
    },
    async appendAudit(entry) {
      if (!r.auditLog.some((e) => e.id === entry.id)) r.auditLog.push(entry);
    },
    async chatReadUntil(staffId, threadId) {
      return reads.get(`${staffId}:${threadId}`);
    },
    async openChat(staffId, threadId, until) {
      reads.set(`${staffId}:${threadId}`, until);
    },
  };
}
