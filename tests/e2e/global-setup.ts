import { mkdirSync, writeFileSync } from 'node:fs';
import { makeSignature } from 'better-auth/crypto';
import { openDb, resetDb } from '../../src/server/db/connect';
import * as t from '../../src/server/db/schema';
import { seed } from '../../src/server/db/seed';
import { isStaff } from '../../src/lib/account-rules';
import { members } from '../../src/server/db/sample/members';
import { accounts } from './support/accounts';
import { seal } from '../../src/server/auth/secret-box';
import { AUTH_DIR, E2E_ADMIN_TOTP_KEY, e2eEnv } from './support/env';

/**
 * A fresh test database for every run, with the sample data, and a real signed-in session
 * for every sample member: tests start signed in without typing a password.
 * One seed per run is also shared with every worker, so runs against a reused local
 * server pick dates that earlier runs did not (see support/dates.ts).
 */
export default async function globalSetup() {
  process.env.E2E_RUN_SEED ??= String(Math.floor(Math.random() * 6));

  const { db, pool } = openDb(e2eEnv.DATABASE_URL, 1);
  try {
    await resetDb(db);
    await seed(db);
    const cookies: Record<string, string> = {};
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    /** A session and its signed cookie value; staff sessions start with the second step done. */
    async function session(userId: string, opts: { checked: boolean; startedAt?: Date }) {
      const token = crypto.randomUUID().replaceAll('-', '');
      const [row] = await db
        .insert(t.sessions)
        .values({ token, userId, expiresAt, createdAt: opts.startedAt ?? new Date() })
        .returning({ id: t.sessions.id });
      if (opts.checked)
        await db.insert(t.sessionChecks).values({ sessionId: row.id, at: new Date() });
      // As Better Auth signs it: the token, a dot, then its HMAC-SHA256 signature.
      const signature = await makeSignature(token, e2eEnv.BETTER_AUTH_SECRET);
      return encodeURIComponent(`${token}.${signature}`);
    }
    for (const member of members.filter((m) => !m.deletedAt)) {
      cookies[member.id] = await session(member.id, { checked: isStaff(member.roles) });
    }
    // The Admin account's authenticator is set up with a known test key (roles.spec.ts);
    // the Moderator sets hers up in admin.spec.ts.
    await db.insert(t.staffSecondSteps).values({
      userId: 'staff-admin',
      secret: seal(E2E_ADMIN_TOTP_KEY, e2eEnv.BETTER_AUTH_SECRET),
      confirmedAt: new Date(),
    });
    // For the second-step tests (admin.spec.ts): a staff session before its check, and one
    // started 13 hours ago.
    cookies['staff-moderator:unchecked'] = await session('staff-moderator', { checked: false });
    // Never checked by any test: private files stay closed to it (exit-check.spec.ts).
    cookies['staff-admin:unchecked'] = await session('staff-admin', { checked: false });
    cookies['staff-admin:expired'] = await session('staff-admin', {
      checked: true,
      startedAt: new Date(Date.now() - 13 * 3_600_000),
    });
    mkdirSync(AUTH_DIR, { recursive: true });
    writeFileSync(`${AUTH_DIR}/cookies.json`, JSON.stringify(cookies));
    for (const [name, memberId] of Object.entries(accounts)) {
      writeFileSync(
        `${AUTH_DIR}/${name}.json`,
        JSON.stringify({ cookies: [sessionCookie(cookies[memberId])], origins: [] }),
      );
    }
  } finally {
    await pool.end();
  }
}

function sessionCookie(value: string) {
  return {
    name: 'maskan.session_token',
    value,
    domain: 'localhost',
    path: '/',
    expires: -1,
    httpOnly: true,
    secure: false,
    sameSite: 'Lax' as const,
  };
}
