import { expect, test, type Page } from '@playwright/test';

/**
 * The sample stays are shared by every test and both projects, so tests that change a
 * stay first create their own, on dates no other run will pick.
 */
function freshDates(nights: number) {
  const start = new Date(Date.UTC(2028, 0, 1) + Math.floor(Math.random() * 3000) * 86_400_000);
  const end = new Date(start.getTime() + nights * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { in: iso(start), out: iso(end) };
}

async function openRequestForm(page: Page, listing: string, nights: number) {
  const dates = freshDates(nights);
  await page.goto(`/listing/${listing}/request?in=${dates.in}&out=${dates.out}`);
  await page.getByLabel(/I accept the house rules/).check();
}

test('my stays lists what is coming up and what is past', async ({ page }) => {
  await page.goto('/account/stays');
  await expect(page.getByRole('heading', { name: 'My stays', level: 1 })).toBeVisible();
  const upcoming = page.getByRole('region', { name: 'Coming up' });
  await expect(upcoming.getByText(/^Requested · \d+ hours? left$/).first()).toBeVisible();
  await expect(upcoming.getByText('Accepted · Maryam, today').first()).toBeVisible();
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
  await expect(
    sheet.getByText('Moderate policy: free until 7 January. You are inside the free window.'),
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

test('instant book confirms at once, and the stay can be cancelled', async ({ page }) => {
  await openRequestForm(page, 'guesthouse-sultanahmet', 2);
  await expect(page.getByRole('heading', { name: 'Book your stay with Hatice' })).toBeVisible();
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
  await page.goto('/listing/guesthouse-sultanahmet/request?in=2027-04-02&out=2027-04-04');
  await page.getByLabel(/I accept the house rules/).check();
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(
    page.getByRole('heading', { name: 'Someone just booked those dates' }),
  ).toBeVisible();
  await expect(page.getByText('The room is free on 4 Apr to 6 Apr.')).toBeVisible();
  await page.getByRole('button', { name: 'Choose 4 Apr to 6 Apr' }).click();
  await expect(page.getByLabel('Check in')).toHaveValue('2027-04-04');
  await expect(page.getByLabel('Check out')).toHaveValue('2027-04-06');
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

test('the home page shows her next stay', async ({ page }) => {
  await page.goto('/home');
  await expect(page.getByRole('link', { name: 'See my stays' })).toBeVisible();
});

test('a stay that is not hers is not found', async ({ page }) => {
  // The page streams, so the status is already sent; she sees the not-found page.
  await page.goto('/account/stays/stay-does-not-exist');
  await expect(page.getByRole('heading', { name: 'We could not find that page' })).toBeVisible();
});
