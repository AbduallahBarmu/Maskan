import { asc, eq, inArray, or, type SQL } from 'drizzle-orm';
import type { PlanMember, TravelPlan } from '@/types/plan';
import type { Db } from '../db/connect';
import { planMembers, travelPlans } from '../db/schema';
import type { PlanStore } from './plans';

type PlanRow = typeof travelPlans.$inferSelect;
type MemberRow = typeof planMembers.$inferSelect;

/** Travel plans in `travel_plans`, the women in each in `plan_members`. */
export function databasePlanStore(db: () => Db): PlanStore {
  async function read(where?: SQL): Promise<TravelPlan[]> {
    const rows = await db()
      .select()
      .from(travelPlans)
      .where(where)
      .orderBy(asc(travelPlans.createdAt), asc(travelPlans.id));
    if (rows.length === 0) return [];
    const members = await db()
      .select()
      .from(planMembers)
      .where(
        inArray(
          planMembers.planId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(planMembers.position));
    return rows.map((r) =>
      toPlan(
        r,
        members.filter((m) => m.planId === r.id),
      ),
    );
  }

  return {
    all: () => read(),
    async get(id) {
      return (await read(eq(travelPlans.id, id)))[0];
    },
    forMember(memberId) {
      const joined = db()
        .select({ id: planMembers.planId })
        .from(planMembers)
        .where(eq(planMembers.memberId, memberId));
      return read(or(eq(travelPlans.posterId, memberId), inArray(travelPlans.id, joined)));
    },
    async insert(plan) {
      await db().transaction(async (tx) => {
        await tx.insert(travelPlans).values(toRow(plan));
        if (plan.members.length > 0) {
          await tx.insert(planMembers).values(plan.members.map((m, i) => toMemberRow(plan, m, i)));
        }
      });
    },
    async save(plan) {
      await db().transaction(async (tx) => {
        const { id, ...fields } = toRow(plan);
        await tx.update(travelPlans).set(fields).where(eq(travelPlans.id, id));
        await tx.delete(planMembers).where(eq(planMembers.planId, id));
        if (plan.members.length > 0) {
          await tx.insert(planMembers).values(plan.members.map((m, i) => toMemberRow(plan, m, i)));
        }
      });
    },
  };
}

function toRow(plan: TravelPlan) {
  return {
    id: plan.id,
    posterId: plan.posterId,
    route: plan.route,
    startDate: plan.startDate,
    endDate: plan.endDate,
    purpose: plan.purpose,
    transport: plan.transport,
    companions: plan.companions,
    meetups: plan.meetups,
    description: plan.description,
    visibility: plan.visibility,
    places: plan.places,
    cancelled: plan.cancelled ?? false,
    state: plan.state,
    rejectionReason: plan.rejectionReason ?? null,
    rejectedBy: plan.rejectedBy ?? null,
    createdAt: new Date(plan.createdAt),
  };
}

function toMemberRow(plan: TravelPlan, m: PlanMember, position: number) {
  return {
    planId: plan.id,
    memberId: m.memberId,
    status: m.status,
    role: m.role,
    message: m.message,
    requestedAt: new Date(m.requestedAt),
    position,
  };
}

function toPlan(row: PlanRow, members: MemberRow[]): TravelPlan {
  return {
    id: row.id,
    posterId: row.posterId,
    route: row.route,
    startDate: row.startDate,
    endDate: row.endDate,
    purpose: row.purpose,
    transport: row.transport,
    companions: row.companions,
    meetups: row.meetups,
    description: row.description,
    visibility: row.visibility,
    places: row.places,
    ...(row.cancelled ? { cancelled: true } : {}),
    state: row.state,
    ...(row.rejectionReason ? { rejectionReason: row.rejectionReason } : {}),
    ...(row.rejectedBy ? { rejectedBy: row.rejectedBy } : {}),
    members: members.map((m) => ({
      memberId: m.memberId,
      status: m.status,
      role: m.role,
      message: m.message,
      requestedAt: m.requestedAt.toISOString(),
    })),
    createdAt: row.createdAt.toISOString(),
  };
}
