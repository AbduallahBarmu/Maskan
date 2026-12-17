import { expect, test } from '@playwright/test';
import { signedInAs } from './support/session';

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
  await page.getByRole('button', { name: 'Publish plan' }).click();
  await page.getByRole('link', { name: 'Manage plan' }).click();

  await page.getByRole('link', { name: 'Edit plan' }).click();
  await expect(page.getByRole('heading', { name: 'Edit your plan' })).toBeVisible();
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('Edirne');
  await page.getByLabel('To', { exact: true }).fill('Bursa');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Istanbul → Bursa' })).toBeVisible();
});

test('a group chat links back to its plan', async ({ page }) => {
  await page.goto('/messages/thread-plan-cappadocia');
  await page.getByRole('link', { name: 'Open the plan' }).click();
  await expect(page).toHaveURL(/\/plans\/cappadocia$/);
});

test('a report can carry screenshots', async ({ page }) => {
  await page.goto('/report?kind=listing&id=room-near-university');
  await expect(page.getByText('Screenshots (optional)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add screenshots' })).toBeVisible();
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
