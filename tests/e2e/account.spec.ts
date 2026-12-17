import { expect, test, type Page } from '@playwright/test';
import { TEST_CODE } from './support/env';
import { signedOut } from './support/session';

/** A 1×1 PNG. The mock ID check reads only the file name. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);
const photo = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

async function takePhoto(page: Page, name: string) {
  await page.locator('input[type="file"]').setInputFiles(photo(name));
}

/** ID photo, then the selfie once the selfie step is showing. */
async function passCheck(page: Page, idName: string) {
  await takePhoto(page, idName);
  await expect(page.getByRole('heading', { name: 'Take a live selfie' })).toBeVisible();
  await takePhoto(page, 'selfie.png');
}

test.describe('joining', () => {
  test.use({ storageState: signedOut });

  test('a new member signs up, checks her ID and writes her profile', async ({
    page,
  }, testInfo) => {
    // Each browser makes its own account: the first one really exists after this.
    const email = `amina-${testInfo.project.name}-${process.env.E2E_RUN_SEED}@maskan.com`;
    await page.goto('/join');
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();

    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Write your email or phone number.')).toBeVisible();

    await page.getByLabel('Email or phone number').fill(email);
    await page.getByLabel('Password').fill('short');
    await page.getByLabel('Name others will see').fill('Amina');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Use at least 10 characters.')).toBeVisible();
    await page.getByLabel('Password').fill('a-long-test-password');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'What brings you here?' })).toBeVisible();
    await page.getByRole('button', { name: 'Both' }).click();
    await expect(page.getByRole('button', { name: 'Both' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
    await page.getByLabel('One-time code').fill('111111');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByText('That code is wrong or has expired. 4 tries left.')).toBeVisible();
    await page.getByLabel('One-time code').fill(TEST_CODE);
    await page.getByRole('button', { name: 'Confirm' }).click();

    await expect(page.getByRole('heading', { name: 'Our promise to each other' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Tick the box to continue.')).toBeVisible();
    await page.getByLabel('I understand and agree').check();
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Show us your ID' })).toBeVisible();
    await takePhoto(page, 'passport.png');
    await expect(page.getByRole('heading', { name: 'Take a live selfie' })).toBeVisible();
    await takePhoto(page, 'selfie.png');
    await expect(page.getByRole('heading', { name: 'You are verified' })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole('link', { name: 'Finish my profile' }).click();

    await expect(page.getByRole('heading', { name: 'A few words about you' })).toBeVisible();
    await page.getByRole('button', { name: 'Save and continue' }).click();
    await expect(page.getByText('Choose your date of birth.')).toBeVisible();
    await page.getByLabel('Year').selectOption('1999');
    await page.getByLabel('Month').selectOption({ label: 'March' });
    await page.getByLabel('Day').selectOption('4');
    await expect(page.getByText(/^Age \d+$/)).toBeVisible();
    await page.getByLabel('City you are in now').fill('Istanbul');
    await page.getByLabel('Add a language').selectOption('Arabic');
    await expect(page.getByRole('button', { name: 'Remove Arabic' })).toBeVisible();
    await page.getByRole('button', { name: 'Save and continue' }).click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('heading', { name: /^Salam, / })).toBeVisible();
  });

  test('an email that already has an account is refused', async ({ page }) => {
    await page.goto('/join');
    await page.getByLabel('Email or phone number').fill('layla@maskan.com');
    await page.getByLabel('Password').fill('a-long-test-password');
    await page.getByLabel('Name others will see').fill('Layla');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('There is already an account with this.')).toBeVisible();
  });
});

test.describe('ID check outcomes', () => {
  test('a blurred photo can be taken again', async ({ page }) => {
    await page.goto('/verify');
    await takePhoto(page, 'id-blur.png');
    await expect(page.getByRole('heading', { name: 'We could not read that' })).toBeVisible();
    await takePhoto(page, 'passport.png');
    await expect(page.getByRole('heading', { name: 'Take a live selfie' })).toBeVisible();
  });

  test('an unsure check goes to a person', async ({ page }) => {
    await page.goto('/verify');
    await takePhoto(page, 'passport-unsure.png');
    await page.getByRole('button', { name: 'Prefer a woman to review your photos?' }).click();
    await expect(page.getByText('A woman on our team will review your photos.')).toBeVisible();
    await takePhoto(page, 'selfie.png');
    await expect(page.getByRole('heading', { name: 'A person is checking your ID' })).toBeVisible({
      timeout: 10_000,
    });
  });

  test('a refused ID can be appealed', async ({ page }) => {
    await page.goto('/verify');
    await passCheck(page, 'passport-expired.png');
    await expect(page.getByRole('heading', { name: 'We could not verify you' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText('the ID has expired.')).toBeVisible();
    await page.getByLabel('Your note to the reviewer').fill('I renewed it last week.');
    await page.getByRole('button', { name: 'Send appeal' }).click();
    await expect(page.getByRole('heading', { name: 'Your appeal is in' })).toBeVisible();
  });

  test('after the check she goes back to the room she wanted', async ({ page }) => {
    await page.goto('/verify?next=%2Flisting%2Froom-near-university%2Frequest');
    await passCheck(page, 'passport.png');
    await page.getByRole('link', { name: 'Continue where you were' }).click({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/listing\/room-near-university\/request$/);
  });

  test('a link cannot send her to another site', async ({ page }) => {
    await page.goto('/verify?next=https%3A%2F%2Fmaskan.com');
    await expect(page.getByRole('link', { name: 'I will do this later' })).toHaveAttribute(
      'href',
      '/home',
    );
  });
});

test.describe('sign in', () => {
  test.use({ storageState: signedOut });

  test('with a password', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email or phone number').fill('layla@maskan.com');
    await page.getByLabel('Password').fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(
      page.getByText('That email, phone number or password is not right.'),
    ).toBeVisible();
    await page.getByLabel('Password').fill('salam-istanbul');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/home$/);
  });

  test('with a one-time code', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByRole('button', { name: 'Send me a one-time code' }).click();
    await expect(page.getByText('Write your email or phone number first.')).toBeVisible();
    // Zeynep's phone: a code opens only an account that exists.
    await page.getByLabel('Email or phone number').fill('+90 555 000 00 01');
    await page.getByRole('button', { name: 'Send me a one-time code' }).click();
    await expect(page.getByText('We sent 6 digits to your phone.')).toBeVisible();
    await page.getByLabel('One-time code').fill(TEST_CODE);
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page).toHaveURL(/\/home$/);
  });

  test('resetting a forgotten password', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByRole('link', { name: 'I forgot my password' }).click();
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    // The sign-in page stays in the DOM, hidden, for instant back navigation: use roles,
    // which skip hidden elements, rather than labels.
    await page.getByRole('textbox', { name: 'Email or phone number' }).fill('aisha@maskan.com');
    await page.getByRole('button', { name: 'Send the code' }).click();
    await page.getByLabel('One-time code').fill(TEST_CODE);
    await page.getByRole('button', { name: 'Confirm' }).click();
    await page.getByLabel('New password').fill('a-brand-new-password');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByText('Your password is changed.')).toBeVisible();
  });
});

test('editing the profile shows on the public profile', async ({ page }, testInfo) => {
  const bio = `Bio from the ${testInfo.project.name} test.`;
  await page.goto('/account');
  await page.getByRole('link', { name: 'Open: Edit profile' }).click();
  await expect(page.getByRole('heading', { name: 'Edit profile' })).toBeVisible();

  await page.getByLabel('Name others see').fill('');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Write a name.')).toBeVisible();

  await page.getByLabel('Name others see').fill('Layla');
  await page.getByLabel('Short bio').fill(bio);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();

  await page.goto('/members/member-layla');
  await expect(page.getByText(bio)).toBeVisible();
  await expect(page.getByText('Age 18 to 24 · Arabic, French, basic English')).toBeVisible();
  await expect(page.getByText('layla@maskan.com')).toHaveCount(0);
});

test('a host profile lists her room', async ({ page }) => {
  await page.goto('/listing/room-near-university');
  await page.getByRole('link', { name: 'View profile' }).click();
  await expect(page.getByRole('heading', { name: 'Maryam', level: 1 })).toBeVisible();
  await expect(page.getByText('Host in Fatih · Arabic, Turkish')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Her room' })).toBeVisible();
});
