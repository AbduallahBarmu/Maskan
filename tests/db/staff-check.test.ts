import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDb } from '@/server/db/connect';
import * as t from '@/server/db/schema';
import { seed } from '@/server/db/seed';
import { totpCode, totpStep } from '@/lib/totp';
import { checkSecondStep, secondStepFor, sessionChecked } from '@/server/services/staff-check';
import { openTestDb } from './support';

const { db, pool } = openTestDb();
const now = new Date('2026-12-18T09:00:10Z');
const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);

async function newSession(userId: string): Promise<string> {
  const [row] = await db
    .insert(t.sessions)
    .values({ token: crypto.randomUUID(), userId, expiresAt: later(86_400) })
    .returning({ id: t.sessions.id });
  return row.id;
}

beforeAll(async () => {
  await resetDb(db);
  await seed(db);
});
afterAll(() => pool.end());

describe('the staff second step', () => {
  it('shows the same key until her first code confirms it, and keeps it encrypted', async () => {
    const first = await secondStepFor('staff-moderator');
    if (first.kind !== 'setup') throw new Error('expected setup');
    expect(await secondStepFor('staff-moderator')).toEqual(first);
    const [row] = await db.select().from(t.staffSecondSteps);
    expect(row.secret).not.toContain(first.secret);

    const session = await newSession('staff-moderator');
    expect(await sessionChecked(session)).toBe(false);
    const code = totpCode(first.secret, totpStep(now));
    expect(await checkSecondStep('staff-moderator', session, code, now)).toEqual({ ok: true });
    expect(await sessionChecked(session)).toBe(true);
    expect(await secondStepFor('staff-moderator')).toEqual({ kind: 'code' });

    // The same code cannot open a second session.
    const other = await newSession('staff-moderator');
    expect(await checkSecondStep('staff-moderator', other, code, later(5))).toMatchObject({
      ok: false,
      error: 'wrong',
    });
    expect(
      await checkSecondStep(
        'staff-moderator',
        other,
        totpCode(first.secret, totpStep(later(30))),
        later(30),
      ),
    ).toEqual({ ok: true });
  });

  it('locks for 15 minutes after five wrong codes', async () => {
    const step = await secondStepFor('staff-admin');
    if (step.kind !== 'setup') throw new Error('expected setup');
    const session = await newSession('staff-admin');
    for (let left = 4; left >= 1; left--) {
      expect(await checkSecondStep('staff-admin', session, '000000', now)).toEqual({
        ok: false,
        error: 'wrong',
        triesLeft: left,
      });
    }
    expect(await checkSecondStep('staff-admin', session, '000000', now)).toMatchObject({
      ok: false,
      error: 'locked',
    });
    // Even the right code waits for the lock to end.
    const right = (at: Date) => totpCode(step.secret, totpStep(at));
    expect(
      await checkSecondStep('staff-admin', session, right(later(60)), later(60)),
    ).toMatchObject({
      ok: false,
      error: 'locked',
    });
    expect(await checkSecondStep('staff-admin', session, right(later(901)), later(901))).toEqual({
      ok: true,
    });
  });
});
