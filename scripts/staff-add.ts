/**
 * `npm run staff:add -- --email <her sign-in email or phone> --role moderator|supervisor
 *   --name "Elif S." --until 22:00`
 *
 * Puts a member on the staff list, or changes her role, and puts her on duty from now until
 * that time (an admin plans the other shifts on the Staff page). The staff list owns who is
 * staff: this also gives her account the matching role (supervisors are admins), in one
 * transaction. She must have signed up first. Uses DATABASE_URL, so it works on any
 * environment the shell points at.
 */
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { istanbulDay, istanbulTime, SHIFT_MAX_HOURS, shiftTimes } from '../src/lib/shift-rules';
import { openDb } from '../src/server/db/connect';
import { databaseAdminStore } from '../src/server/store/admin-db';
import { databaseMemberStore } from '../src/server/store/members-db';
import type { StaffRole } from '../src/types/admin';

loadEnvConfig(process.cwd());

const ROLES: StaffRole[] = ['moderator', 'supervisor'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      role: { type: 'string' },
      name: { type: 'string' },
      until: { type: 'string' },
    },
  });
  const contact = values.email?.trim();
  const role = values.role as StaffRole;
  const name = values.name?.trim();
  const until = values.until?.trim();
  if (!contact || !ROLES.includes(role) || !name || !until || !TIME.test(until)) {
    throw new Error(
      'Usage: npm run staff:add -- --email <email or phone> --role moderator|supervisor ' +
        '--name "Elif S." --until 22:00',
    );
  }

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local.');
  const { db, pool } = openDb(url, 1);
  try {
    const member = await databaseMemberStore(() => db).findByContact(contact);
    if (!member || member.deletedAt) {
      throw new Error(`No account signs in with ${contact}. She signs up first.`);
    }
    await databaseAdminStore(() => db).saveStaff({ id: member.id, name, role, dutyUntil: until });
    const now = new Date();
    const store = databaseAdminStore(() => db);
    const { end } = shiftTimes(istanbulDay(now), istanbulTime(now), until);
    const long = Date.parse(end) - now.getTime() > SHIFT_MAX_HOURS * 3_600_000;
    const added =
      !long &&
      (await store.addShifts(member.id, [
        {
          id: `shift-${randomUUID()}`,
          staffId: member.id,
          start: now.toISOString(),
          end,
          addedBy: 'system',
        },
      ]));
    console.log(`${name} is on the staff list as a ${role}.`);
    console.log(
      added
        ? `On duty until ${until}, Istanbul time.`
        : 'No shift was added: she has one already, or it would be over 12 hours. See the Staff page.',
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
