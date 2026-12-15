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
  });

  test('a listing swaps the tab bar for the booking bar', async ({ page }) => {
    await page.goto('/listing/room-near-university');
    await expect(page.locator('.bookbar')).toBeVisible();
    await expect(page.locator('.tabbar')).toHaveCount(0);
  });
});
