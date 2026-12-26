import { expect, test } from '@playwright/test';
import { TEST_CODE } from './support/env';
import { signedOut, switchTo, switchToMember } from './support/session';

/** Reviews, reports, Trip Share and accounts are shared by both projects: changes run once. */
const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

test.describe('reviews', () => {
  test('lists what to review, what she wrote and what others wrote about her', async ({ page }) => {
    await page.goto('/account/reviews');
    await expect(page.getByRole('heading', { name: 'Reviews', level: 1 })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Write a review of Tea and Turkish morning' }),
    ).toBeVisible();
    await expect(
      page.getByText('A warm guesthouse in the old city. Breakfast was lovely.'),
    ).toBeVisible();
    await expect(
      page.getByText('Locked: reviews can be changed for 48 hours after writing.'),
    ).toBeVisible();
    await expect(page.getByText('Would host her again')).toBeVisible();
  });

  test('she writes a review, which waits for the other side', async ({ page }, info) => {
    desktopOnly(info.project.name);
    await page.goto('/account/reviews');
    await page.getByRole('link', { name: 'Write a review of Zeynep' }).click();
    await expect(page.getByRole('heading', { name: 'Review your stay', level: 1 })).toBeVisible();

    await page.getByRole('button', { name: 'Submit review' }).click();
    await expect(page.getByText('Choose a rating.')).toBeVisible();
    await expect(page.getByText('Choose yes or no.')).toBeVisible();

    await page.getByRole('radio', { name: '5' }).click();
    await page.getByRole('radio', { name: 'Yes' }).click();
    const text = page.getByLabel('What should other women know?');
    await text.fill('Write to me at layla@maskan.com');
    await page.getByRole('button', { name: 'Submit review' }).click();
    await expect(page.getByText('Remove phone numbers, emails and links.')).toBeVisible();

    await text.fill('A calm family home, quiet at night.');
    await page.getByRole('button', { name: 'Submit review' }).click();
    await expect(page.getByRole('heading', { name: 'Review saved' })).toBeVisible();
    await expect(page.getByText(/Neither of you sees the other review/)).toBeVisible();

    await page.getByRole('link', { name: 'Back to reviews' }).click();
    await expect(page.getByText('Waiting for Zeynep.', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit your review of Zeynep' })).toBeVisible();
  });

  test('she replies once to a review about her', async ({ page }, info) => {
    desktopOnly(info.project.name);
    await page.goto('/account/reviews');
    await page.getByRole('button', { name: 'Reply once: Hatice' }).click();
    await page.getByLabel('Your public reply').fill('Thank you, Hatice!');
    await page.getByRole('button', { name: 'Post reply' }).click();
    await expect(page.getByText('Reply from Layla')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reply once: Hatice' })).toHaveCount(0);
  });

  test('a stay still to come cannot be reviewed yet', async ({ page }) => {
    await page.goto('/account/reviews/stay/stay-1071/member-hatice');
    await expect(page.getByRole('heading', { name: 'Not yet' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Report', exact: true })).toBeVisible();
  });

  test('profiles and listings show published reviews', async ({ page }) => {
    await page.goto('/listing/guesthouse-sultanahmet');
    await expect(
      page.getByText('A warm guesthouse in the old city. Breakfast was lovely.'),
    ).toBeVisible();
    await expect(page.getByText(/from \d+ reviews?/).first()).toBeVisible();
    await page.goto('/members/member-maryam');
    await expect(page.getByRole('heading', { name: 'Reviews' })).toBeVisible();
  });
});

test.describe('reports', () => {
  test('nobody is offered to report herself, others still are', async ({ page, context }) => {
    const main = page.getByRole('main');
    const report = main.getByRole('link', { name: /^(Report|Block)/ });
    // The review here is her own.
    await page.goto('/listing/guesthouse-sultanahmet');
    const hers = main
      .getByRole('article')
      .filter({ hasText: 'A warm guesthouse in the old city.' });
    await expect(hers).toBeVisible();
    await expect(hers.getByRole('link', { name: 'Report review' })).toHaveCount(0);
    const pages = [
      ['/listing/room-near-university', 'Report this listing'],
      ['/members/member-maryam', 'Block'],
    ] as const;
    for (const [path, link] of pages) {
      await page.goto(path);
      await expect(main.getByRole('link', { name: link })).toBeVisible();
    }
    await switchTo(context, 'host');
    for (const [path] of pages) {
      await page.goto(path);
      await expect(main.getByRole('heading', { name: 'Reviews' })).toBeVisible();
      // Reviews other women wrote may still be reported.
      await expect(report.filter({ hasNotText: 'Report review' })).toHaveCount(0);
    }
  });

  test('an organizer can report a woman who came to her event', async ({ page }) => {
    await page.goto('/events/study-circle/attendees');
    await page.getByRole('link', { name: 'Report someone' }).click();
    await expect(page).toHaveURL(/kind=general/);
    await expect(page.getByRole('button', { name: 'Send report' })).toBeVisible();
  });

  test('without a target she chooses what to report', async ({ page }) => {
    await page.goto('/report');
    await expect(page.getByRole('heading', { name: 'What do you want to report?' })).toBeVisible();
    await expect(page.getByText('In danger now? Call 112.', { exact: false })).toBeVisible();
  });

  test('an urgent report holds the account, which can appeal', async ({ page, context }, info) => {
    desktopOnly(info.project.name);
    await page.goto('/report?kind=member&id=member-sara');
    await page.getByRole('radio', { name: 'Safety concern' }).click();
    await page.getByLabel('What happened?').fill('She asked for my address before booking.');
    await page.getByRole('button', { name: 'Send report' }).click();
    await expect(page.getByRole('heading', { name: 'We have your report' })).toBeVisible();
    await expect(page.getByText('Urgent · We answer within 4 hours.')).toBeVisible();
    await expect(page.getByText('The account is held while we look.')).toBeVisible();

    await page.getByRole('link', { name: 'Follow this report' }).click();
    await expect(page.getByRole('heading', { name: 'My reports' })).toBeVisible();

    await switchToMember(context, 'member-sara');
    await page.goto('/');
    await expect(page.getByText('Your account is on hold.', { exact: true })).toBeVisible();
    await expect(page.getByText('1 new message from Maskan')).toBeVisible();
    await page.getByRole('link', { name: 'What this means' }).click();
    // Why, in the words written for her. Never who reported.
    await expect(page.getByText('Your account is on hold while we review a report.')).toBeVisible();
    await expect(page.getByText('Layla')).toHaveCount(0);
    await page.getByLabel('What should we know?').fill('I only asked which area it is in.');
    await page.getByRole('button', { name: 'Send appeal' }).click();
    await expect(page.getByText('Appeal received.', { exact: false })).toBeVisible();
  });
});

test.describe('trusted contacts and Trip Share', () => {
  test('she adds a contact, with checks', async ({ page }, info) => {
    desktopOnly(info.project.name);
    await page.goto('/account/contacts');
    await expect(page.getByText('Amina (sister)', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Add contact' }).click();
    await expect(page.getByText('Write their name.')).toBeVisible();
    await page.getByLabel('Name').fill('Mum');
    await page.getByLabel('Phone number or email').fill('not a number');
    await page.getByRole('button', { name: 'Add contact' }).click();
    await expect(page.getByText('That does not look like a phone number or email.')).toBeVisible();
    await page.getByLabel('Phone number or email').fill('mum@maskan.com');
    await page.getByRole('button', { name: 'Add contact' }).click();
    await expect(page.getByText('mum@maskan.com')).toBeVisible();
    await page.getByRole('button', { name: 'Remove Mum' }).click();
    await expect(page.getByText('mum@maskan.com')).toHaveCount(0);
  });

  test('a shared stay gives a view-only link without the address', async ({ page, browser }) => {
    await page.goto('/account/stays/stay-1071');
    await expect(page.getByRole('heading', { name: 'Trip Share' })).toBeVisible();
    // The full address appears once the page is interactive; the server sends the path.
    const field = page.getByLabel('Trip link');
    await expect(field).toHaveValue(/^https?:\/\/.+\/share\/tsh-/);
    const link = await field.inputValue();

    // Her sister opens it with no account.
    const sister = await browser.newContext({ storageState: signedOut });
    const view = await sister.newPage();
    await view.goto(new URL(link).pathname);
    await expect(view.getByRole('heading', { name: 'Layla is staying in Istanbul' })).toBeVisible();
    await expect(view.getByText('Host: Hatice')).toBeVisible();
    await expect(view.getByText(/Never an address/)).toBeVisible();
    await sister.close();
  });

  test('an unknown link says so', async ({ page }) => {
    await page.goto('/share/tsh-nope');
    await expect(page.getByRole('heading', { name: 'This link does not work' })).toBeVisible();
  });
});

test.describe('trust, guidelines and help', () => {
  test.use({ storageState: signedOut });

  test('visitors can read all three from the footer', async ({ page }) => {
    await page.goto('/');
    const footer = page.getByRole('contentinfo');
    await footer.getByRole('link', { name: 'How trust works' }).click();
    await expect(page.getByRole('heading', { name: 'How trust works', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Every woman is checked' })).toBeVisible();
    await footer.getByRole('link', { name: 'Community guidelines' }).click();
    await expect(
      page.getByRole('heading', { name: 'Community guidelines', level: 1 }),
    ).toBeVisible();
    await footer.getByRole('link', { name: 'Help' }).click();
    await expect(page.getByRole('heading', { name: 'Help', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How do I book a stay?' })).toBeVisible();
  });
});

test.describe('privacy and data', () => {
  test('she downloads her data', async ({ page }) => {
    await page.goto('/account/privacy');
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download my data' }).click();
    expect((await download).suggestedFilename()).toMatch(/^maskan-data-\d{4}-\d{2}-\d{2}\.json$/);
  });

  test('a visitor cannot download anyone’s data', async ({ browser }) => {
    const visitor = await browser.newContext({ storageState: signedOut });
    const response = await visitor.request.get('/account/privacy/export', { maxRedirects: 0 });
    expect(response.status()).not.toBe(200);
    await visitor.close();
  });

  test('deleting is refused while a stay is still to come', async ({ page }) => {
    await page.goto('/account/privacy');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await expect(page.getByRole('heading', { name: 'Delete your account?' })).toBeVisible();
    await page.getByRole('button', { name: 'Send me a code' }).click();
    await expect(page.getByText(/You have \d+ stays? still to come/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'My stays' })).toBeVisible();
  });

  test('a new member deletes her account with a code sent to her', async ({ browser }, info) => {
    const context = await browser.newContext({ storageState: signedOut });
    const page = await context.newPage();
    const email = `leaving-${info.project.name}-${process.env.E2E_RUN_SEED}@maskan.com`;
    await page.goto('/join');
    await page.getByLabel('Email or phone number').fill(email);
    await page.getByLabel('Password').fill('a-long-test-password');
    await page.getByLabel('Name others will see').fill('Hana');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Travel' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('One-time code').fill(TEST_CODE);
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('heading', { name: 'Our promise to each other' })).toBeVisible();

    await page.goto('/account/privacy');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await page.getByRole('button', { name: 'Send me a code' }).click();
    await expect(
      page.getByRole('heading', { name: 'Enter the code to delete your account' }),
    ).toBeVisible();
    // A wrong code deletes nothing.
    await page.getByLabel('One-time code').fill('111111');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await expect(page.getByText(/That code is wrong or has expired/)).toBeVisible();
    await page.getByLabel('One-time code').fill(TEST_CODE);
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await expect(page.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible();

    // She is signed out, and her password no longer opens anything.
    await page.goto('/sign-in');
    await page.getByLabel('Email or phone number').fill(email);
    await page.getByLabel('Password').fill('a-long-test-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(
      page.getByText('That email, phone number or password is not right.'),
    ).toBeVisible();
    await context.close();
  });
});
