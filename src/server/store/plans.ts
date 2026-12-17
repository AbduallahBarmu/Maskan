import type { TravelPlan } from '@/types/plan';
import { getDb } from '../db/client';
import { databasePlanStore } from './plans-db';

/**
 * Travel plans, each with the women who asked to join. A service reads a plan, changes
 * it and saves it whole: the plan and its members are written together.
 */
export interface PlanStore {
  /** Every plan, cancelled and past ones too, oldest first. */
  all(): Promise<TravelPlan[]>;
  get(id: string): Promise<TravelPlan | undefined>;
  /** Plans she posted or asked to join, in any state. */
  forMember(memberId: string): Promise<TravelPlan[]>;
  insert(plan: TravelPlan): Promise<void>;
  /** Writes the plan and its members as they are now. */
  save(plan: TravelPlan): Promise<void>;
}

let current: PlanStore | undefined;

export function planStore(): PlanStore {
  current ??= databasePlanStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setPlanStore(store: PlanStore): void {
  current = store;
}

const involves = (plan: TravelPlan, memberId: string) =>
  plan.posterId === memberId || plan.members.some((m) => m.memberId === memberId);

/** Plans in memory: the unit tests' store, and the shape both agree on. */
export function memoryPlanStore(list: TravelPlan[]): PlanStore {
  return {
    async all() {
      return list;
    },
    async get(id) {
      return list.find((p) => p.id === id);
    },
    async forMember(memberId) {
      return list.filter((p) => involves(p, memberId));
    },
    async insert(plan) {
      list.push(plan);
    },
    async save(plan) {
      const i = list.findIndex((p) => p.id === plan.id);
      if (i >= 0) list[i] = plan;
    },
  };
}
