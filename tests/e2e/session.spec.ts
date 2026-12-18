import { expect, test, type Page } from '@playwright/test';
import { signedOut } from './support/session';

/** The menus, on desktop (header) and phone (header and bottom tab bar). */
/** A menu link by its name; Messages may also say how many are unread ("Messages 2 unread messages"). */
const menuLink = (page: Page, name: string) =>
  page
    .locator('header, .tabbar')
    .getByRole('link', { name: new RegExp(`^${name}( \\d+ unread messages?)?$`) })
    .filter({ visible: true });

test.describe('signed out', () => {
  test.use({ storageState: signedOut });

  test('visitors see the visitor menu on every page they can browse', async ({ page }) => {
    for (const path of ['/', '/search', '/listing/room-near-university', '/plans', '/events']) {
      await page.goto(path);
      await expect(menuLink(page, 'Join')).toBeVisible();
      await expect(menuLink(page, 'Messages')).toHaveCount(0);
    }
  });

  test('members-only pages ask her to sign in, then bring her back', async ({ page }) => {
    await page.goto('/messages');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fmessages$/);
    await page.getByLabel('Email or phone number').fill('layla@maskan.com');
    await page.getByLabel('Password').fill('salam-istanbul');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/messages$/);
    await expect(menuLink(page, 'Messages')).toBeVisible();
  });

  test('the admin console is not found for visitors', async ({ page }) => {
    const response = await page.goto('/admin');
    expect(response?.status()).toBe(404);
  });

  test('a plan asks visitors to sign in before joining', async ({ page }) => {
    await page.goto('/plans/umrah-season');
    await expect(
      page.getByRole('heading', { name: 'Sign in to post or join a plan' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask to join' })).toHaveCount(0);
  });
});

test('members see the member menu everywhere, the landing page included', async ({ page }) => {
  for (const path of ['/', '/search', '/plans', '/account']) {
    await page.goto(path);
    await expect(menuLink(page, 'Messages')).toBeVisible();
    await expect(menuLink(page, 'Join')).toHaveCount(0);
  }
});

test.describe('signing out', () => {
  // Signing out ends the session in the database: sign in first, so the session the
  // other tests share stays.
  test.use({ storageState: signedOut });

  test('ends the session and brings back the visitor menu', async ({ page, context }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email or phone number').fill('layla@maskan.com');
    await page.getByLabel('Password').fill('salam-istanbul');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    const session = (await context.cookies()).find((c) => c.name === 'maskan.session_token');
    expect(session?.httpOnly).toBe(true);

    await page.goto('/account');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(menuLink(page, 'Join')).toBeVisible();
    expect((await context.cookies()).some((c) => c.name === 'maskan.session_token')).toBe(false);

    // The old cookie no longer opens anything, even if someone kept a copy.
    await context.addCookies([session!]);
    await page.goto('/messages');
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
