import { expect, test } from '@playwright/test';
import { openDb } from '../../src/server/db/connect';
import * as schema from '../../src/server/db/schema';
import { e2eEnv } from './support/env';
import { signedInAs, switchTo, switchToMember } from './support/session';

// News from the admins to the members. Signed in as Mariam, the Admin test account.
test.use({ storageState: signedInAs('admin') });

test('an admin writes news; an organizer sees it on Home and under the bell; it is withdrawn', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'Changes shared sample data: one project only.');
  // Only organizers get it, so no other test sees it. Fatima is in no other test.
  const { db, pool } = openDb(e2eEnv.DATABASE_URL, 1);
  try {
    await db.insert(schema.userRoles).values({ userId: 'member-fatima', role: 'organizer' });
  } finally {
    await pool.end();
  }

  await page.goto('/admin/announcements');
  await page.getByRole('link', { name: 'Write an announcement' }).click();
  const form = page.getByRole('form', { name: 'Write an announcement' });
  await form.getByRole('button', { name: /^Publish now/ }).click();
  await expect(form.getByText('Write a title, 80 characters at most.')).toBeVisible();

  await form.getByLabel('Title').fill('Meet other organizers');
  await form.getByLabel('Message').fill('A first online evening for organizers.');
  await form.getByRole('button', { name: /^Organizers \(/ }).click();
  await form.getByRole('switch', { name: /^Show on Home/ }).check();
  const preview = page.getByRole('region', { name: 'News from Maskan' });
  await expect(preview.getByText('Meet other organizers')).toBeVisible();
  // A refused form keeps every choice.
  await form.getByLabel('Last day (optional)').fill('2020-01-01');
  await form.evaluate((f: HTMLFormElement) => (f.noValidate = true));
  await form.getByRole('button', { name: /^Publish now/ }).click();
  await expect(form.getByText('The last day is before it starts.')).toBeVisible();
  await form.getByLabel('Last day (optional)').fill('');
  await expect(form.getByRole('button', { name: /^Organizers \(/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await form.getByRole('button', { name: /^Publish now/ }).click();
  await expect(page.getByText('It is out. Members see it under the bell now.')).toBeVisible();
  const address = page.url().split('?')[0];
  await page.goto('/admin/announcements/new');
  await form.getByLabel('Title').fill('A small change for organizers');
  await form.getByLabel('Message').fill('You can now copy an old event.');
  await form.getByRole('button', { name: /^Organizers \(/ }).click();
  await form.getByRole('button', { name: /^Publish now/ }).click();
  await expect(page.getByText('It is out. Members see it under the bell now.')).toBeVisible();

  // Someone who is no organizer sees nothing.
  await switchTo(page.context(), 'host');
  await page.goto('/account/notices?tab=news');
  await expect(page.getByRole('heading', { name: 'Messages from Maskan' })).toBeVisible();
  await expect(page.getByText('Meet other organizers')).toHaveCount(0);

  await switchToMember(page.context(), 'member-fatima');
  await page.goto('/');
  const bell = page.getByRole('banner').getByRole('link', { name: /^Messages from Maskan/ });
  await expect(bell).toHaveAccessibleName('Messages from Maskan, 2 unread');
  const banner = page.getByRole('region', { name: 'News from Maskan' });
  await expect(banner.getByText('A first online evening for organizers.')).toBeVisible();
  await expect(page.getByText('Mariam')).toHaveCount(0);
  await banner.getByRole('button', { name: /^Close/ }).click();
  await expect(banner).toHaveCount(0);
  await expect(bell).toHaveAccessibleName('Messages from Maskan, 1 unread');
  await page.reload();
  await expect(bell).toBeVisible();
  await expect(banner).toHaveCount(0);
  // The bell opens the tab with something new. Closed on Home, the first one is still there.
  await bell.click();
  await expect(page.getByText('A small change for organizers')).toBeVisible();
  await expect(page.getByText('Meet other organizers')).toBeVisible();
  await expect(bell).toHaveAccessibleName('Messages from Maskan');
  await page.reload();
  await expect(bell).toHaveAccessibleName('Messages from Maskan');

  await switchTo(page.context(), 'admin');
  await page.goto(address);
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await page.getByRole('button', { name: 'Withdraw it' }).click();
  await page.getByRole('button', { name: 'Yes, withdraw it' }).click();
  await expect(page.getByText('Withdrawn', { exact: true })).toBeVisible();

  await switchToMember(page.context(), 'member-fatima');
  await page.goto('/account/notices?tab=news');
  await expect(page.getByRole('heading', { name: 'Messages from Maskan' })).toBeVisible();
  await expect(page.getByText('Meet other organizers')).toHaveCount(0);

  await switchTo(page.context(), 'admin');
  await page.goto('/admin/audit?action=withdrewNews');
  await expect(
    page.getByRole('table').getByRole('link', { name: 'Meet other organizers' }),
  ).toHaveAttribute('href', new URL(address).pathname);
});

test('scheduled news stays with the staff until it starts', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Changes shared sample data: one project only.');
  await page.goto('/admin/announcements/new');
  const form = page.getByRole('form', { name: 'Write an announcement' });
  await form.getByLabel('Title').fill('A new year on Maskan');
  await form.getByLabel('Message').fill('What we plan for next year.');
  await form.getByRole('switch', { name: /^Schedule it/ }).check();
  await form.getByRole('button', { name: /^Schedule for/ }).click();
  await expect(form.getByText('Choose the day and the time it starts.')).toBeVisible();
  await form.getByLabel('Day', { exact: true }).fill('2099-01-01');
  await form.getByLabel('Time in Istanbul').fill('09:00');
  await form.getByRole('button', { name: /^Schedule for/ }).click();
  await expect(page.getByText('Scheduled. It goes out on 1 Jan 2099, 09:00.')).toBeVisible();
  await page.goto('/admin/announcements');
  const row = page.getByRole('row').filter({ hasText: 'A new year on Maskan' });
  await expect(row.getByText('Scheduled')).toBeVisible();

  await switchTo(page.context(), 'guest');
  await page.goto('/account/notices?tab=news');
  await expect(page.getByRole('heading', { name: 'Messages from Maskan' })).toBeVisible();
  await expect(page.getByText('A new year on Maskan')).toHaveCount(0);
});

test('a moderator cannot open announcements', async ({ page }) => {
  await switchTo(page.context(), 'moderator');
  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: 'Admin' });
  await expect(nav.getByRole('link', { name: 'Reports', exact: false }).first()).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Announcements' })).toHaveCount(0);
  for (const path of ['/admin/announcements', '/admin/announcements/new']) {
    expect((await page.goto(path))?.status(), path).toBe(404);
  }
});

test('the overview shows who is on duty and this week beside last week', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'On duty now' })).toBeVisible();
  const numbers = page.getByRole('table').filter({ hasText: 'Women who joined' });
  await expect(numbers.getByRole('columnheader')).toHaveText(['This week', 'Last week']);
  await switchTo(page.context(), 'moderator');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'On duty now' })).toBeVisible();
  await expect(numbers).toHaveCount(0);
});
