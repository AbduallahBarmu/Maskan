import { expect, test } from '@playwright/test';

test('the Trips tab shows her own plans first, marked as hers', async ({ page }) => {
  await page.goto('/home');
  await page.getByRole('navigation').getByRole('link', { name: 'Trips' }).first().click();
  await expect(page).toHaveURL(/\/plans$/);
  await expect(page.getByRole('heading', { name: 'Travel plans', level: 1 })).toBeVisible();

  const cards = page.locator('article');
  // Layla posted the Casablanca plan: first, hers to manage, nothing to report or join.
  const own = cards.filter({ has: page.getByRole('heading', { name: 'Casablanca → Istanbul' }) });
  // (Other tests may post plans as her at the same time, so check that it is one of hers.)
  await expect(cards.first()).toContainText('You posted this');
  await expect(own.getByText('You posted this')).toBeVisible();
  await expect(own.getByRole('link', { name: 'Report' })).toHaveCount(0);
  await expect(own.getByRole('link', { name: 'Manage plan: Casablanca → Istanbul' })).toBeVisible();

  // She is in Fatima's Cappadocia plan: it shows, and says so.
  const joined = cards.filter({
    has: page.getByRole('heading', { name: 'Istanbul → Cappadocia → Bursa' }),
  });
  await expect(joined.getByText('You are in')).toBeVisible();

  // Her own plan page lets her manage it, never ask to join it.
  await own.getByRole('link', { name: 'Manage plan: Casablanca → Istanbul' }).click();
  await expect(page).toHaveURL(/\/plans\/casablanca-study$/);
  await expect(page.getByRole('button', { name: 'Ask to join' })).toHaveCount(0);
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
