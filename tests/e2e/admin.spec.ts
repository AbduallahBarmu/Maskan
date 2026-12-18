import { expect, test } from '@playwright/test';
import { totpCode, totpStep } from '../../src/lib/totp';
import { signedInAs, signedOut, switchTo, switchToMember } from './support/session';

// The admin console (Stage 1.8). Signed in as Elif, the Moderator test account, unless a
// test switches to Nadia, the Admin (supervisor) test account.
test.use({ storageState: signedInAs('moderator') });

const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

test('the overview shows what waits for a person, urgent first', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: /, Elif$/, level: 1 })).toBeVisible();
  await expect(page.getByText('Urgent reports', { exact: true })).toBeVisible();
  const urgent = page.getByRole('table', { name: 'Answer within 4 hours' });
  await expect(urgent.getByRole('row')).not.toHaveCount(1);
  await expect(urgent.getByText('Urgent').first()).toBeVisible();
});

test('a moderator cannot ban: she holds and sends the case to a supervisor', async ({ page }) => {
  await page.goto('/admin/users/member-selin/ban');
  await expect(page.getByRole('heading', { name: 'Only a supervisor can ban' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Put on hold instead' })).toBeVisible();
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

test('reading a reported chat is a choice, and it is logged', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/content/chat/thread-selin');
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
  await expect(page.getByText('Nur is verified. She was told by email and text.')).toBeVisible();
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

test('moderation rules: read-only for a moderator, a supervisor adds a word', async ({
  page,
}, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/rules');
  await expect(
    page.getByText('Only a supervisor can change these rules. You can read them.'),
  ).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Add a word or phrase' })).toHaveCount(0);
  await switchTo(page.context(), 'admin');
  await page.reload();
  await page.getByRole('textbox', { name: 'Add a word or phrase' }).fill('meet me alone');
  await page.getByRole('button', { name: 'Add' }).first().click();
  await expect(page.getByRole('button', { name: 'Remove meet me alone' })).toBeVisible();
});

test('an appeal is decided by someone other than who banned', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/admin/appeals');
  const appeal = page.getByRole('region', { name: 'Appeal from Rania' });
  await expect(appeal.getByText('Only a supervisor can reverse a ban.')).toBeVisible();
  await switchTo(page.context(), 'admin');
  await page.reload();
  await appeal.getByRole('button', { name: 'Change to a warning' }).click();
  await expect(appeal.getByText('Changed to a warning').first()).toBeVisible();
});

test('the top search opens a case by its number', async ({ page }) => {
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
