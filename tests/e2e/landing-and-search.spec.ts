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

test('all filters applies only when she presses Show', async ({ page }) => {
  await page.goto('/search');
  await page.getByRole('button', { name: 'All filters' }).click();
  const dialog = page.getByRole('dialog', { name: 'All filters' });
  await dialog.getByLabel('Trusted hosts only').check();
  await dialog.getByRole('button', { name: 'Show 1 stay' }).click();
  await expect(page.locator('.rcard')).toHaveCount(1);
  await expect(page.locator('.rcard')).toContainText('Guesthouse near Sultanahmet');
});
