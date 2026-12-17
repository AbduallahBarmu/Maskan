import { expect, test } from '@playwright/test';

test('landing search opens stays in the chosen city', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Stay with sisters');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/\/search\?city=Istanbul/);
  await expect(page.getByRole('heading', { name: 'Stays in Istanbul' })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(4);
});

test('quick filters narrow results and the empty state clears them', async ({ page }) => {
  await page.goto('/search');
  const chips = page.getByRole('group', { name: 'Quick filters' });
  await chips.getByRole('button', { name: 'Free' }).click();
  await expect(page.getByText('1 stay', { exact: true })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(1);

  await chips.getByRole('button', { name: 'Instant book' }).click();
  await expect(page.getByRole('heading', { name: 'No stays match these dates yet' })).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);
});

test('the sidebar filters apply only when she presses Show', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones open the filters in a sheet');
  await page.goto('/search');
  await expect(page.getByRole('button', { name: 'All filters' })).toBeHidden();
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  await sidebar.getByLabel('Trusted hosts only').check();
  await expect(page.locator('.rcard')).toHaveCount(4);
  await sidebar.getByRole('button', { name: 'Show 1 stay' }).click();
  await expect(page.locator('.rcard')).toHaveCount(1);
  await expect(page.locator('.rcard')).toContainText('Guesthouse near Sultanahmet');

  // A chip is applied at once, and the sidebar shows it ticked.
  await page
    .getByRole('group', { name: 'Quick filters' })
    .getByRole('button', { name: 'Halal kitchen' })
    .click();
  await expect(sidebar.getByLabel('Halal kitchen')).toBeChecked();

  await sidebar.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);
  await expect(sidebar.getByLabel('Trusted hosts only')).not.toBeChecked();
});

test('on a phone, All filters opens a sheet that applies when she presses Show', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Wide screens show the filters in a sidebar');
  await page.goto('/search');
  await expect(page.getByRole('complementary', { name: 'Filters' })).toBeHidden();
  await page.getByRole('button', { name: 'All filters' }).click();
  const dialog = page.getByRole('dialog', { name: 'All filters' });
  await dialog.getByLabel('Trusted hosts only').check();
  await dialog.getByRole('button', { name: 'Show 1 stay' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.rcard')).toHaveCount(1);
  await expect(page.locator('.rcard')).toContainText('Guesthouse near Sultanahmet');
});

test('stays show no map', async ({ page }) => {
  await page.goto('/search');
  await expect(page.locator('.rcard')).toHaveCount(4);
  await expect(page.getByRole('region', { name: 'Map of approximate areas' })).toHaveCount(0);
});

test('the main page ends with our covenant, after the community section', async ({ page }) => {
  await page.goto('/');
  const covenant = page.getByRole('region', { name: /Built on amanah/ });
  await expect(covenant).toBeVisible();
  for (const title of ['Verified sisters only', 'Prayer-friendly homes', 'Sisterhood first']) {
    await expect(covenant.getByRole('heading', { name: title })).toBeVisible();
  }
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('visitors see the community section, the divider, then our covenant', async ({ page }) => {
    await page.goto('/');
    const order = await page.evaluate(() => {
      const welcome = document.querySelector('#welcome');
      const covenant = document.querySelector('.covenant');
      const divider = covenant?.previousElementSibling;
      return {
        divider: divider?.classList.contains('gdiv') ?? false,
        welcomeFirst: Boolean(welcome && covenant && welcome.compareDocumentPosition(covenant) & 4),
        welcomeBeforeDivider: welcome?.nextElementSibling === divider,
      };
    });
    expect(order).toEqual({ divider: true, welcomeFirst: true, welcomeBeforeDivider: true });
  });
});
