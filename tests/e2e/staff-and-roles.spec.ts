import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { openDb } from '../../src/server/db/connect';
import * as schema from '../../src/server/db/schema';
import { e2eEnv } from './support/env';
import { signedInAs, switchTo } from './support/session';

// Who works in the console and what each role may do. Signed in as Nadia, the Owner test
// account; Mariam is the Admin and Elif the Moderator.
test.use({ storageState: signedInAs('owner') });

const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

test('only an owner opens Roles and downloads the audit log', async ({ page }) => {
  const roles = page
    .getByRole('navigation', { name: 'Admin' })
    .getByRole('link', { name: 'Roles', exact: true });
  await page.goto('/admin');
  await expect(roles).toHaveCount(1);
  await page.goto('/admin/audit');
  await expect(page.getByRole('button', { name: /^Download/ })).toBeVisible();

  for (const account of ['admin', 'moderator'] as const) {
    await switchTo(page.context(), account);
    await page.goto('/admin');
    await expect(roles).toHaveCount(0);
    await page.goto('/admin/roles');
    await expect(page.getByRole('heading', { name: /not found|find/i })).toBeVisible();
    await expect(page.getByRole('switch')).toHaveCount(0);
    const file = await page.request.post('/api/audit', { headers: { origin: page.url() } });
    expect(file.status(), account).toBe(404);
  }
  await switchTo(page.context(), 'admin');
  await page.goto('/admin/audit');
  await expect(page.getByRole('heading', { name: 'Audit log', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);
});

test('an owner turns a permission off and on again', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/roles?role=organizer');
  // No test account is only an organizer, so this reaches nobody else.
  const review = page.getByRole('switch', { name: /^Write a review/ });
  const changes = page.getByRole('form', { name: 'Your changes' });
  await expect(review).toBeChecked();
  await expect(changes.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await expect(page.getByText('Report someone')).toBeVisible();

  await review.uncheck();
  await expect(changes.getByText('Turn off: Write a review')).toBeVisible();
  await changes.getByRole('button', { name: 'Undo my changes' }).click();
  await expect(review).toBeChecked();

  await review.uncheck();
  await changes.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/^Saved\. It applies to every Organizer/)).toBeVisible();
  await expect(review).not.toBeChecked();
  await expect(page.getByText('Recommended: on')).toBeVisible();

  await review.check();
  await changes.getByRole('button', { name: 'Save changes' }).click();
  await expect(review).toBeChecked();
  await expect(page.getByText('Recommended: on')).toHaveCount(0);
  // The button goes once the save is done; leaving earlier would cancel it.
  await expect(changes.getByRole('button', { name: 'Save changes' })).toHaveCount(0);

  await page.goto('/admin/audit?action=permissionsChanged');
  await expect(page.getByText('Write a review: on → off')).toBeVisible();
  await expect(page.getByText('Write a review: off → on')).toBeVisible();
});

test('an owner adds, changes and removes staff', async ({ page }, info) => {
  desktopOnly(info.project.name);
  const { db, pool } = openDb(e2eEnv.DATABASE_URL, 1);
  try {
    const [noor] = await db.select().from(schema.users).where(eq(schema.users.id, 'member-noor'));
    await db
      .insert(schema.users)
      .values({ ...noor, id: 'member-new-staff', email: 'new.staff@maskan.com', phone: null });
    const [profile] = await db
      .select()
      .from(schema.profiles)
      .where(eq(schema.profiles.userId, 'member-noor'));
    await db.insert(schema.profiles).values({ ...profile, userId: 'member-new-staff' });
  } finally {
    await pool.end();
  }
  await page.goto('/admin/staff');
  const form = page.getByRole('form', { name: 'Add someone to the staff' });
  await form.getByLabel('Her sign-in email or phone').fill('maryam@maskan.com');
  await form.getByLabel(/^Name/).fill('Maryam H.');
  await form.getByRole('button', { name: 'Add to the staff' }).click();
  await expect(form.getByText(/^She still has a stay, listing/)).toBeVisible();

  await form.getByLabel('Her sign-in email or phone').fill('new.staff@maskan.com');
  await form.getByLabel(/^Name/).fill('Test S.');
  await form.getByRole('button', { name: 'Add to the staff' }).click();
  await expect(form.getByText(/^Added\. She sets up her authenticator/)).toBeVisible();

  // An admin may change moderators only.
  await switchTo(page.context(), 'admin');
  await page.reload();
  await expect(page.getByText('Change Test S.')).toBeVisible();
  await expect(page.getByText('Change Nadia K.')).toHaveCount(0);
  await expect(form.getByLabel('Role').getByRole('option')).toHaveText(['Moderator']);

  await switchTo(page.context(), 'owner');
  await page.reload();
  const person = page.getByRole('region', { name: 'Test S.' });
  await person.getByText('Change Test S.').click();
  await person.getByRole('combobox', { name: 'Role' }).selectOption('supervisor');
  await person.getByRole('button', { name: 'Save role' }).click();
  await expect(person.getByText(/^Role changed/)).toBeVisible();

  await person.getByRole('button', { name: 'Remove from the staff' }).click();
  await person.getByRole('button', { name: 'Yes, remove Test S.' }).click();
  await expect(page.getByText('She is off the staff and signed out.')).toBeVisible();
  await expect(person).toHaveCount(0);

  await page.goto('/admin/audit?about=Test+S.');
  await expect(page.getByText('Moderator → Admin')).toBeVisible();
  await expect(
    page.getByRole('table').getByText('Removed from the staff', { exact: true }),
  ).toBeVisible();
});

test('the audit log filters by action and day, links to the page, and downloads', async ({
  page,
}, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/users/member-hatice');
  await expect(page.getByRole('heading', { name: 'Hatice', level: 1 })).toBeVisible();

  await page.goto('/admin/audit');
  await page.getByLabel('Action').selectOption({ label: "Opened a member's record" });
  await page.getByLabel('Case or user').fill('Hatice');
  await page.getByLabel('From').fill('2020-01-01');
  await page.getByLabel('To', { exact: true }).fill('2020-01-02');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page.getByText('No entries match.')).toBeVisible();
  await page.getByLabel('To', { exact: true }).fill('2100-01-01');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  const link = page.getByRole('table').getByRole('link', { name: 'Hatice' }).first();
  await expect(link).toHaveAttribute('href', '/admin/users/member-hatice');

  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Download \d+ entr/ }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toMatch(/^maskan-audit-\d{4}-\d{2}-\d{2}\.csv$/);
  const lines = readFileSync(await download.path(), 'utf8')
    .trim()
    .split('\r\n');
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines.slice(1)) expect(line).toContain('"Hatice"');

  await page.goto('/admin/audit?action=auditExported');
  await expect(page.getByText(/entr(y|ies); action: openedRecord/).first()).toBeVisible();
});
