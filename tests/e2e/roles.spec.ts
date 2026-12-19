import { expect, test, type Page } from '@playwright/test';
import { totpCode, totpStep } from '../../src/lib/totp';
import { samplePasswords } from '../../src/server/db/sample/members';
import { E2E_ADMIN_TOTP_KEY } from './support/env';
import { signedInAs, signedOut } from './support/session';

/** Signs in through the form, as a tester would. */
async function signIn(page: Page, contact: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email or phone number').fill(contact);
  await page.getByLabel('Password').fill(samplePasswords[contact]);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

const hostingLink = (page: Page) =>
  page.locator('header').getByRole('link', { name: 'Hosting', exact: true });
const myStays = (page: Page) =>
  page.getByRole('region', { name: 'Coming up' }).getByRole('link', { name: 'My stays' });
const hostingSection = (page: Page) => page.getByRole('heading', { name: 'Hosting', level: 2 });

test.describe('each test account signs in', () => {
  test.use({ storageState: signedOut });

  test('Guest: stays and trips, no hosting', async ({ page }) => {
    await signIn(page, 'layla@maskan.com');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/account');
    await expect(page.getByText(/^Traveler/)).toBeVisible();
    await expect(myStays(page)).toBeVisible();
    await page.goto('/account/hosting');
    await expect(page).toHaveURL(/\/no-access\/host$/);
    await expect(page.getByRole('heading', { name: 'Hosting is for hosts' })).toBeVisible();
  });

  test('Host: hosting, but does not book stays', async ({ page }) => {
    await signIn(page, 'maryam@maskan.com');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/account/hosting');
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
    await page.goto('/account');
    await expect(myStays(page)).toHaveCount(0);
    await page.goto('/listing/bright-room-by-the-sea/request');
    await expect(page).toHaveURL(/\/no-access\/traveler$/);
    await expect(
      page.getByRole('heading', { name: 'Booking stays is for travelers' }),
    ).toBeVisible();
  });

  test('Both: hosting and booking', async ({ page }) => {
    await signIn(page, 'sena@maskan.com');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/account/hosting/listings');
    await expect(page.getByText('Bright room by the sea')).toBeVisible();
    await page.goto('/account');
    await expect(page.getByText(/Host · Traveler|Traveler · Host/)).toBeVisible();
    await expect(myStays(page)).toBeVisible();
  });

  test('Admin: the admin console, not the member app', async ({ page }, info) => {
    // Her code works once per 30 seconds, so one project signs in with it.
    test.skip(info.project.name !== 'desktop', 'Uses the shared Admin authenticator code.');
    await signIn(page, 'admin@maskan.com');
    // Staff type the code from their authenticator app before the console opens.
    await expect(page).toHaveURL(/\/staff-check$/);
    await expect(
      page.getByRole('heading', { name: 'Enter your authenticator code' }),
    ).toBeVisible();
    await page
      .getByLabel('Code from your app')
      .fill(totpCode(E2E_ADMIN_TOTP_KEY, totpStep(new Date())));
    await page.getByRole('button', { name: 'Open the console' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(
      page.getByRole('heading', { name: /^Good (morning|afternoon|evening), Nadia$/, level: 1 }),
    ).toBeVisible();
    for (const path of ['/account', '/messages', '/account/hosting']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin$/);
    }
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('menus by account', () => {
  test('a guest has no Hosting link or section', async ({ page }) => {
    await page.goto('/account');
    await expect(myStays(page)).toBeVisible();
    await expect(hostingSection(page)).toHaveCount(0);
    await page.goto('/');
    await expect(
      page
        .locator('header, .tabbar')
        .getByRole('link', { name: 'Messages' })
        .filter({ visible: true }),
    ).toBeVisible();
    await expect(hostingLink(page)).toHaveCount(0);
  });

  test.describe('host', () => {
    test.use({ storageState: signedInAs('host') });
    test('a host finds hosting in her account, not in the header', async ({ page }) => {
      await page.goto('/');
      await expect(hostingLink(page)).toHaveCount(0);
      await page.goto('/account');
      await expect(hostingSection(page)).toBeVisible();
      // She hosts and runs an event, but does not travel: no Traveling side.
      await expect(page.getByRole('button', { name: 'Hosting', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Traveling', exact: true })).toHaveCount(0);
      await page
        .getByRole('region', { name: 'Hosting', exact: true })
        .getByRole('link', { name: 'Your listings' })
        .click();
      await expect(page).toHaveURL(/\/account\/hosting\/listings$/);
      await page.getByRole('link', { name: 'Your account' }).click();
      await expect(page).toHaveURL(/\/account$/);
    });
  });

  test.describe('members only', () => {
    test('members cannot open the admin console', async ({ page }) => {
      const response = await page.goto('/admin');
      // Not found, as for any address that does not exist: no hint the console is there.
      expect(response?.status()).toBe(404);
      await expect(page).toHaveURL(/\/admin$/);
    });
  });
});
