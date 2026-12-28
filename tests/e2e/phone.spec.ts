import { expect, test } from '@playwright/test';

test.describe('phone layout', () => {
  test.skip(({ isMobile }) => !isMobile, 'Phone-only checks');

  test('members get the bottom tab bar on search', async ({ page }) => {
    await page.goto('/search');
    const tabbar = page.locator('.tabbar');
    await expect(tabbar).toBeVisible();
    await expect(tabbar.getByRole('link', { name: 'Stays' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(tabbar.getByRole('link', { name: 'Events' })).toBeVisible();
  });

  test('the price and her place in an event come before the rest', async ({ page }) => {
    await page.goto('/listing/room-near-university/request');
    await expect(page.locator('.rq-total')).toBeVisible();
    const total = await page.locator('.rq-total').boundingBox();
    const send = await page.getByRole('button', { name: 'Send request' }).boundingBox();
    expect(total!.y).toBeLessThan(send!.y);
    await page.goto('/events');
    const event = page.locator('main a[href^="/events/"]:not([href*="new"])').first();
    await page.goto((await event.getAttribute('href'))!);
    await expect(page.getByRole('heading', { name: 'About' })).toBeVisible();
    const place = await page.locator('.split-side').boundingBox();
    const about = await page.getByRole('heading', { name: 'About' }).boundingBox();
    expect(place!.y).toBeLessThan(about!.y);
  });

  test('a listing swaps the tab bar for the booking bar', async ({ page }) => {
    await page.goto('/listing/room-near-university');
    await expect(page.locator('.bookbar')).toBeVisible();
    await expect(page.locator('.tabbar')).toHaveCount(0);
  });
});
