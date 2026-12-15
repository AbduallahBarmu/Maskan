import { expect, test } from '@playwright/test';

test('a verified member sends a booking request', async ({ page }) => {
  await page.goto('/listing/room-near-university');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Room near the university');
  await page
    .getByRole('link', { name: 'Request to book' })
    .and(page.locator(':visible'))
    .first()
    .click();

  await expect(page.getByRole('heading', { name: 'Request to stay with Maryam' })).toBeVisible();
  await expect(page.getByText('2 months × $260')).toBeVisible();

  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Write a short message. Maryam reads it')).toBeVisible();
  await expect(page.getByText('Tick the box to accept the rules.')).toBeVisible();

  await page.getByLabel('Message to Maryam').fill('Salam, I start a Turkish course in January.');
  await page.getByLabel('I accept the house rules and the cancellation policy').check();
  await page.getByRole('button', { name: 'Send request' }).click();

  await expect(page.getByRole('heading', { name: 'Waiting for Maryam' })).toBeVisible();
  await expect(page.getByText(/^Reference MSK-\d{4}$/)).toBeVisible();
});

test('the Arabic listing reads right to left', async ({ page }) => {
  await page.goto('/ar/listing/room-near-university');
  // Wait for the page itself: while it streams, its loading shell is briefly there too.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('غرفة قريبة من الجامعة');
  const root = page.locator('.mh');
  await expect(root).toHaveAttribute('dir', 'rtl');
  await expect(root).toHaveAttribute('lang', 'ar');
  await expect(page.getByText('260 دولارًا').first()).toBeVisible();
});
