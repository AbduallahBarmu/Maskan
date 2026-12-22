'use server';

import { revalidatePath } from 'next/cache';
import { routes } from '@/lib/routes';
import type { AppealSubject, ReportCategory, ReportTarget } from '@/types/report';
import {
  appeal,
  appealDecision,
  fileReport,
  startScreenshot,
  type AppealResult,
  type FileReportResult,
  type ScreenshotUpload,
} from '../services/reports';
import { getCurrentMember } from '../services/session';

/** A report from any Report link. Who she is comes from the session, never the form. */
export async function fileReportAction(
  target: ReportTarget,
  category: ReportCategory,
  details: string,
  pictures: string[] = [],
): Promise<FileReportResult & { id?: string }> {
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

/** Step 1 of a screenshot: where her browser sends it. It is kept when the report is sent. */
export async function startScreenshotAction(file: {
  type: string;
  size: number;
}): Promise<ScreenshotUpload> {
  return startScreenshot(await getCurrentMember(), {
    type: String(file.type),
    size: Number(file.size),
  });
}

export async function appealAction(text: string): Promise<AppealResult> {
  const result = await appeal(await getCurrentMember(), text, new Date());
  if (result.ok) revalidatePath(routes.accountStanding);
  return result;
}

/** Her appeal against a rejected listing (host listing id), event or plan, or a removed review. */
export async function appealDecisionAction(
  about: AppealSubject,
  subjectId: string,
  text: string,
): Promise<AppealResult> {
  const result = await appealDecision(await getCurrentMember(), about, subjectId, text, new Date());
  if (result.ok) {
    revalidatePath(
      about === 'listing'
        ? routes.hostingListing(subjectId)
        : about === 'event'
          ? routes.event(subjectId)
          : about === 'plan'
            ? routes.plan(subjectId)
            : routes.reviewAppeal(subjectId),
    );
  }
  return result;
}
