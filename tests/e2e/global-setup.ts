/**
 * One seed per run, shared with every worker through the environment, so runs against
 * a reused local server pick dates that earlier runs did not (see support/dates.ts).
 */
export default function globalSetup() {
  process.env.E2E_RUN_SEED ??= String(Math.floor(Math.random() * 6));
}
