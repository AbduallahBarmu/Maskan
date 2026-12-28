import { expect, test, type Page } from '@playwright/test';
import { dayMonth, sampleDay, uniqueDates } from './support/dates';

async function openRequestForm(page: Page, listing: string, nights: number) {
  const dates = uniqueDates(nights);
  await page.goto(`/listing/${listing}/request?in=${dates.in}&out=${dates.out}`);
  await page.getByLabel(/I accept the house rules/).check();
}

test('my stays lists what is coming up and what is past', async ({ page }) => {
  await page.goto('/account/stays');
  await expect(page.getByRole('heading', { name: 'My stays', level: 1 })).toBeVisible();
  const upcoming = page.getByRole('region', { name: 'Coming up' });
  await expect(upcoming.getByText(/^Requested · \d+ hours? left$/).first()).toBeVisible();
  await expect(upcoming.getByText('Accepted · Maryam, today').first()).toBeVisible();
  // Each stay's button is inside its own card.
  const accepted = upcoming.getByRole('article').filter({ hasText: 'Accepted · Maryam, today' });
  await expect(accepted.first().getByRole('link', { name: 'Open stay' })).toBeVisible();
  const past = page.getByRole('region', { name: 'Past' });
  await expect(past.getByText('Closed · Completed').first()).toBeVisible();
  await expect(past.getByText('Closed · Declined').first()).toBeVisible();
  await expect(past.getByText('Closed · No answer in 24 hours').first()).toBeVisible();
});

test('a confirmed stay shows the address, payment and cancellation terms', async ({ page }) => {
  await page.goto('/account/stays/stay-1042');
  await expect(page.getByRole('heading', { name: 'Your stay is confirmed' })).toBeVisible();
  await expect(page.getByText('[Street, building and door], Fatih, Istanbul')).toBeVisible();
  await expect(page.getByText('Only you and Maryam can see this.')).toBeVisible();
  await expect(page.getByText(/Pay Maryam directly/)).toBeVisible();

  await page.getByRole('button', { name: 'Cancel stay' }).click();
  const sheet = page.getByRole('dialog', { name: 'Cancel this stay?' });
  // stay-1042 checks in 25 days after the sample data was loaded; moderate is free until 5 days before.
  const freeUntil = dayMonth(sampleDay(25 - 5), 'long');
  await expect(
    sheet.getByText(`Moderate policy: free until ${freeUntil}. You are inside the free window.`),
  ).toBeVisible();
  await sheet.getByRole('button', { name: 'Keep stay' }).click();
  await expect(sheet).toBeHidden();
});

test('a request can be withdrawn while the host has not answered', async ({ page }) => {
  await openRequestForm(page, 'room-near-university', 40);
  await page.getByLabel('Message to Maryam').fill('Salam, may I stay for my course?');
  await page.getByRole('button', { name: 'Send request' }).click();
  await page.getByRole('link', { name: 'Open request' }).click();

  await expect(page.getByRole('heading', { name: 'Waiting for Maryam' })).toBeVisible();
  await expect(page.getByText(/Withdrawing now costs nothing\./)).toBeVisible();
  await page.getByRole('button', { name: 'Withdraw request' }).click();
  await expect(page.getByRole('heading', { name: 'You withdrew this request' })).toBeVisible();
  await expect(page.getByText('Closed · Withdrawn')).toBeVisible();
});

test('the room page says whether the host answers first', async ({ page }) => {
  await page.goto('/listing/guesthouse-sultanahmet');
  await expect(page.getByText('Your booking is confirmed at once.')).toBeVisible();
  await expect(page.getByText(/has 24 hours to accept/)).toHaveCount(0);
  await expect(
    page.getByText('The exact address is shared once your booking is confirmed.'),
  ).toBeVisible();
  await page.goto('/listing/room-near-university');
  await expect(page.getByText(/^Maryam has 24 hours to accept/)).toBeVisible();
  await expect(page.getByText('Your booking is confirmed at once.')).toHaveCount(0);
});

test('instant book confirms at once, and the stay can be cancelled', async ({ page }) => {
  await openRequestForm(page, 'guesthouse-sultanahmet', 2);
  await expect(page.getByRole('heading', { name: 'Book your stay with Hatice' })).toBeVisible();
  await expect(page.getByText(/Do not pay before your booking is confirmed\./)).toBeVisible();
  await page.getByRole('button', { name: 'Confirm booking' }).click();

  await expect(page.getByRole('heading', { name: 'Your stay is confirmed' })).toBeVisible();
  await expect(page.getByText(/^Booked instantly · today$/)).toBeVisible();
  await expect(page.getByText('[Street, building and door], Sultanahmet, Istanbul')).toBeVisible();

  await page.getByRole('button', { name: 'Cancel stay' }).click();
  const sheet = page.getByRole('dialog', { name: 'Cancel this stay?' });
  await sheet.getByLabel('Message to Hatice').fill('Sorry, my plans changed.');
  await sheet.getByRole('button', { name: 'Cancel stay' }).click();
  await expect(page.getByRole('heading', { name: 'Stay cancelled' })).toBeVisible();
});

test('instant book offers free dates when someone booked first', async ({ page }) => {
  // Another guest has these two nights in the sample data (105 days from the reset).
  const [taken, free, freeOut] = [sampleDay(105), sampleDay(107), sampleDay(109)];
  await page.goto(`/listing/guesthouse-sultanahmet/request?in=${taken}&out=${free}`);
  await page.getByLabel(/I accept the house rules/).check();
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(
    page.getByRole('heading', { name: 'Someone just booked those dates' }),
  ).toBeVisible();
  const range = `${dayMonth(free)} to ${dayMonth(freeOut)}`;
  await expect(page.getByText(`The room is free on ${range}.`)).toBeVisible();
  await page.getByRole('button', { name: `Choose ${range}` }).click();
  await expect(page.getByLabel('Check in')).toHaveValue(free);
  await expect(page.getByLabel('Check out')).toHaveValue(freeOut);
});

test('a declined request shows similar stays', async ({ page }) => {
  await page.goto('/account/stays/stay-1012');
  await expect(page.getByRole('heading', { name: 'Zeynep cannot host these dates' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Similar stays for your dates' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View' }).first()).toHaveAttribute(
    'href',
    /\?in=2026-12-20&out=2026-12-23$/,
  );
});

test('an expired request can be asked again', async ({ page }) => {
  await page.goto('/account/stays/stay-1009');
  await expect(page.getByRole('heading', { name: 'Your request expired' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ask again' })).toHaveAttribute(
    'href',
    '/listing/bright-room-by-the-sea/request',
  );
});

test('a host question needs an answer', async ({ page }) => {
  await page.goto('/account/stays/stay-1063');
  await expect(page.getByRole('heading', { name: 'Sena has a question' })).toBeVisible();
  await expect(page.getByText('Do you arrive before 22:00 on the 1st?')).toBeVisible();
  await page.getByRole('button', { name: 'Send answer' }).click();
  await expect(page.getByText('Write an answer.')).toBeVisible();
});

test('the day before arrival she gets the reminder', async ({ page }) => {
  await page.goto('/account/stays/stay-1071');
  await expect(page.getByRole('heading', { name: 'You arrive tomorrow' })).toBeVisible();
  await expect(page.getByText('Emergency in Türkiye: 112')).toBeVisible();
  await expect(page.getByRole('button', { name: 'I have arrived' })).toBeVisible();
});

test('Home is the main page, without the invitation to join', async ({ page }) => {
  await page.goto('/home');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Stay, travel and belong' })).toBeVisible();
  // Stays and how trust works have their own pages, not sections here.
  await expect(page.getByRole('heading', { name: 'Sisters who open their homes' })).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Every woman here has been checked' }),
  ).toHaveCount(0);
  // She sees the whole page, but nothing asks her to join again.
  const welcome = page.getByRole('region', { name: 'Every woman is welcome' });
  await expect(welcome.getByRole('link', { name: 'Read our guidelines' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Join Maskan' })).toHaveCount(0);
});

test('a stay that is not hers is not found', async ({ page }) => {
  // The page streams, so the status is already sent; she sees the not-found page.
  await page.goto('/account/stays/stay-does-not-exist');
  await expect(page.getByRole('heading', { name: 'We could not find that page' })).toBeVisible();
});
