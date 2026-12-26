import { expect, test } from '@playwright/test';
import { signedInAs, switchTo } from './support/session';

/** Plans are shared by every test and both projects: tests that change a sample plan run once. */
const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

const futureDay = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('the feed lists plans and filters by destination', async ({ page }) => {
  await page.goto('/plans');
  await expect(page.getByRole('heading', { name: 'Travel plans', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Istanbul → Konya' })).toBeVisible();
  const search = page.getByRole('search', { name: 'Find a plan' });
  await search.getByLabel('To', { exact: true }).fill('Konya');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/to=Konya/);
  await expect(page.getByRole('heading', { name: 'Istanbul → Konya' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cairo → Istanbul → Jeddah' })).toHaveCount(0);
});

test('the whole ticket opens the plan', async ({ page }) => {
  await page.goto('/plans');
  const ticket = page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name: 'Istanbul → Konya' }) });
  await expect(ticket.getByRole('img', { name: '2 of 2 places taken' })).toBeVisible();
  await expect(ticket.getByText('Full', { exact: true })).toBeVisible();
  await expect(ticket.getByRole('listitem').filter({ hasText: 'Train' })).toBeVisible();
  await ticket.click({ position: { x: 40, y: 20 } });
  await expect(page).toHaveURL(/\/plans\/konya-weekend$/);
  await expect(page.getByRole('link', { name: 'Report this plan' })).toBeVisible();
});

test('she picks a purpose from the menu, by mouse and by keyboard', async ({ page }) => {
  await page.goto('/plans');
  const search = page.getByRole('search', { name: 'Find a plan' });
  const field = search.locator('summary');
  const options = search.getByRole('radiogroup', { name: 'Purpose' });
  await field.click();
  await options.getByText('Study', { exact: true }).click();
  await expect(options).toBeHidden();
  await expect(field).toContainText('Study');

  await field.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowUp');
  await expect(options).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(options).toBeHidden();
  await expect(field).toBeFocused();
  await expect(field).toContainText('Ziyārah');

  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/purpose=ziyarah/);
  await expect(page.getByRole('heading', { name: 'Istanbul → Konya' })).toBeVisible();
  await expect(field).toContainText('Ziyārah');
});

test('a full plan and an ended plan say so', async ({ page }) => {
  await page.goto('/plans/konya-weekend');
  await expect(page.getByRole('heading', { name: 'This plan is full' })).toBeVisible();
  await page.goto('/plans/bursa-autumn');
  await expect(page.getByRole('heading', { name: 'This plan has ended' })).toBeVisible();
});

test('she sends a plan with cities only for review, then cancels it', async ({ page }) => {
  await page.goto('/plans/new');
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Choose one.').first()).toBeVisible();

  await page.getByLabel('From').fill('Istanbul');
  await page.getByLabel('To', { exact: true }).fill('Trabzon');
  await page.getByLabel('Start date').fill(futureDay(20));
  await page.getByLabel('End date').fill(futureDay(24));
  await page.getByRole('radio', { name: 'Family' }).click();
  await page.getByRole('radio', { name: 'Flight' }).click();
  await page.getByLabel('Short description').fill('We stay at Hotel Uzungöl.');
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText(/Remove the hotel name/)).toBeVisible();

  await page.getByLabel('Short description').fill('Tea fields and the sea.');
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByRole('heading', { name: 'We are checking your plan' })).toBeVisible();
  await page.getByRole('link', { name: 'Manage plan' }).click();
  await expect(page.getByRole('heading', { name: 'Your group' })).toBeVisible();
  // Her own plan is not something she reports.
  await expect(page.getByRole('link', { name: 'Report this plan' })).toHaveCount(0);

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

test('a woman who joined sees the group, but cannot change it', async ({ page }) => {
  await page.goto('/plans/cappadocia');
  const group = page.getByRole('region', { name: 'Your group' });
  await expect(group.getByRole('link', { name: 'Noor' })).toBeVisible();
  await expect(group.getByRole('listitem').filter({ hasText: 'Layla' })).toContainText('You');
  await expect(group.getByText('Requests')).toHaveCount(0);
  await expect(group.getByLabel(/^More for/)).toHaveCount(0);

  // From outside, only how many are in it.
  await page.goto('/plans/konya-weekend');
  await expect(page.getByText('2 of 2 places taken')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your group' })).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('Hatice');
});

test('the poster accepts a request and the companion joins the group', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/plans/casablanca-study');
  const group = page.getByRole('region', { name: 'Your group' });
  await expect(group.getByText('“I join from Ankara.”')).toBeVisible();
  await group.getByRole('button', { name: 'Accept: Sara' }).click();
  await expect(page.getByText('3 of 3 places taken')).toBeVisible();
  const remove = group.getByRole('button', { name: 'Remove: Sara' });
  await expect(remove).toBeHidden();
  await group.getByLabel('More for Sara').click();
  await expect(remove).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(remove).toBeHidden();
  await expect(group.getByLabel('More for Sara')).toBeFocused();
  await expect(group.getByRole('link', { name: 'Group chat' })).toBeVisible();
  // Each woman's name opens her profile.
  await expect(group.getByRole('link', { name: 'Sara' })).toHaveAttribute(
    'href',
    '/members/member-sara',
  );
});

test('a plan shows to others only after a moderator approves it', async ({
  page,
  context,
  browser,
}, info) => {
  desktopOnly(info.project.name);
  const city = `Amasra ${Math.random().toString(36).slice(2, 7)}`;
  await page.goto('/plans/new');
  await page.getByLabel('From').fill('Istanbul');
  await page.getByLabel('To', { exact: true }).fill(city);
  await page.getByLabel('Start date').fill(futureDay(40));
  await page.getByLabel('End date').fill(futureDay(41));
  await page.getByRole('radio', { name: 'Tourism' }).click();
  await page.getByRole('radio', { name: 'Bus' }).click();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('link', { name: 'Manage plan' }).click();
  await expect(page).toHaveURL(/\/plans\/plan-/);
  await expect(page.getByRole('complementary')).toContainText('only you can see it');
  const url = page.url();
  await page.goto('/account');
  await expect(
    page.getByRole('region', { name: 'Coming up' }).getByRole('link', { name: new RegExp(city) }),
  ).toContainText('Under review');

  const other = await browser.newContext({ storageState: signedInAs('host') });
  const hers = await other.newPage();
  await hers.goto(url);
  await expect(hers.getByRole('heading', { name: new RegExp(city) })).toHaveCount(0);
  await hers.goto('/plans');
  await expect(hers.getByRole('heading', { name: 'Istanbul → Konya' })).toBeVisible();
  await expect(hers.getByRole('heading', { name: new RegExp(city) })).toHaveCount(0);

  await switchTo(context, 'moderator');
  await page.goto('/admin/posts');
  await page.getByRole('link', { name: new RegExp(`Open .*${city}`) }).click();
  await page.getByRole('button', { name: 'Approve, it goes live' }).click();
  await expect(page.getByText('Trip approved. It is live.')).toBeVisible();

  await hers.goto('/plans');
  await expect(hers.getByRole('heading', { name: new RegExp(city) })).toBeVisible();
  await hers.goto(url);
  await expect(hers.getByRole('button', { name: 'Ask to join' })).toBeVisible();
  await other.close();
});
