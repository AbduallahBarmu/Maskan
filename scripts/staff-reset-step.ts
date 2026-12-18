/**
 * `npm run staff:reset-step -- --email <her sign-in email or phone>`
 *
 * For a staff member who lost the phone with her authenticator app: removes her second
 * step and ends her sessions, so at her next sign-in she adds Maskan to a new app. Run by
 * a supervisor. Uses DATABASE_URL, so it works on any environment the shell points at.
 */
import { loadEnvConfig } from '@next/env';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { isStaff } from '../src/lib/account-rules';
import { openDb } from '../src/server/db/connect';
import { sessions, staffSecondSteps } from '../src/server/db/schema';
import { databaseMemberStore } from '../src/server/store/members-db';

loadEnvConfig(process.cwd());

async function main() {
  const { values } = parseArgs({ options: { email: { type: 'string' } } });
  const contact = values.email?.trim();
  if (!contact) throw new Error('Usage: npm run staff:reset-step -- --email <email or phone>');

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local.');
  const { db, pool } = openDb(url, 1);
  try {
    const member = await databaseMemberStore(() => db).findByContact(contact);
    if (!member || member.deletedAt || !isStaff(member.roles)) {
      throw new Error(`No staff account signs in with ${contact}.`);
    }
    await db.transaction(async (tx) => {
      await tx.delete(staffSecondSteps).where(eq(staffSecondSteps.userId, member.id));
      await tx.delete(sessions).where(eq(sessions.userId, member.id));
    });
    console.info(
      `${member.firstName} sets up her authenticator app again at her next sign-in. ` +
        'Her open sessions are ended.',
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
