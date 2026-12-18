import { expect, test, type Page } from '@playwright/test';
import { uniqueDates } from './support/dates';
import { signedInAs, switchTo } from './support/session';

// The host side: signed in as Maryam, the Host test account.
test.use({ storageState: signedInAs('host') });

/** Layla asks to stay at Maryam's, then Maryam opens that request. */
async function requestFromLayla(page: Page) {
  const dates = uniqueDates(30);
  await switchTo(page.context(), 'guest');
  await page.goto(`/listing/room-near-university/request?in=${dates.in}&out=${dates.out}`);
  await page.getByLabel(/I accept the house rules/).check();
  await page.getByLabel('Message to Maryam').fill('Salam Maryam, I study here this term.');
  await page.getByRole('button', { name: 'Send request' }).click();
  await page.getByRole('link', { name: 'Open request' }).click();
  await expect(page).toHaveURL(/\/account\/stays\/stay-/);
  const id = new URL(page.url()).pathname.split('/').pop();
  await switchTo(page.context(), 'host');
  await page.goto(`/account/hosting/stays/${id}`);
  await expect(page.getByRole('heading', { name: 'Layla asks to stay', level: 1 })).toBeVisible();
}

test('today shows requests to answer and arrivals', async ({ page }) => {
  await page.goto('/account/hosting');
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  // The loading placeholder has the same header while the page streams: the visible one.
  await expect(page.getByText('Hosting mode').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
  const needs = page.getByRole('region', { name: 'Needs your answer' });
  await expect(needs.getByRole('link', { name: 'Open request: Fatima' })).toBeVisible();
  const arrivals = page.getByRole('region', { name: 'Arrivals' });
  await expect(arrivals.getByText('Aisha')).toBeVisible();
  await expect(arrivals.getByText('Noor')).toBeVisible();
});

test('the request screen shows who she is', async ({ page }) => {
  await page.goto('/account/hosting/stays/stay-1080');
  await expect(page.getByRole('heading', { name: 'Fatima asks to stay', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Who she is' })).toBeVisible();
  await expect(page.getByText(/Malay, English/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Her message' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accept' })).toBeVisible();
});

test('accepting a request confirms it for the guest', async ({ page }) => {
  await requestFromLayla(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByRole('heading', { name: 'Layla is coming' })).toBeVisible();
  await expect(page.getByText('Accepted. Layla now has your address.')).toBeVisible();
  await expect(page.getByText(/^Accepted · You, today$/)).toBeVisible();
});

test('declining needs a reason and keeps it from the guest', async ({ page }) => {
  await requestFromLayla(page);
  await page.getByRole('button', { name: 'Decline' }).click();
  const sheet = page.getByRole('dialog', { name: 'Decline with care' });
  await sheet.getByRole('button', { name: 'Decline request' }).click();
  await expect(sheet.getByText('Choose a reason.')).toBeVisible();
  await sheet.getByRole('radio', { name: 'Not the right fit' }).click();
  await expect(
    sheet.getByText('Layla sees a kind standard message, not this reason.'),
  ).toBeVisible();
  await sheet.getByRole('button', { name: 'Decline request' }).click();
  await expect(page.getByRole('heading', { name: 'Request declined' })).toBeVisible();
  await expect(page.getByText('We showed Layla similar rooms.')).toBeVisible();
});

test('asking a question waits for her answer', async ({ page }) => {
  await requestFromLayla(page);
  await page.getByRole('button', { name: 'Ask a question' }).click();
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('Write your question.')).toBeVisible();
  await page.getByLabel('Your question to Layla').fill('Do you arrive before 22:00?');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByRole('heading', { name: "Waiting for Layla's answer" })).toBeVisible();
  await expect(page.getByText('Do you arrive before 22:00?')).toBeVisible();
});

test('a new listing goes through seven steps to review', async ({ page }) => {
  await page.goto('/account/hosting/listings');
  await page.getByRole('button', { name: 'Create listing' }).click();
  await expect(page.getByRole('heading', { name: 'Tell us about the room' })).toBeVisible();

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Write a title.')).toBeVisible();
  await page.getByRole('radio', { name: 'Private room' }).click();
  await page.getByRole('radio', { name: 'Shared', exact: true }).click();
  await page.getByRole('radio', { name: 'Fully women-only home' }).click();
  const title = `Garden room by the park ${Math.random().toString(36).slice(2, 6)}`;
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Description').fill('A calm room with a window on the garden.');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Add photos' })).toBeVisible();
  const photo = (n: number) => ({
    name: `room-${n}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  // Each file is uploaded, checked and resized on the server before it shows.
  await page.locator('input[type=file]').setInputFiles([1, 2, 3].map(photo));
  await expect(page.getByRole('img', { name: 'Photo 3' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('3 of 5 photos added. Add 2 more to continue.')).toBeVisible();
  // A file that is not a photo is refused with a reason, and nothing is added.
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert').filter({ hasText: 'Only JPEG, PNG or WebP' })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await page.locator('input[type=file]').setInputFiles([4, 5, 6].map(photo));
  await expect(page.getByRole('img', { name: 'Photo 6' })).toBeVisible();
  const photos = page.getByRole('list', { name: 'Your photos, in order' });
  const sources = () =>
    photos.getByRole('img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src')));
  const uploaded = await sources();
  // The third becomes the cover, the new second moves later, and the last is removed.
  await page.getByRole('button', { name: 'Make photo 3 the cover' }).click();
  await page.getByRole('button', { name: 'Move photo 2 later' }).click();
  await page.getByRole('button', { name: 'Remove photo 6' }).click();
  expect(await sources()).toEqual([
    uploaded[2],
    uploaded[1],
    uploaded[0],
    uploaded[3],
    uploaded[4],
  ]);
  await expect(photos.getByText('Cover', { exact: true })).toHaveCount(1);
  // Pending photos are hers to see, not anyone's.
  const response = await page.request.get(uploaded[2]!);
  expect(response.headers()['content-type']).toBe('image/webp');
  expect(response.headers()['cache-control']).toBe('private, no-store');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Free or paid?' })).toBeVisible();
  await page.getByRole('radio', { name: 'Free' }).click();
  await page.getByRole('radio', { name: /For reward/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'When can guests stay?' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: /House rules/ })).toBeVisible();
  await page.getByRole('button', { name: 'Prayer space' }).click();
  await page.getByRole('radio', { name: 'Moderate' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Where is the home?' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Choose the city the home is in.')).toBeVisible();
  await expect(page.getByText('Write the street, building and door.')).toBeVisible();
  await page.getByLabel('City').selectOption('Istanbul');
  await expect(page.getByLabel('Country')).toHaveValue('Türkiye');
  await page.getByLabel('Neighbourhood').fill('Fatih');
  await page.getByLabel('Street, building and door').fill('Kirazlı Mescit Sokak 12, door 4');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Check and send' })).toBeVisible();
  await expect(page.getByText('5 added')).toBeVisible();
  await expect(page.getByText('Fatih, Istanbul')).toBeVisible();
  // Back to the address: what she wrote is still there.
  await page.getByRole('button', { name: 'Edit: Address' }).click();
  await expect(page.getByLabel('Street, building and door')).toHaveValue(
    'Kirazlı Mescit Sokak 12, door 4',
  );
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Submit for review' }).click();
  await expect(page.getByRole('heading', { name: 'We are checking your listing' })).toBeVisible();

  // A moderator asks for changes in the admin console (Stage 1.8); Maryam sees them.
  const listingUrl = page.url();
  await switchTo(page.context(), 'moderator');
  await page.goto('/admin/listings');
  await page.getByRole('link', { name: `Review ${title}` }).click();
  // The moderator sees the photos themselves, in her order, before they are public.
  await expect(page.getByRole('img', { name: 'Photo 5' })).toBeVisible();
  const cover = await page.getByRole('img', { name: 'Photo 1' }).getAttribute('src');
  expect(cover).toBe(uploaded[2]);
  expect((await page.request.get(cover!)).status()).toBe(200);
  await page.getByRole('link', { name: 'Ask for changes' }).click();
  await page.getByLabel('Something else').fill('Add a photo of the bathroom');
  await page.getByRole('button', { name: 'Send to Maryam' }).click();
  await expect(page).toHaveURL(/\/admin\/listings\?done=changes$/);
  await switchTo(page.context(), 'host');
  await page.goto(listingUrl);
  await expect(page.getByRole('heading', { name: /things? to fix/ })).toBeVisible();
  await expect(page.getByText('Add a photo of the bathroom')).toBeVisible();
});

test('save draft and leave keeps the work', async ({ page }) => {
  const title = `Draft left for later ${Math.random().toString(36).slice(2, 8)}`;
  await page.goto('/account/hosting/listings');
  await page.getByRole('button', { name: 'Create listing' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByRole('button', { name: 'Save draft and leave' }).click();
  await expect(page.getByRole('heading', { name: 'Listings', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
});

test('the calendar closes and opens a free day', async ({ page }) => {
  const from = uniqueDates(1).in;
  await page.goto(`/account/hosting/calendar?from=${from}`);
  await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible();
  const day = page.getByRole('button', { name: /^Room near the university, .*, Free$/ }).first();
  const label = (await day.getAttribute('aria-label'))!.replace(/, Free$/, '');
  await day.click();
  const closed = page.getByRole('button', { name: `${label}, Closed` });
  await expect(closed).toHaveAttribute('aria-pressed', 'true');
  await closed.click();
  await expect(page.getByRole('button', { name: `${label}, Free` })).toBeVisible();
});

test('changes to a live listing wait for a moderator while guests see it as it was', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'Changes a shared listing: one project only.');
  test.setTimeout(60_000);
  await page.goto('/account/hosting/listings/room-near-university');
  await page.getByRole('link', { name: 'Edit listing' }).click();
  await expect(page.getByRole('heading', { name: 'Tell us about the room' })).toBeVisible();
  await page.getByLabel('Title').fill('Room near the university, with a desk');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Add photos' })).toBeVisible();
  const photo = (n: number) => ({
    name: `desk-${n}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  // Enough for the five a listing needs, whatever the sample listing had.
  await page.locator('input[type=file]').setInputFiles([1, 2, 3, 4, 5].map(photo));
  const photos = page.getByRole('list', { name: 'Your photos, in order' }).getByRole('img');
  await expect.poll(() => photos.count()).toBeGreaterThanOrEqual(5);
  await expect(photos.last()).toBeVisible();
  for (const heading of [
    'Free or paid?',
    'When can guests stay?',
    /House rules/,
    'Where is the home?',
    'Check and send',
  ]) {
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Send changes for review' }).click();
  await expect(page.getByText(/Your changes are with a moderator/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit listing' })).toHaveCount(0);

  // Guests still see the approved listing.
  await page.goto('/listing/room-near-university');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Room near the university');

  // The moderator finds it with the new listings, marked as changes.
  await switchTo(page.context(), 'moderator');
  await page.goto('/admin/listings');
  const row = page.getByRole('row').filter({ hasText: 'Room near the university, with a desk' });
  await expect(row.getByText('Changes to a live listing')).toBeVisible();
});
