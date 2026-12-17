'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import type { ReportCategory, ReportTarget } from '@/types/report';
import { mockLatency } from '../mock/latency';
import {
  appeal,
  appealDecision,
  fileReport,
  type AppealResult,
  type FileReportResult,
} from '../services/reports';
import { getCurrentMember } from '../services/session';

/** A report from any Report link. Who she is comes from the session, never the form. */
export async function fileReportAction(
  target: ReportTarget,
  category: ReportCategory,
  details: string,
  pictures: string[] = [],
): Promise<FileReportResult & { id?: string }> {
  await mockLatency();
  const result = await fileReport(
    await getCurrentMember(),
    target,
    category,
    details,
    new Date(),
    pictures,
  );
  revalidatePath(routes.myReports);
  return result;
}

export async function appealAction(text: string): Promise<AppealResult> {
  await mockLatency();
  const result = await appeal(await getCurrentMember(), text, new Date());
  if (result.ok) revalidatePath(routes.accountStanding);
  return result;
}

/** Her appeal against a rejected listing (host listing id) or event. */
export async function appealDecisionAction(
  about: 'listing' | 'event',
  subjectId: string,
  text: string,
): Promise<AppealResult> {
  await mockLatency();
  const result = await appealDecision(await getCurrentMember(), about, subjectId, text, new Date());
  if (result.ok) {
    revalidatePath(
      about === 'listing' ? routes.hostingListing(subjectId) : routes.event(subjectId),
    );
  }
  return result;
}
