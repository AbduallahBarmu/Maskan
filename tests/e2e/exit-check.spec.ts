import { expect, test } from '@playwright/test';
import { signedInAs, switchTo, switchToMember } from './support/session';

/** A 1×1 PNG, as a phone screenshot would arrive. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);

/** Paths the Phase 1 exit check found missing against the design's flow boards. */

const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

const futureDay = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('she edits her plan and the plan shows the change', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/plans/new');
  await page.getByLabel('From').fill('Istanbul');
  await page.getByLabel('To', { exact: true }).fill('Edirne');
  await page.getByLabel('Start date').fill(futureDay(30));
  await page.getByLabel('End date').fill(futureDay(31));
  await page.getByRole('radio', { name: 'Tourism' }).click();
  await page.getByRole('radio', { name: 'Bus' }).click();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('link', { name: 'Manage plan' }).click();

  await page.getByRole('link', { name: 'Edit plan' }).click();
  await expect(page.getByRole('heading', { name: 'Edit your plan' })).toBeVisible();
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('Edirne');
  await page.getByLabel('To', { exact: true }).fill('Bursa');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Istanbul → Bursa' })).toBeVisible();
});

test('a group chat links back to its plan', async ({ page }, info) => {
  await page.goto('/messages/thread-plan-cappadocia');
  // On phones the members and the plan link are in the sheet behind "Members".
  if (info.project.name === 'phone') await page.getByRole('button', { name: 'Members' }).click();
  await page.getByRole('link', { name: 'Open the plan' }).click();
  await expect(page).toHaveURL(/\/plans\/cappadocia$/);
});

test('a report carries her screenshots to the moderator', async ({ page, context }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/report?kind=listing&id=room-near-university');
  await expect(page.getByText('Screenshots (optional)')).toBeVisible();
  await page.getByRole('radio', { name: 'Rule violation' }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'screen.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByRole('img', { name: 'Screenshot 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Send report' }).click();
  const sent = page.getByText(/^Reference RPT-\d+\.$/);
  await expect(sent).toBeVisible({ timeout: 10_000 });
  const reference = (await sent.textContent())!.match(/RPT-\d+/)![0];

  // A visitor or the reporter cannot open it; the moderator sees it on the case.
  expect((await page.request.get('/api/reports/report-1/pictures/0')).status()).toBe(404);
  await switchTo(context, 'moderator');
  // The oldest come first, so hers can be on a later page of the table.
  const hers = page.getByRole('link', { name: new RegExp(reference) });
  for (let n = 1; n <= 9; n++) {
    await page.goto(`/admin/reports?page=${n}`);
    await expect(page.getByText(/^\d+–\d+ of \d+ rows$/)).toBeVisible();
    if ((await hers.count()) > 0) break;
  }
  await hers.click();
  await expect(page.getByText('1 screenshot attached')).toBeVisible();
  const picture = page.getByRole('img', { name: 'Screenshot 1, open full size' });
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  // Staff who have not entered their authenticator code cannot open it either.
  const src = (await picture.getAttribute('src'))!;
  expect((await page.request.get(src)).status()).toBe(200);
  await switchToMember(context, 'staff-admin:unchecked');
  expect((await page.request.get(src)).status()).toBe(404);
});

test('no page promises a stage that is already built', async ({ page }) => {
  for (const path of [
    '/plans/bursa-autumn',
    '/events/tea-morning',
    '/messages/thread-plan-cappadocia',
  ]) {
    await page.goto(path);
    await expect(page.locator('main')).not.toContainText(/arrive in Stage|coming soon/i);
  }
});

test.describe('as the host', () => {
  test.use({ storageState: signedInAs('host') });

  test('she cannot remove a listing with stays still to come', async ({ page }) => {
    await page.goto('/account/hosting/listings');
    const room = page.getByRole('region').filter({ hasText: 'Pause' }).first();
    await room.getByRole('button', { name: 'Remove listing' }).click();
    await room.getByRole('button', { name: 'Yes, remove it' }).click();
    await expect(room.getByRole('alert')).toContainText('still to come');
  });
});
