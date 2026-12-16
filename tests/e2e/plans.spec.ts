import { expect, test } from '@playwright/test';

/** Plans are shared by every test and both projects: tests that change a sample plan run once. */
const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

const futureDay = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('the feed lists plans and filters by destination', async ({ page }) => {
  await page.goto('/plans');
  await expect(page.getByRole('heading', { name: 'Travel plans', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cairo → Istanbul → Jeddah' })).toBeVisible();
  const search = page.getByRole('search', { name: 'Find a plan' });
  await search.getByLabel('To').fill('Jeddah');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/to=Jeddah/);
  await expect(page.getByRole('heading', { name: 'Cairo → Istanbul → Jeddah' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Konya → Istanbul' })).toHaveCount(0);
});

test('a full plan and an ended plan say so', async ({ page }) => {
  await page.goto('/plans/konya-weekend');
  await expect(page.getByRole('heading', { name: 'This plan is full' })).toBeVisible();
  await page.goto('/plans/bursa-autumn');
  await expect(page.getByRole('heading', { name: 'This plan has ended' })).toBeVisible();
});

test('she posts a plan with cities only, then cancels it', async ({ page }) => {
  await page.goto('/plans/new');
  await page.getByRole('button', { name: 'Publish plan' }).click();
  await expect(page.getByText('Choose one.').first()).toBeVisible();

  await page.getByLabel('From').fill('Istanbul');
  await page.getByLabel('To', { exact: true }).fill('Trabzon');
  await page.getByLabel('Start date').fill(futureDay(20));
  await page.getByLabel('End date').fill(futureDay(24));
  await page.getByRole('radio', { name: 'Family' }).click();
  await page.getByRole('radio', { name: 'Flight' }).click();
  await page.getByLabel('Short description').fill('We stay at Hotel Uzungöl.');
  await page.getByRole('button', { name: 'Publish plan' }).click();
  await expect(page.getByText(/Remove the hotel name/)).toBeVisible();

  await page.getByLabel('Short description').fill('Tea fields and the sea.');
  await page.getByRole('button', { name: 'Publish plan' }).click();
  await expect(page.getByRole('heading', { name: 'Your plan is live' })).toBeVisible();
  await page.getByRole('link', { name: 'Manage plan' }).click();
  await expect(page.getByRole('heading', { name: 'Your group' })).toBeVisible();

  await page.getByRole('button', { name: 'Cancel plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel plan' }).click();
  await expect(page.getByRole('heading', { name: 'This plan was cancelled' })).toBeVisible();
});

test('she asks to join a plan and waits for an answer', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/plans/umrah-season');
  await expect(page.getByText('0 of 3 places taken')).toBeVisible();
  await page.getByRole('button', { name: 'Ask to join' }).click();
  await page.getByLabel('Message to Aisha').fill('Salam Aisha, I fly from Istanbul too.');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Request sent.')).toBeVisible();
  await expect(page.getByText('Requested · Waiting').first()).toBeVisible();
});

test('the poster accepts a request and the companion joins the group', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/plans/casablanca-study');
  const group = page.getByRole('region', { name: 'Your group' });
  await expect(group.getByText('“I join from Ankara.”')).toBeVisible();
  await group.getByRole('button', { name: 'Accept: Sara' }).click();
  await expect(page.getByText('3 of 3 places taken')).toBeVisible();
  await expect(group.getByRole('button', { name: 'Remove: Sara' })).toBeVisible();
  await expect(group.getByRole('link', { name: 'Group chat' })).toBeVisible();
});
