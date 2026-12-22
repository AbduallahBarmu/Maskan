'use server';

import { checkSecondStep, type SecondStepCheck } from '../services/staff-check';
import { audit } from '../services/admin/core';
import { getSessionId, getStaffSignedIn } from '../services/session';

/** The staff second step: her authenticator code for this session. */
export async function checkSecondStepAction(code: string): Promise<SecondStepCheck> {
  const staff = await getStaffSignedIn();
  const sessionId = await getSessionId();
  if (!staff || !sessionId) throw new Error('No staff member is signed in.');
  const now = new Date();
  const result = await checkSecondStep(staff.member.id, sessionId, String(code), now);
  if (result.ok) await audit(staff.member.id, 'signedIn', 'Console', undefined, now);
  return result;
}
