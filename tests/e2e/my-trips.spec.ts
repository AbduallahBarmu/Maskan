import { expect, test } from '@playwright/test';

test('the Trips tab opens travel plans, without her own plans', async ({ page }) => {
  await page.goto('/home');
  await page.getByRole('navigation').getByRole('link', { name: 'Trips' }).first().click();
  await expect(page).toHaveURL(/\/plans$/);
  await expect(page.getByRole('heading', { name: 'Travel plans', level: 1 })).toBeVisible();
  // Layla is in the Cappadocia plan, so it is on her account, not in the feed.
  await expect(page.getByRole('heading', { name: 'Istanbul → Cappadocia → Bursa' })).toHaveCount(0);
});

test('her account shows her stays, plans and events', async ({ page }) => {
  await page.goto('/account');
  const stays = page.getByRole('region', { name: 'My stays' });
  await expect(stays.getByText(/^Next: /)).toBeVisible();
  await stays.getByRole('link', { name: 'Open my stays' }).click();
  await expect(page).toHaveURL(/\/account\/stays$/);
  await expect(page.getByRole('heading', { name: 'My stays', level: 1 })).toBeVisible();

  await page.goto('/account');
  const plans = page.getByRole('region', { name: 'My travel plans' });
  await expect(plans.getByText('Istanbul → Cappadocia → Bursa')).toBeVisible();
  await expect(plans.getByText('You are in').first()).toBeVisible();
  const events = page.getByRole('region', { name: 'My events' });
  await expect(events.getByText('Halal food walk')).toBeVisible();
  await events.getByRole('link', { name: 'Open: Halal food walk' }).click();
  await expect(page).toHaveURL(/\/events\/food-walk$/);
});
