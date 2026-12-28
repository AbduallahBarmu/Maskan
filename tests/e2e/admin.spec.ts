import { expect, test } from '@playwright/test';
import { totpCode, totpStep } from '../../src/lib/totp';
import { openDb } from '../../src/server/db/connect';
import * as schema from '../../src/server/db/schema';
import { e2eEnv } from './support/env';
import { signedInAs, signedOut, switchTo, switchToMember } from './support/session';

// The admin console (Stage 1.8). Signed in as Elif, the Moderator test account, unless a
// test switches to Mariam, the Admin test account, or Nadia, the Owner.
test.use({ storageState: signedInAs('moderator') });

const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

test('my work shows what waits for a person, urgent first', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: /, Elif$/, level: 1 })).toBeVisible();
  await expect(page.getByText('Urgent reports', { exact: true })).toBeVisible();
  const work = page.getByRole('table', { name: 'To do' });
  await expect(work.locator('tbody tr').first()).toContainText('Urgent');
  await expect(work.getByRole('link', { name: /^Open ID check/ }).first()).toBeVisible();
  await expect(page.getByText(/^(On duty until|Next shift)/)).toBeVisible();
  await page.getByRole('link', { name: /^With a colleague/ }).click();
  await expect(page.getByRole('heading', { name: 'With a colleague' })).toBeVisible();
});

test('my work: numbers lead to their queue, groups in order, and a whole row opens', async ({
  page,
}) => {
  for (const account of ['moderator', 'owner'] as const) {
    await switchTo(page.context(), account);
    await page.goto('/admin');
    const queues = page.getByRole('navigation', { name: 'Queues' });
    await expect(queues.getByRole('link'), account).toHaveCount(4);
    await expect(queues.getByRole('link', { name: /^Urgent reports/ })).toHaveAttribute(
      'href',
      '/admin/reports?show=urgent',
    );
    const groups = await page
      .getByRole('rowheader')
      .filter({ hasText: /\(\d+\)$/ })
      .allTextContents();
    const names = groups.map((g) => g.replace(/ \(\d+\)$/, ''));
    expect(names).toEqual(['Urgent', 'Late', 'Next'].filter((g) => names.includes(g)));
    expect(names[0]).toBe('Urgent');
  }
  const row = page.getByRole('row').filter({ hasText: 'RPT-0003' });
  await row.click({ position: { x: 60, y: 20 } });
  await expect(page).toHaveURL(/\/admin\/reports\/report-3$/);
});

test('staff open Maskan, and "My dashboard" brings them back', async ({ page }) => {
  for (const account of ['moderator', 'admin'] as const) {
    await switchTo(page.context(), account);
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Open Maskan' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Admin console' })).toHaveCount(0);
    await page.getByRole('link', { name: 'My dashboard' }).click();
    await expect(page).toHaveURL(/\/admin$/);
  }
});

test('a moderator and an admin have separate consoles', async ({ page }) => {
  const menu = page.getByRole('navigation', { name: 'Admin' });
  const adminOnly = ['Requests', 'Flagged messages', 'Audit log', 'Moderation rules', 'Staff'];
  const pages = [
    '/admin/requests',
    '/admin/audit',
    '/admin/rules',
    '/admin/staff',
    '/admin/search?q=RPT-0003',
  ];
  await page.goto('/admin');
  await expect(menu.getByRole('link', { name: /^Reports/ })).toBeVisible();
  for (const name of adminOnly) {
    await expect(menu.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveCount(0);
  }
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'On the platform' })).toHaveCount(0);
  for (const path of [...pages, '/admin/flagged', '/admin/flagged/chat/thread-selin']) {
    expect((await page.goto(path))?.status(), path).toBe(404);
  }
  await page.goto('/admin/users/member-layla');
  await expect(page.getByRole('heading', { name: 'Layla', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Change tier')).toHaveCount(0);

  await switchTo(page.context(), 'admin');
  await page.goto('/admin');
  for (const name of adminOnly) {
    await expect(menu.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveCount(1);
  }
  await expect(page.getByRole('searchbox', { name: 'Search' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'On the platform' })).toBeVisible();
});

test('a section of the menu folds, keeps its count in sight, and opens where she goes', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'On a phone the menu is one strip, without sections.');
  await page.goto('/admin');
  const menu = page.getByRole('navigation', { name: 'Admin' });
  const queues = menu.getByRole('button', { name: /^Queues/ });
  const reports = menu.getByRole('link', { name: /^Reports/ });
  await expect(menu.getByRole('link', { name: 'My work' })).toHaveAttribute('aria-current', 'page');
  await expect(queues).toHaveAttribute('aria-expanded', 'true');
  await expect(queues.getByLabel(/waiting$/)).toHaveCount(0);

  await queues.click();
  await expect(queues).toHaveAttribute('aria-expanded', 'false');
  await expect(reports).toHaveCount(0);
  await expect(queues.getByLabel(/waiting$/)).toBeVisible();

  // A link on the page leads into the folded section: it opens to show where she is.
  await page
    .getByRole('navigation', { name: 'Queues' })
    .getByRole('link', { name: /^Urgent reports/ })
    .click();
  await expect(page).toHaveURL(/\/admin\/reports/);
  await expect(reports).toHaveAttribute('aria-current', 'page');
});

test('a moderator asks for a ban; the admin refuses and says why', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/users/member-dina/ban');
  await expect(page.getByRole('heading', { name: 'Ask an admin to ban Dina' })).toBeVisible();
  await page.getByRole('button', { name: 'Ask for a ban' }).click();
  await expect(page.getByText('Choose or write a reason.')).toBeVisible();
  await page.getByLabel('Reason', { exact: true }).selectOption('fraud');
  await page.getByLabel('Why? The admin reads this').fill('Asked two guests to pay first');
  await page.getByRole('button', { name: 'Ask for a ban' }).click();
  await expect(page.getByText('Asked. The answer will show here.')).toBeVisible();

  await switchTo(page.context(), 'admin');
  await page.goto('/admin/requests');
  const request = page.getByRole('listitem').filter({ hasText: 'Asked two guests to pay first' });
  await request.getByText('Refuse', { exact: true }).first().click();
  await request.getByLabel('What the moderator should know').fill('Warn her first');
  await request.getByRole('button', { name: 'Refuse' }).click();
  await expect(request.getByText('Refused')).toBeVisible();

  await switchTo(page.context(), 'moderator');
  await page.goto('/admin/users/member-dina');
  await expect(page.getByText(/Warn her first/)).toBeVisible();
});

test('a 30-day hold waits for an admin; the account is on hold meanwhile', async ({
  page,
}, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/users/member-dina/hold');
  await page.getByRole('radio', { name: '30 days (needs an admin)' }).check();
  await page.getByLabel('Why 30 days? The admin reads this').fill('Third warning');
  await page.getByRole('button', { name: 'Put on hold and ask an admin' }).click();
  await expect(
    page.getByText('Dina is on hold until review. An admin was asked for 30 days.'),
  ).toBeVisible();
  const standing = page.getByRole('region', { name: 'On hold' });
  await expect(standing.getByText('Until', { exact: true })).toHaveCount(0);

  await switchTo(page.context(), 'admin');
  await page.goto('/admin/requests');
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Third warning' })
    .getByRole('link', { name: 'Review and hold' })
    .click();
  await expect(page.getByRole('radio', { name: '30 days' })).toBeChecked();
  await page.getByRole('button', { name: 'Put on hold' }).click();
  await expect(standing.getByText('Until', { exact: true })).toBeVisible();

  await switchTo(page.context(), 'moderator');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Lift hold' })).toHaveCount(0);
  await expect(
    page.getByText('An admin set this hold, so only an admin can lift it.'),
  ).toBeVisible();
});

test('a report is held from its case page, and the chain shows it', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/reports?show=urgent');
  await page.getByRole('link', { name: 'Open RPT-0004' }).click();
  await expect(page.getByRole('heading', { name: 'Safety concern', level: 1 })).toBeVisible();
  await expect(page.getByText('Aisha · never shown to the reported account')).toBeVisible();
  // Rabia was paused automatically by the urgent report; Elif keeps the hold on the record.
  await page.getByRole('button', { name: 'Resolve: we acted' }).click();
  await expect(page.getByText('Resolved').first()).toBeVisible();
  await expect(page.getByText('The reporter was told')).toBeVisible();
});

test('a moderator writes to a member, who reads it in her account', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/users/member-sena');
  const form = page.getByRole('form', { name: 'Write to a member' });
  await form.getByRole('button', { name: 'Send' }).click();
  await expect(form.getByText('Write a message first.')).toBeVisible();
  await form.getByLabel('Message').fill('Please add a clearer photo of the kitchen.');
  await form.getByRole('button', { name: 'Send' }).click();
  await expect(form.getByText('Sent. She reads it in her account.')).toBeVisible();
  const told = page.getByRole('region', { name: 'What Maskan told her' });
  await expect(told.getByText(/Elif S\. .* not read yet/)).toBeVisible();

  await switchToMember(page.context(), 'member-sena');
  await page.goto('/');
  await expect(page.getByText('1 new message from Maskan')).toBeVisible();
  await page.goto('/account');
  const messages = page.getByRole('region', { name: 'Messages from Maskan' });
  await expect(messages.getByText('Please add a clearer photo of the kitchen.')).toBeVisible();
  await expect(page.getByText('Elif')).toHaveCount(0);
  await messages.getByRole('button', { name: /^I have read this/ }).click();
  await expect(messages).toHaveCount(0);
  await page.getByRole('link', { name: 'Messages from Maskan' }).click();
  await expect(page.getByRole('heading', { name: 'Messages from Maskan' })).toBeVisible();
  await expect(page.getByText('Please add a clearer photo of the kitchen.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^I have read this/ })).toHaveCount(0);

  await switchTo(page.context(), 'moderator');
  await page.goto('/admin/users/member-sena');
  await expect(told.getByText(/Elif S\. .* read \d/)).toBeVisible();
});

test('a message from a case cannot name the woman who reported', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/reports/report-3');
  const form = page.getByRole('form', { name: 'Write to a member' });
  const reporter = (await page.getByText(/never shown to the reported account/).textContent())!
    .split(' · ')[0]
    .trim();
  await form.getByLabel('Message').fill(`${reporter} told us about you.`);
  await form.getByRole('button', { name: 'Send' }).click();
  await expect(form.getByText('Choose who it goes to.')).toBeVisible();
  await form.getByLabel('To', { exact: true }).selectOption('account');
  await form.getByLabel('Message').fill(`${reporter} told us about you.`);
  await form.getByRole('button', { name: 'Send' }).click();
  await expect(form.getByText(/This names a woman who reported her/)).toBeVisible();
});

test('reading a reported chat is a choice, and it is logged', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await switchTo(page.context(), 'admin');
  await page.goto('/admin/flagged/chat/thread-selin');
  await expect(page.getByText(/Your name and the time are logged/)).toBeVisible();
  await expect(page.getByText(/hotel name and room number/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Read the chat' }).click();
  await expect(page.getByText(/flagged 0\.\d\d/)).toBeVisible();
  await page.goto('/admin/audit?action=openedChat');
  await expect(page.getByRole('cell', { name: 'Layla and Selin' }).first()).toBeVisible();
});

test('an ID check is approved and she becomes verified', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/verifications');
  await page.getByRole('link', { name: "Review Nur's ID check" }).click();
  await expect(page.getByRole('heading', { name: "Check Nur's ID" })).toBeVisible();
  await page.getByRole('button', { name: 'Show ID' }).click();
  await expect(page.getByText('Logged. Maskan keeps no picture for this check.')).toBeVisible();
  await page.getByRole('button', { name: 'Approve, Nur is verified' }).click();
  await expect(page.getByText('Nur is verified. She sees it in her account.')).toBeVisible();
});

test('a listing is approved only with every check ticked', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/listings');
  await page.getByRole('link', { name: 'Review Roof room above the guesthouse' }).click();
  await page.getByRole('button', { name: 'Approve and publish' }).click();
  await expect(page.getByText('Tick every check before you approve.')).toBeVisible();
  for (const box of await page
    .getByRole('group', { name: 'What we check' })
    .getByRole('checkbox')
    .all()) {
    await box.check();
  }
  await page.getByRole('button', { name: 'Approve and publish' }).click();
  await expect(page.getByText('Approved and live.')).toBeVisible();
});

test('moderation rules: an admin adds a word', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await switchTo(page.context(), 'admin');
  await page.goto('/admin/rules');
  await page.getByRole('textbox', { name: 'Add a word or phrase' }).fill('meet me alone');
  await page.getByRole('button', { name: 'Add' }).first().click();
  await expect(page.getByRole('button', { name: 'Remove meet me alone' })).toBeVisible();
});

test('an appeal is decided by someone other than who banned', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/reports?show=appeals');
  const appeal = page.getByRole('region', { name: 'Appeal from Rania' });
  await expect(appeal.getByText('Only an admin can reverse a ban.')).toBeVisible();
  await switchTo(page.context(), 'owner');
  await page.reload();
  await appeal.getByRole('button', { name: 'Change to a warning' }).click();
  await expect(appeal.getByText('Changed to a warning').first()).toBeVisible();
});

test('users: a filter for each column, and the rows match', async ({ page }) => {
  await page.goto('/admin/users');
  const filters = page.getByRole('search', { name: 'Filter users' });
  await expect(filters.locator('label')).toHaveText([
    'Name or contact',
    'Tier',
    'Roles',
    'City',
    'Joined',
    'Status',
  ]);
  const rows = page.getByRole('table').locator('tbody tr');
  await filters.getByLabel('City').selectOption('Istanbul');
  await filters.getByLabel('Roles').selectOption('host');
  await filters.getByRole('button', { name: 'Show' }).click();
  await expect(page).toHaveURL(/role=host.*city=Istanbul/);
  await expect(rows.first()).toBeVisible();
  for (const row of await rows.all()) {
    await expect(row).toContainText('Istanbul');
    await expect(row).toContainText('Host');
  }
  await expect(filters.getByLabel('City')).toHaveValue('Istanbul');
  await filters.getByRole('link', { name: 'Clear' }).click();
  await expect(page).toHaveURL(/\/admin\/users$/);
});

test('bookings: filters for dates, city and status', async ({ page }) => {
  await page.goto('/admin/bookings');
  const filters = page.getByRole('search', { name: 'Filter bookings' });
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  await filters.getByLabel('Status').selectOption('cancelled');
  await filters.getByRole('button', { name: 'Show' }).click();
  await expect(page).toHaveURL(/status=cancelled/);
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeLessThan(all);
  for (const row of await rows.all()) await expect(row).toContainText('Cancelled by');
  await page.goto('/admin/bookings?from=2001-01-01&to=2001-01-02');
  await expect(page.getByText('No bookings here.')).toBeVisible();
});

test('old console addresses lead to the new pages', async ({ page }) => {
  for (const [from, to] of [
    ['/admin/content', /\/admin\/posts$/],
    ['/admin/plans', /\/admin\/posts$/],
    ['/admin/appeals', /\/admin\/reports\?show=appeals$/],
  ] as const) {
    await page.goto(from);
    await expect(page).toHaveURL(to);
  }
});

test('the top search opens a case by its number', async ({ page }) => {
  await switchTo(page.context(), 'admin');
  await page.goto('/admin');
  await page.getByRole('searchbox', { name: 'Search' }).fill('RPT-0003');
  await page.getByRole('searchbox', { name: 'Search' }).press('Enter');
  await expect(page).toHaveURL(/\/admin\/reports\/report-3$/);
});

test.describe('signing in as staff', () => {
  test.use({ storageState: signedOut });

  test('the console waits for the authenticator code, set up the first time', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'Sets up a shared staff account: one project only.');
    await switchToMember(page.context(), 'staff-moderator:unchecked');
    await page.goto('/admin/reports');
    await expect(page).toHaveURL(/\/staff-check$/);
    await expect(page.getByRole('heading', { name: 'Set up your second step' })).toBeVisible();
    const key = (await page.getByText(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/).textContent())!;
    await expect(page.getByRole('link', { name: 'Open in my authenticator app' })).toHaveAttribute(
      'href',
      new RegExp(`^otpauth://totp/Maskan%3A.+\\?secret=${key.replaceAll(' ', '')}&issuer=Maskan`),
    );

    await page.getByLabel('Code from your app').fill('000000');
    await page.getByRole('button', { name: 'Open the console' }).click();
    await expect(page.getByText('That code is not right. 4 tries left.')).toBeVisible();

    // What her app would show now.
    await page.getByLabel('Code from your app').fill(totpCode(key, totpStep(new Date())));
    await page.getByRole('button', { name: 'Open the console' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto('/admin/reports');
    await expect(page).toHaveURL(/\/admin\/reports$/);
    // Done for this session: the check page sends her on.
    await page.goto('/staff-check');
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('a staff session ends after 12 hours', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'Ends a shared session: one project only.');
    await switchToMember(page.context(), 'staff-admin:expired');
    await page.goto('/admin/reports');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin%2Freports$/);
  });

  test('members never see the staff check page', async ({ page }) => {
    await switchToMember(page.context(), 'member-layla');
    const response = await page.goto('/staff-check');
    expect(response?.status()).toBe(404);
  });
});

test('one owner per case: taken, then handed over', async ({ page }, info) => {
  desktopOnly(info.project.name);
  // Elif has RPT-0002 from the start.
  await page.goto('/admin?show=mine');
  await page.getByRole('link', { name: 'Open Report: RPT-0002' }).click();
  const owner = page.getByRole('region', { name: 'Who has this case' });
  await expect(owner.getByText(/^You have this case/)).toBeVisible();
  await owner.getByText('Hand it to').click();
  await owner.getByLabel('Choose a colleague').selectOption({ value: 'staff-admin' });
  await owner.getByRole('button', { name: 'Hand over' }).click();
  await expect(owner.getByText(/^Nadia K\. has this case/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Decide' })).toHaveCount(0);
  await expect(page.getByText('Assigned to Nadia K.')).toBeVisible();

  await switchTo(page.context(), 'owner');
  await page.reload();
  await owner.getByRole('button', { name: 'Give it back' }).click();
  await expect(owner.getByText(/^Nobody has it yet/)).toBeVisible();
  await switchTo(page.context(), 'moderator');
  await page.reload();
  await owner.getByRole('button', { name: 'Take this case' }).click();
  await expect(owner.getByText(/^You have this case/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Decide' })).toBeVisible();
});

test('a review is removed with a reason its writer reads, then restored', async ({
  page,
}, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/users/member-hatice');
  await page.getByRole('link', { name: 'Open the review about Layla' }).click();
  await expect(page.getByRole('heading', { name: 'About Layla', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Remove it' }).click();
  await expect(page.getByText('Choose or write a reason.')).toBeVisible();
  await page.getByLabel('Why, in words the writer will read').fill('It tells where she lives.');
  await page.getByRole('button', { name: 'Remove it' }).click();
  await expect(
    page.getByText('Removed. The writer sees why in her account, and can appeal.'),
  ).toBeVisible();
  const address = page.url();

  await switchToMember(page.context(), 'member-hatice');
  await page.goto('/account/notices');
  await expect(page.getByText('We removed your review of Layla')).toBeVisible();
  await page.goto('/account/reviews');
  await expect(page.getByText('Why: It tells where she lives.')).toBeVisible();
  await expect(page.getByText('Elif')).toHaveCount(0);

  await switchTo(page.context(), 'moderator');
  await page.goto(address);
  await page.getByLabel('Why you restore it (staff only)').fill('It names only the city');
  await page.getByRole('button', { name: 'Restore it' }).click();
  await expect(page.getByText('Restored. Everyone sees it again.')).toBeVisible();
});

test('the writer of a removed review appeals, and someone else puts it back', async ({
  page,
}, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/users/member-maryam');
  await page.getByRole('link', { name: 'Open the review about Aisha' }).click();
  await expect(page.getByRole('heading', { name: 'About Aisha', level: 1 })).toBeVisible();
  const address = page.url().split('?')[0];
  await page.getByLabel('Why, in words the writer will read').fill('It names a street.');
  await page.getByRole('button', { name: 'Remove it' }).click();
  await expect(page.getByText('and can appeal.')).toBeVisible();

  await switchToMember(page.context(), 'member-maryam');
  await page.goto('/account/reviews');
  await page.getByRole('link', { name: 'Appeal: your review of Aisha' }).click();
  await expect(page.getByRole('heading', { name: 'This review was removed' })).toBeVisible();
  // The list she came from stays in the page, hidden.
  await expect(page.getByText('Why: It names a street.').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Send appeal' }).click();
  await expect(page.getByText('Write what we should know.')).toBeVisible();
  await page.getByLabel('What should we know?').fill('It names only the city.');
  await page.getByRole('button', { name: 'Send appeal' }).click();
  await expect(page.getByText(/^Appeal received/)).toBeVisible();

  await switchTo(page.context(), 'moderator');
  await page.goto(address);
  await expect(page.getByText('She appealed this. The appeal decides it.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore it' })).toHaveCount(0);
  const appeal = page
    .getByRole('region', { name: 'Appeal from Maryam' })
    .filter({ hasText: 'It names only the city.' });
  await page.goto('/admin/reports?show=appeals');
  await expect(appeal.getByText(/^You made the original decision/)).toBeVisible();

  await switchTo(page.context(), 'admin');
  await page.goto('/admin/reports?show=appeals');
  await appeal.getByRole('button', { name: 'Put it back' }).click();
  await expect(appeal.getByText('Upheld')).toBeVisible();

  await switchToMember(page.context(), 'member-maryam');
  await page.goto('/account/notices');
  await expect(
    page.getByText('Your appeal was upheld. Your review of Aisha is back'),
  ).toBeVisible();
});

test('an admin plans a shift and removes it', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await switchTo(page.context(), 'admin');
  await page.goto('/admin/staff');
  const form = page.getByRole('form', { name: 'Add a shift' });
  await form.getByLabel('Person').selectOption({ label: 'Mariam A.' });
  await form.getByLabel('Day').fill('2031-03-04');
  await form.getByLabel('From').fill('08:00');
  await form.getByLabel('To', { exact: true }).fill('23:00');
  await form.getByRole('button', { name: 'Add shift' }).click();
  await expect(form.getByText('A shift is 12 hours at most.')).toBeVisible();
  // React clears a form once its action ran, so she fills it again.
  await form.getByLabel('Person').selectOption({ label: 'Mariam A.' });
  await form.getByLabel('Day').fill('2031-03-04');
  await form.getByLabel('From').fill('08:00');
  await form.getByLabel('To', { exact: true }).fill('12:00');
  await form.getByRole('button', { name: 'Add shift' }).click();
  await expect(form.getByText('Added.')).toBeVisible();
  const mariam = page.getByRole('region', { name: 'Mariam A.' });
  await mariam.getByText(/^Show \d+ more shift/).click();
  const added = mariam.getByRole('button', { name: /4 Mar, 08:00 – 12:00/ });
  await added.click();
  await expect(added).toHaveCount(0);
});

test('trips and events have their own tables', async ({ page }) => {
  await page.goto('/admin/posts?show=live');
  const trips = page.getByRole('region', { name: /^Trips \(\d+\)$/ });
  const events = page.getByRole('region', { name: /^Events \(\d+\)$/ });
  const open = { trip: 'a[href^="/admin/posts/plan/"]', event: 'a[href^="/admin/posts/event/"]' };
  await expect(trips.locator(open.trip).first()).toBeVisible();
  await expect(trips.locator(open.event)).toHaveCount(0);
  await expect(events.locator(open.event).first()).toBeVisible();
  await expect(events.locator(open.trip)).toHaveCount(0);
});

test('a table shows seven rows, and arrows lead to the others', async ({ page }, info) => {
  desktopOnly(info.project.name);
  // Refused long ago, so other tests' events stay on the first page.
  const { db, pool } = openDb(e2eEnv.DATABASE_URL, 1);
  try {
    const [like] = await db.select().from(schema.events).limit(1);
    await db.insert(schema.events).values(
      Array.from({ length: 9 }, (_, i) => ({
        ...like,
        id: `event-paging-${i + 1}`,
        title: `Paging ${i + 1}`,
        organizerId: 'member-aisha',
        state: 'rejected' as const,
        rejectionReason: 'Test',
        rejectedBy: 'staff-moderator',
        createdAt: new Date(Date.UTC(2020, 0, 20 - i)),
      })),
    );
  } finally {
    await pool.end();
  }
  await page.goto('/admin/posts?show=refused');
  const events = page.getByRole('region', { name: /^Events \(\d+\)$/ });
  const rows = events.locator('tbody tr');
  await expect(rows).toHaveCount(7);
  await expect(events.getByText(/^1–7 of \d+ rows$/)).toBeVisible();
  await expect(events.getByRole('link', { name: 'Previous page of Events' })).toHaveCount(0);
  await events.getByRole('link', { name: 'Next page of Events' }).click();
  await expect(events.getByText(/^8–\d+ of \d+ rows$/)).toBeVisible();
  await expect(rows.last()).toContainText('Paging 9');
  await expect(events.getByRole('link', { name: 'Next page of Events' })).toHaveCount(0);
  await events.getByRole('link', { name: 'Previous page of Events' }).click();
  await expect(events.getByText(/^1–7 of \d+ rows$/)).toBeVisible();
});

/** Old closed reports of its own: other tests close and send reports while this one runs. */
async function addDismissedReports() {
  const { db, pool } = openDb(e2eEnv.DATABASE_URL, 1);
  try {
    const [like] = await db.select().from(schema.reports).limit(1);
    await db
      .insert(schema.reports)
      .values(
        Array.from({ length: 9 }, (_, i) => ({
          ...like,
          id: `report-paging-${i + 1}`,
          reference: `RPT-PAGING-${i + 1}`,
          pictures: null,
          urgent: false,
          status: 'dismissed' as const,
          outcome: null,
          assignedTo: null,
          createdAt: new Date(Date.UTC(2020, 0, 20 - i)),
        })),
      )
      .onConflictDoNothing();
  } finally {
    await pool.end();
  }
}

for (const { path, name, kept } of [
  { path: '/admin/users?status=active', name: 'Users', kept: /status=active/ },
  { path: '/admin/bookings', name: 'Bookings', kept: /page=2/ },
  { path: '/admin/reports?show=dismissed', name: 'Reports and appeals', kept: /show=dismissed/ },
]) {
  test(`${name}: seven rows at a time, and the filter stays on`, async ({ page }) => {
    if (path.startsWith('/admin/reports')) await addDismissedReports();
    await page.goto(path);
    const links = page.locator('main table tbody tr a');
    await expect(links).toHaveCount(7);
    const hrefs = () => links.evaluateAll((all) => all.map((a) => a.getAttribute('href')));
    const first = await hrefs();
    await page.getByRole('link', { name: `Next page of ${name}` }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page).toHaveURL(kept);
    await expect(page.getByText(/^8–\d+ of \d+ rows$/)).toBeVisible();
    const second = await hrefs();
    expect(second.length).toBeGreaterThan(0);
    expect(second.filter((href) => first.includes(href))).toEqual([]);
  });
}

test('every other staff table says which rows it shows, seven at most', async ({ page }) => {
  await switchTo(page.context(), 'admin');
  for (const path of [
    '/admin',
    '/admin/listings?show=live',
    '/admin/listings/hosts',
    '/admin/verifications',
    '/admin/flagged',
    '/admin/audit',
  ]) {
    await page.goto(path);
    const counter = page.getByText(/^1–\d+ of \d+ rows?$/);
    await expect(counter, path).toBeVisible();
    const shown = Number((await counter.textContent())!.match(/–(\d+)/)![1]);
    expect(shown, path).toBeLessThanOrEqual(7);
    await expect(page.locator('main table.tbl tbody tr:not(.grp)'), path).toHaveCount(shown);
  }
});

test('the audit log keeps its filters from page to page', async ({ page }) => {
  const { db, pool } = openDb(e2eEnv.DATABASE_URL, 1);
  try {
    await db
      .insert(schema.auditLog)
      .values(
        // All at the same time: the order must still hold.
        Array.from({ length: 9 }, (_, i) => ({
          id: `audit-paging-${i + 1}`,
          at: new Date(Date.UTC(2020, 0, 1)),
          staffId: 'staff-admin',
          action: 'rules' as const,
          about: `Paging row ${i + 1}`,
        })),
      )
      .onConflictDoNothing();
  } finally {
    await pool.end();
  }
  await switchTo(page.context(), 'admin');
  await page.goto('/admin/audit?action=rules&about=Paging+row');
  const rows = page.locator('main table tbody tr');
  await expect(page.getByText('1–7 of 9 rows')).toBeVisible();
  await expect(rows.first()).toContainText('Paging row 1');
  await page.getByRole('link', { name: 'Next page of Audit log' }).click();
  await expect(page).toHaveURL(/action=rules&about=Paging\+row&page=2/);
  await expect(page.getByText('8–9 of 9 rows')).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(rows.last()).toContainText('Paging row 9');
  await expect(page.getByLabel('Case or user')).toHaveValue('Paging row');
});
