import { expect, test, type Page } from '@playwright/test';
import { dayMonth, sampleDay } from './support/dates';

const room = '/listing/room-near-university';

/** The calendar's button for a day; it turns the pages until the day shows. */
async function day(page: Page, iso: string) {
  const calendar = page.getByRole('region', { name: 'When the room is free' });
  const button = calendar.locator(`[data-day="${iso}"]`);
  for (let i = 0; i < 6 && !(await button.isVisible()); i++) {
    await calendar.getByRole('button', { name: 'Next month' }).click();
  }
  return button;
}

test('the photos are a carousel, and the map is gone', async ({ page }) => {
  await page.goto(room);
  const photos = page.getByRole('region', { name: 'Photos of the room' });
  await expect(photos.getByRole('listitem')).toHaveCount(3);
  await expect(photos.getByText('Photo 1 of 3')).toBeVisible();
  await photos.getByRole('button', { name: 'Next photo' }).click();
  await expect(photos.getByText('Photo 2 of 3')).toBeVisible();
  await photos.getByRole('button', { name: 'Next photo' }).click();
  await expect(photos.getByText('Photo 3 of 3')).toBeVisible();
  // After the last comes the first.
  await photos.getByRole('button', { name: 'Next photo' }).click();
  await expect(photos.getByText('Photo 1 of 3')).toBeVisible();

  await expect(page.locator('.mapbox')).toHaveCount(0);
  await expect(page.getByText('The exact address is shared after Maryam accepts')).toBeVisible();
});

test('the calendar shows real bookings and fills in the request', async ({ page }) => {
  await page.goto(room);
  // Booked from day 25 to 84: she is offered the first free nights after it.
  await expect(page.getByLabel('Check in', { exact: true })).toHaveValue(sampleDay(84));

  // And the calendar says so in words.
  const free = `Free from ${dayMonth(sampleDay(84), 'long')} ${sampleDay(84).slice(0, 4)}`;
  await expect(page.getByText(free, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Clear dates' }).click();
  await expect(page.getByText('Press the day you arrive.')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Choose dates' }).filter({ visible: true }).first(),
  ).toBeVisible();

  const from = await day(page, sampleDay(90));
  await expect(from).not.toHaveAttribute('aria-disabled');
  await from.click();
  await expect(page.getByText('Now press the day you leave.')).toBeVisible();
  await (await day(page, sampleDay(95))).click();
  await expect(page.getByText(/, 5 nights$/)).toBeVisible();
  await expect(page.getByLabel('Check out', { exact: true })).toHaveValue(sampleDay(95));

  // Typed dates that touch the booking are refused before she writes a request.
  await page.getByLabel('Check in', { exact: true }).fill(sampleDay(80));
  await expect(page.getByText('Some of these nights are taken.')).toBeVisible();
  await page.getByLabel('Check in', { exact: true }).fill(sampleDay(90));

  await page.getByRole('link', { name: 'Request to book' }).filter({ visible: true }).click();
  await expect(page).toHaveURL(new RegExp(`in=${sampleDay(90)}&out=${sampleDay(95)}`));
});

test('the calendar works with the arrow keys', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboard check on desktop');
  await page.goto(room);
  const from = page.locator(`[data-day="${sampleDay(84)}"]`);
  await expect(from).toHaveAttribute('tabindex', '0');
  // Back into the booked nights: she hears that they are taken, and Enter does nothing.
  const taken = page.locator(`[data-day="${sampleDay(83)}"]`);
  await expect(async () => {
    // Again if the page was still loading its script when the key was pressed.
    await from.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(taken).toBeFocused({ timeout: 500 });
  }).toPass();
  await expect(taken).toHaveAccessibleName(/, not free$/);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Check in', { exact: true })).toHaveValue(sampleDay(84));
  // Five weeks on, over the edge of the month.
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown');
  await expect(page.locator(`[data-day="${sampleDay(153)}"]`)).toBeFocused();
});
