import { expect, test, type Locator, type Page } from '@playwright/test';
import { signedOut } from './support/session';
import { sampleDay } from './support/dates';

test('the hero has no search form and Home still leads to every stay', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Stay with sisters');
  await expect(page.getByRole('search')).toHaveCount(0);
  // The notebook button never stands still, so do not wait for that: click it as it moves.
  await page.getByRole('link', { name: 'Find a stay' }).first().click({ force: true });
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('heading', { name: 'Hosts in Istanbul' })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(4);
});

/** The hosts on the stay cards, in order: each card's link names its host. */
function hostsShown(page: Page) {
  return page
    .locator('.rcard a.rlink')
    .evaluateAll((links) =>
      links.map((a) => /hosted by (.+)$/.exec(a.getAttribute('aria-label') ?? '')?.[1] ?? ''),
    );
}

/** The filters: the sidebar on wide screens, the sheet (opened here) on phones. */
async function openFilters(page: Page, isMobile: boolean): Promise<Locator> {
  if (!isMobile) return page.getByRole('complementary', { name: 'Filter by' });
  await page.getByRole('button', { name: 'All filters' }).click();
  return page.getByRole('dialog', { name: 'All filters' });
}

test('every stay card is one link to its stay, with only the short facts', async ({ page }) => {
  await page.goto('/search');
  const cards = page.locator('.rcard');
  await expect(cards).toHaveCount(4);
  for (const card of await cards.all()) {
    await expect(card.getByRole('link')).toHaveCount(1);
    await expect(card.getByRole('link', { name: /^View: .+, hosted by / })).toHaveCount(1);
    await expect(card.getByRole('link', { name: /Book now|Report/ })).toHaveCount(0);
  }
  // The room's name, who lives in the home, the kind of room and the host show on the card.
  const maryams = page.locator('.rcard', { hasText: 'Hosted by Maryam' });
  await expect(maryams.getByText('Room near the university')).toBeVisible();
  await expect(maryams.getByText('Fatih, Istanbul')).toBeVisible();
  await expect(maryams.getByText('Private room')).toBeVisible();
  await expect(cards.getByText('Fully women-only home')).not.toHaveCount(0);
  await expect(cards.getByText('Women-only when scheduled')).not.toHaveCount(0);
  // The other facts, checks and replies are on the stay's own page, not the card.
  await expect(cards.getByText('Hijabi host')).toHaveCount(0);
  await expect(cards.getByText(/Verified host|Trusted host/)).toHaveCount(0);
  await expect(cards.locator('h3')).toHaveCount(0);
  // Booking and reporting are on the stay's own page; the whole card opens it.
  await cards.first().locator('.rprice').click();
  await expect(page).toHaveURL(/\/listing\//);
  await expect(page.getByRole('link', { name: 'Report this listing' })).toBeVisible();
});

test('the page has no row of quick filters above the stays', async ({ page }) => {
  await page.goto('/search');
  await expect(page.getByRole('link', { name: 'Change' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Quick filters' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Hijabi host' })).toHaveCount(0);
});

test('free or paid and transport narrow results, and the empty state clears them', async ({
  page,
  isMobile,
}) => {
  await page.goto('/search');
  let filters = await openFilters(page, isMobile);
  await filters.getByLabel('Free hosting').check();
  await filters.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('1 stay', { exact: true })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(1);

  // Free and Paid together mean either.
  filters = await openFilters(page, isMobile);
  await filters.getByLabel('Free hosting').check();
  await filters.getByLabel('Paid').check();
  await filters.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);

  // Zeynep's free room is 14 minutes from a stop, so both together find nothing.
  filters = await openFilters(page, isMobile);
  await filters.getByLabel('Free hosting').check();
  await filters.getByLabel('Near tram or metro').check();
  await filters.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('heading', { name: 'No stays match your search' })).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);
});

test('Clear filters clears the dates too, and keeps the city', async ({ page }) => {
  await page.goto(`/search?city=Istanbul&in=${sampleDay(45)}&out=${sampleDay(49)}&type=shared`);
  await expect(page.locator('.rcard')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL(/\/search\?city=Istanbul$/);
  await expect(page.locator('.rcard')).toHaveCount(4);
});

test('the filters in the address still find what hosts answered', async ({ page }) => {
  // The pills are gone from the page; links that carry them keep working.
  await page.goto('/search?f=hijabi');
  await expect.poll(() => hostsShown(page)).toEqual(['Maryam', 'Hatice']);
  await page.goto('/search?f=familyFriendly');
  await expect.poll(() => hostsShown(page)).toEqual(['Zeynep']);
  await page.goto('/search?f=longTerm');
  await expect(page.locator('.rcard')).toHaveCount(3);
  await page.goto('/search?f=metro');
  await expect.poll(() => hostsShown(page)).toEqual(['Maryam', 'Hatice', 'Sena']);
  await page.goto('/search?f=masjid');
  await expect(page.locator('.rcard').first()).toBeVisible();
});

test('the sidebar filters apply only when she presses Apply filters', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones open the filters in a sheet');
  await page.goto('/search');
  const sidebar = page.getByRole('complementary', { name: 'Filter by' });
  for (const gone of ['Amenities', 'Host verification', 'More', 'Area', 'Host speaks']) {
    await expect(sidebar.getByText(gone, { exact: true })).toHaveCount(0);
  }
  for (const group of ['Where', 'Dates', 'Hosting', 'Stay type', 'Price range', 'Transportation']) {
    await expect(sidebar.getByRole('group', { name: group })).toBeVisible();
  }
  await sidebar.getByLabel('Shared room').check();
  await expect(sidebar.getByText(/stays? match/)).toHaveCount(0);
  await expect(page.locator('.rcard')).toHaveCount(4);
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.locator('.rcard')).toHaveCount(0);

  await sidebar.getByRole('button', { name: 'Reset all' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);
  await expect(sidebar.getByLabel('Shared room')).not.toBeChecked();

  // Dollars per night: monthly prices count as a 30th; lira stays drop out.
  await sidebar.getByRole('slider', { name: 'Highest price, in US dollars' }).fill('20');
  await expect(sidebar.getByText(/^\$0 – \$20 \/ night$/)).toBeVisible();
  await expect(sidebar.getByText('About $0 to $600 a month')).toBeVisible();
  await expect(page.getByText(/^Your price range hides stays/)).toHaveCount(0);
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText(/^Your price range hides stays/)).toBeVisible();
  await expect.poll(() => hostsShown(page)).toEqual(['Maryam', 'Zeynep']);
  await sidebar.getByRole('button', { name: 'Reset all' }).click();

  // Dates: a stay booked on any of the nights is left out (Maryam's, days 25 to 84).
  const [checkIn, checkOut] = [sampleDay(45), sampleDay(49)];
  await sidebar.getByLabel('Check in').fill(checkIn);
  await expect(sidebar.getByText('Choose both check in and check out')).toBeVisible();
  await sidebar.getByLabel('Check out').fill(checkOut);
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(new RegExp(`in=${checkIn}&out=${checkOut}`));
  await expect.poll(() => hostsShown(page)).toEqual(['Zeynep', 'Hatice', 'Sena']);

  // Where: another city from the list.
  await sidebar.getByText('Cairo', { exact: true }).click();
  await expect(sidebar.getByRole('radio', { name: 'Cairo' })).toBeChecked();
  await sidebar.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('heading', { name: 'Hosts in Cairo' })).toBeVisible();
  await expect(page.locator('.rcard')).toHaveCount(0);
  await sidebar.getByText('Istanbul', { exact: true }).click();
  await expect(sidebar.getByRole('radio', { name: 'Istanbul' })).toBeChecked();
  await sidebar.getByRole('button', { name: 'Reset all' }).click();
  await expect(page.locator('.rcard')).toHaveCount(4);

  // Wide screens always show the filters: no All filters button.
  await expect(page.getByRole('button', { name: 'All filters' })).toBeHidden();
  await expect(sidebar).toBeVisible();
});

test('on a phone, All filters opens a sheet that applies when she presses Apply', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Wide screens show the filters in a sidebar');
  await page.goto('/search');
  await expect(page.getByRole('complementary', { name: 'Filter by' })).toBeHidden();
  await page.getByRole('button', { name: 'All filters' }).click();
  const dialog = page.getByRole('dialog', { name: 'All filters' });
  await expect(dialog.getByRole('button', { name: 'Reset all' })).toBeVisible();
  await dialog.getByRole('slider', { name: 'Highest price, in US dollars' }).fill('20');
  await dialog.getByRole('button', { name: 'Apply filters' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => hostsShown(page)).toEqual(['Maryam', 'Zeynep']);
});

test('the bookmark saves on its own and the keyboard reaches the card, then its bookmark', async ({
  page,
}) => {
  await page.goto('/search');
  const card = page.locator('.rcard').first();
  const link = card.getByRole('link');
  await link.focus();
  await page.keyboard.press('Tab');
  await expect(card.getByRole('button', { name: /^Save / })).toBeFocused();
});

test('the bookmark saves a stay to her account', async ({ page, isMobile }) => {
  // Desktop and phone run at once on one database: each saves a different stay.
  const [host, title] = isMobile
    ? ['Hatice', 'Guesthouse near Sultanahmet']
    : ['Zeynep', 'Family spare room'];
  await page.goto('/search');
  const bookmark = page.getByRole('button', { name: `Save ${host}’s stay` });
  // The bookmark fills at once; wait until the server has kept it before leaving the page.
  const saving = page.waitForResponse((r) => r.request().method() === 'POST');
  await bookmark.click();
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
  await saving;
  // Its tick is drawn.
  await expect(bookmark.locator('.btn-mark-tick')).toHaveCSS('stroke-dashoffset', '0px');
  await page.goto('/account');
  const saved = page.getByRole('region', { name: 'Saved stays' });
  await expect(saved).toContainText(title);

  await page.goto('/search');
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
  const removing = page.waitForResponse((r) => r.request().method() === 'POST');
  await bookmark.click();
  await expect(bookmark).toHaveAttribute('aria-pressed', 'false');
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

test('the main page shows our covenant to everyone', async ({ page }) => {
  await page.goto('/');
  const covenant = page.getByRole('region', { name: /Built on amanah/ });
  await expect(covenant).toBeVisible();
  for (const title of ['Verified sisters only', 'Prayer-friendly homes', 'Sisterhood first']) {
    await expect(covenant.getByRole('heading', { name: title })).toBeVisible();
  }
});

test('button text keeps its color under the mouse', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no mouse');
  for (const [path, name] of [
    ['/', 'Find a stay'],
    ['/', 'Read host guidelines'],
    ['/', 'Read our guidelines'],
    ['/plans', 'Post a travel plan'],
    ['/plans', 'Events'],
    ['/listing/room-near-university', 'Request to book'],
  ]) {
    await page.goto(path);
    const label = page.getByRole('main').getByText(name, { exact: true }).first();
    // The notebook buttons never stand still, so do not wait for that.
    await label.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const color = () => label.evaluate((el) => getComputedStyle(el).color);
    const before = await color();
    await label.hover({ force: true });
    await page.waitForTimeout(300);
    expect(await color(), name).toBe(before);
  }
});

test('each door on the main page opens its own page', async ({ page }) => {
  for (const [name, url] of [
    ['Stay', /\/search/],
    ['Travel together', /\/plans/],
    ['Belong', /\/events/],
  ] as const) {
    await page.goto('/');
    // The photo is part of the link.
    const door = page.locator('.hm-door').filter({
      has: page.getByRole('heading', { name, exact: true }),
    });
    await door.click({ position: { x: 120, y: 200 } });
    await expect(page).toHaveURL(url);
  }
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('the bookmark asks a visitor to sign in first', async ({ page }) => {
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

  test('visitors see our covenant, then hosting, and last the invitation to join', async ({
    page,
  }) => {
    await page.goto('/');
    // The page arrives in parts: read the order once the last one is in place.
    await expect(page.locator('#welcome')).toBeVisible();
    const order = await page
      .getByRole('main')
      .locator('.covenant, .hosts, .welcome')
      .evaluateAll((sections) =>
        sections.map((s) => ['covenant', 'hosts', 'welcome'].find((c) => s.classList.contains(c))),
      );
    expect(order).toEqual(['covenant', 'hosts', 'welcome']);
    // The top of the page only offers to find a stay: joining is asked once, at the end.
    await expect(page.locator('.hm-hero').getByRole('link')).toHaveText(['Find a stay']);
    await expect(page.getByRole('main').getByRole('link', { name: 'Join Maskan' })).toHaveCount(1);
  });
});

test('with nothing found, the only way on is Clear filters', async ({ page }) => {
  await page.goto('/search?city=Cairo');
  const empty = page.locator('.rmain');
  await expect(empty.getByRole('heading', { name: 'No stays match your search' })).toBeVisible();
  await expect(empty.getByRole('button', { name: 'Clear filters' })).toBeVisible();
  await expect(empty.getByText('Tell me when one is added')).toHaveCount(0);
  await expect(empty.getByText('Post a travel plan')).toHaveCount(0);
});

test('Home shows a member her next stay', async ({ page }) => {
  await page.goto('/');
  const stay = page.getByRole('region', { name: /^Your (next stay|stay now)$/ });
  await stay.getByRole('link', { name: 'Open stay' }).click();
  await expect(page).toHaveURL(/\/account\/stays\/.+/);
});

test.describe('a visitor on a phone', () => {
  test.use({ storageState: signedOut });

  test('has a menu at the bottom, with a way to sign in', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Your next stay' })).toHaveCount(0);
    const bar = page.locator('.tabbar');
    if (!isMobile) return expect(bar).toBeHidden();
    await expect(bar.getByRole('link')).toHaveText(['Stays', 'Trips', 'Events', 'Sign in']);
    await bar.getByRole('link', { name: 'Events' }).click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(bar.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page');
    await bar.getByRole('link', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
  });
});
