'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import type { PlanInput } from '@/types/plan';
import { mockLatency } from '../mock/latency';
import {
  answerJoin,
  askToJoin,
  cancelPlan,
  editPlan,
  leavePlan,
  postPlan,
  removeMember,
  setCohost,
  type EditResult,
  type PlanChange,
  type PostResult,
} from '../services/plans';
import { getActingMember, getCurrentMember } from '../services/session';

/** Each service checks she may act on the plan; the member is always read on the server. */

function refresh(id: string) {
  revalidatePath(routes.plans);
  revalidatePath(routes.plan(id));
  revalidatePath(routes.messages);
}

export async function postPlanAction(input: PlanInput): Promise<PostResult> {
  await mockLatency();
  const result = await postPlan(await getActingMember(), input, new Date());
  if (result.ok) refresh(result.id);
  return result;
}

export async function editPlanAction(id: string, input: PlanInput): Promise<EditResult> {
  await mockLatency();
  const result = await editPlan((await getActingMember()).id, id, input, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function askToJoinAction(id: string, message: string): Promise<PlanChange> {
  await mockLatency();
  const result = await askToJoin(await getActingMember(), id, message, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function answerJoinAction(
  id: string,
  memberId: string,
  answer: 'accept' | 'decline',
): Promise<PlanChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await answerJoin(me.id, id, memberId, answer, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function setCohostAction(
  id: string,
  memberId: string,
  cohost: boolean,
): Promise<PlanChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await setCohost(me.id, id, memberId, cohost);
  if (result.ok) refresh(id);
  return result;
}

export async function removeMemberAction(id: string, memberId: string): Promise<PlanChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await removeMember(me.id, id, memberId);
  if (result.ok) refresh(id);
  return result;
}

export async function leavePlanAction(id: string): Promise<PlanChange> {
  await mockLatency();
  const result = await leavePlan(await getCurrentMember(), id, new Date());
  if (result.ok) refresh(id);
  return result;
}

export async function cancelPlanAction(id: string): Promise<PlanChange> {
  await mockLatency();
  const me = await getCurrentMember();
  const result = await cancelPlan(me.id, id, new Date());
  if (result.ok) refresh(id);
  return result;
}
