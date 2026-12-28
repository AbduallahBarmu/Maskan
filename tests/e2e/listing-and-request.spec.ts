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
  await expect(page.getByText('2 months × $260').filter({ visible: true })).toBeVisible();

  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Write a short message. Maryam reads it')).toBeVisible();
  await expect(page.getByText('Tick the box to accept the rules.')).toBeVisible();

  await page.getByLabel('Message to Maryam').fill('Salam, I start a Turkish course in January.');
  await page.getByLabel('I accept the house rules and the cancellation policy').check();
  await page.getByRole('button', { name: 'Send request' }).click();

  await expect(page.getByRole('heading', { name: 'Waiting for Maryam' })).toBeVisible();
  await expect(page.getByText(/^Reference MSK-\d{4}$/)).toBeVisible();
});

test.describe('a visitor without an account (D-15)', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('sees the room, area, price and rules, never the host face or review names', async ({
    page,
  }) => {
    await page.goto('/listing/room-near-university');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Room near the university');
    await expect(
      page.getByRole('heading', { name: 'House rules and who lives here' }),
    ).toBeVisible();

    const hostCard = page.locator('section.card').filter({ hasText: 'Your host' });
    await expect(hostCard.getByRole('heading', { name: 'Maryam' })).toBeVisible();
    await expect(hostCard.locator('img')).toHaveCount(0);
    await expect(hostCard.getByRole('link', { name: 'Report host' })).toHaveCount(0);
    await expect(hostCard.getByRole('link', { name: 'Sign in to see them' })).toHaveAttribute(
      'href',
      '/sign-in?next=%2Flisting%2Froom-near-university',
    );

    const reviews = page.locator('section[aria-labelledby="reviews-heading"]');
    await expect(reviews.getByText('A verified guest').first()).toBeVisible();
    await expect(reviews.getByText('Aisha')).toHaveCount(0);
    await expect(reviews.getByRole('link', { name: 'Report review' })).toHaveCount(0);

    // Search cards carry no host face either.
    await page.goto('/search');
    await expect(page.locator('.rcard .av img')).toHaveCount(0);
  });
});

test('a member sees the host face and who wrote each review', async ({ page }) => {
  await page.goto('/listing/room-near-university');
  const hostCard = page.locator('section.card').filter({ hasText: 'Your host' });
  await expect(hostCard.getByRole('link', { name: 'Report host' })).toBeVisible();
  const reviews = page.locator('section[aria-labelledby="reviews-heading"]');
  await expect(reviews.getByText('Aisha').first()).toBeVisible();
});

test('the booking form opens on the same free dates as the room', async ({ page }) => {
  await page.goto('/listing/room-near-university');
  const dates = await page
    .locator('aside.book input[type="date"]')
    .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
  await page.goto('/listing/room-near-university/request');
  await expect(page.getByLabel('Check in')).toHaveValue(dates[0]);
  await expect(page.getByLabel('Check out')).toHaveValue(dates[1]);
});
