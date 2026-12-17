import { mkdirSync, writeFileSync } from 'node:fs';
import { makeSignature } from 'better-auth/crypto';
import { openDb, resetDb } from '../../src/server/db/connect';
import * as t from '../../src/server/db/schema';
import { seed } from '../../src/server/db/seed';
import { members } from '../../src/server/db/sample/members';
import { accounts } from './support/accounts';
import { AUTH_DIR, e2eEnv } from './support/env';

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
    for (const member of members.filter((m) => !m.deletedAt)) {
      const token = crypto.randomUUID().replaceAll('-', '');
      await db.insert(t.sessions).values({ token, userId: member.id, expiresAt });
      // As Better Auth signs it: the token, a dot, then its HMAC-SHA256 signature.
      const signature = await makeSignature(token, e2eEnv.BETTER_AUTH_SECRET);
      cookies[member.id] = encodeURIComponent(`${token}.${signature}`);
    }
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
