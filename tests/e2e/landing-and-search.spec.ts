import { expect, test } from '@playwright/test';
import { sampleDay } from './support/dates';

test('the hero has no search form and Home still leads to every stay', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Stay with sisters');
  await expect(page.getByRole('search')).toHaveCount(0);
  await page.getByRole('link', { name: 'Find a stay' }).first().click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('heading', { name: 'Hosts in Istanbul' })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(4);
});

test('every stay card has one View button and nothing over its photo', async ({ page }) => {
  await page.goto('/search');
  const cards = page.locator('.rcard');
  await expect(cards).toHaveCount(4);
  for (const card of await cards.all()) {
    await expect(card.getByRole('link', { name: /^View: / })).toHaveCount(1);
    await expect(card.getByRole('link', { name: /Book now|Report/ })).toHaveCount(0);
  }
  await expect(cards.getByText('Verified sister')).toHaveCount(0);
  await expect(cards.getByText(/ · Istanbul$/)).toHaveCount(0);
  // Booking and reporting are on the stay's own page.
  await cards
    .first()
    .getByRole('link', { name: /^View: / })
    .click();
  await expect(page.getByRole('link', { name: 'Report this listing' })).toBeVisible();
});

test('pills narrow results at once and the empty state clears them', async ({ page }) => {
  await page.goto('/search');
  const pills = page.getByRole('group', { name: 'Quick filters' });
  await pills.getByRole('button', { name: 'Free hosting' }).click();
  await expect(pills.getByRole('button', { name: 'Free hosting' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('1 stay', { exact: true })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(1);

  // Zeynep's free room is 14 minutes from a stop, so both together find nothing.
  await pills.getByRole('button', { name: 'Near the metro' }).click();
  await expect(page.getByRole('heading', { name: 'No stays match these dates yet' })).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);
});

test('the design filters find what hosts answered', async ({ page }) => {
  await page.goto('/search');
  const pills = page.getByRole('group', { name: 'Quick filters' });
  const names = page.locator('.rcard .rname');
  await pills.getByRole('button', { name: 'Hijabi host' }).click();
  await expect(names).toHaveText(['Maryam', 'Hatice']);
  await pills.getByRole('button', { name: 'Hijabi host' }).click();
  await pills.getByRole('button', { name: 'Family-friendly' }).click();
  await expect(names).toHaveText(['Zeynep']);
  await pills.getByRole('button', { name: 'Family-friendly' }).click();
  await pills.getByRole('button', { name: 'Long-term stay OK' }).click();
  await expect(names).toHaveCount(3);
  await pills.getByRole('button', { name: 'Long-term stay OK' }).click();
  await pills.getByRole('button', { name: 'Near the metro' }).click();
  await expect(names).toHaveText(['Maryam', 'Hatice', 'Sena']);
});

test('the header has no city and dates bar, and the pills are the ten kept ones', async ({
  page,
}) => {
  await page.goto('/search');
  await expect(page.getByRole('link', { name: 'Change' })).toHaveCount(0);
  const pills = page.getByRole('group', { name: 'Quick filters' });
  await expect(pills.getByRole('button')).toHaveCount(10);
  await expect(pills.getByRole('button', { name: 'Private room' })).toHaveCount(0);
  await expect(pills.getByRole('button', { name: 'Instant book' })).toHaveCount(0);
});

test('the sidebar filters apply only when she presses Apply filters', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones open the filters in a sheet');
  await page.goto('/search');
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  for (const gone of ['Amenities', 'Host verification', 'More', 'Area', 'Host speaks']) {
    await expect(sidebar.getByText(gone, { exact: true })).toHaveCount(0);
  }
  await sidebar.getByLabel('Shared room').check();
  await expect(sidebar.getByText('No stays match')).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(4);
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.locator('.rcard')).toHaveCount(0);

  await sidebar.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);
  await expect(sidebar.getByLabel('Shared room')).not.toBeChecked();

  // Dollars per night: monthly prices count as a 30th; lira stays drop out.
  await sidebar.getByRole('spinbutton', { name: 'Highest price, in US dollars' }).fill('20');
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.locator('.rcard .rname')).toHaveText(['Maryam', 'Zeynep']);
  await sidebar.getByRole('button', { name: 'Clear all' }).click();

  // Dates: a stay booked on any of the nights is left out (Maryam's, days 25 to 84).
  const [checkIn, checkOut] = [sampleDay(45), sampleDay(49)];
  await sidebar.getByLabel('Check in').fill(checkIn);
  await expect(sidebar.getByText('Choose both check in and check out')).toBeVisible();
  await sidebar.getByLabel('Check out').fill(checkOut);
  // The count already knows which stays are free on these dates.
  await expect(sidebar.getByText('3 stays match')).toBeVisible();
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(new RegExp(`in=${checkIn}&out=${checkOut}`));
  await expect(page.locator('.rcard .rname')).toHaveText(['Zeynep', 'Hatice', 'Sena']);

  // Where: another city from the list.
  await sidebar.getByLabel('Where').selectOption('Cairo');
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('heading', { name: 'Hosts in Cairo' })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(0);
  await sidebar.getByLabel('Where').selectOption('Istanbul');
  await sidebar.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);

  // All filters hides and shows the sidebar on wide screens.
  await page.getByRole('button', { name: 'All filters' }).click();
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'All filters' }).click();
  await expect(sidebar).toBeVisible();
});

test('on a phone, All filters opens a sheet that applies when she presses Apply', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Wide screens show the filters in a sidebar');
  await page.goto('/search');
  await expect(page.getByRole('complementary', { name: 'Filters' })).toBeHidden();
  await page.getByRole('button', { name: 'All filters' }).click();
  const dialog = page.getByRole('dialog', { name: 'All filters' });
  await dialog.getByRole('spinbutton', { name: 'Highest price, in US dollars' }).fill('20');
  await dialog.getByRole('button', { name: 'Apply filters' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.rcard .rname')).toHaveText(['Maryam', 'Zeynep']);
});

test('the heart saves a stay to her account', async ({ page, isMobile }) => {
  // Desktop and phone run at once on one database: each saves a different stay.
  const [host, title] = isMobile
    ? ['Hatice', 'Guesthouse near Sultanahmet']
    : ['Zeynep', 'Family spare room'];
  await page.goto('/search');
  const heart = page.getByRole('button', { name: `Save ${host}’s stay` });
  // The heart turns at once; wait until the server has kept it before leaving the page.
  const saving = page.waitForResponse((r) => r.request().method() === 'POST');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await saving;
  await page.goto('/account');
  const saved = page.getByRole('region', { name: 'Saved stays' });
  await expect(saved).toContainText(title);

  await page.goto('/search');
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  const removing = page.waitForResponse((r) => r.request().method() === 'POST');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await removing;
  await page.goto('/account');
  // The other project's stay may still be saved: only this one must be gone.
  await expect(saved).not.toContainText(title);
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

  test('the heart asks a visitor to sign in first', async ({ page }) => {
    await page.goto('/search');
    await page.getByRole('button', { name: 'Save Zeynep’s stay' }).click();
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsearch/);
  });

  test('the browser tab and the phone home screen get the moon icon', async ({ page }) => {
    await page.goto('/');
    const icons = await page
      .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
      .evaluateAll((links) => links.map((l) => (l as HTMLLinkElement).href));
    expect(icons).toHaveLength(3);
    for (const href of icons) {
      const file = await page.request.get(href);
      expect(file.status(), href).toBe(200);
      expect(file.headers()['content-type'], href).toMatch(/^image\//);
    }
  });

  test('visitors see the community section, the divider, then our covenant', async ({ page }) => {
    await page.goto('/');
    // The page arrives in parts: read the order once both are in place.
    await expect(page.locator('#welcome')).toBeVisible();
    await expect(page.locator('.covenant')).toBeVisible();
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

test('"Tell me when one is added" is saved to her account', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Saves to a shared account: one project only.');
  await page.goto('/search?city=Cairo');
  await expect(page.getByRole('heading', { name: 'No stays match these dates yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Tell me when one is added' }).click();
  await expect(page.getByRole('button', { name: 'We will tell you' })).toBeDisabled();
  await expect(page.getByText('We will tell you when a stay in Cairo is added.')).toBeVisible();

  // Coming back, she is still on the list.
  await page.reload();
  await expect(page.getByRole('button', { name: 'We will tell you' })).toBeDisabled();

  await page.goto('/account');
  const alerts = page.getByRole('region', { name: 'Tell me when one is added' });
  await expect(alerts.getByText('A stay in Cairo')).toBeVisible();
  await expect(alerts.getByText(/Nothing new yet/)).toBeVisible();
  await alerts.getByRole('button', { name: 'Stop: A stay in Cairo' }).click();
  await expect(alerts).toHaveCount(0);
});

test.describe('a visitor', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('is asked to sign in before "Tell me"', async ({ page }) => {
    await page.goto('/search?city=Cairo');
    await expect(page.getByRole('link', { name: 'Tell me when one is added' })).toHaveAttribute(
      'href',
      /^\/sign-in\?next=/,
    );
  });
});
