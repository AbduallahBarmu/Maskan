import { expect, test, type Page } from '@playwright/test';
import { signedOut } from './support/session';

/** The menus, on desktop (header) and phone (header and bottom tab bar). */
const menuLink = (page: Page, name: string) =>
  page
    .locator('header, .tabbar')
    .getByRole('link', { name, exact: true })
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
    await page.getByLabel('Email or phone number').fill('layla@example.com');
    await page.getByLabel('Password').fill('salam-istanbul');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/messages$/);
    await expect(menuLink(page, 'Messages')).toBeVisible();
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

test('signing out brings back the visitor menu', async ({ page, context }) => {
  // Its own copy of the session, so the other tests stay signed in.
  await page.goto('/account');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(menuLink(page, 'Join')).toBeVisible();
  expect((await context.cookies()).some((c) => c.name === 'maskan_session')).toBe(false);
});
