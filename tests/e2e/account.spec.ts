import { expect, test, type Page } from '@playwright/test';
import { TEST_CODE } from './support/env';
import { signedInAs, signedOut, switchTo, switchToMember } from './support/session';

/** A 1×1 PNG: enough for the ID check, which keeps the picture for a person to look at. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);
const photo = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

async function takePhoto(page: Page, name: string) {
  await page.locator('input[type="file"]').setInputFiles(photo(name));
}

test.describe('joining', () => {
  test.use({ storageState: signedOut });

  test('a new member signs up, sends her ID for a person to check, and writes her profile', async ({
    page,
    context,
  }, testInfo) => {
    // Each browser makes its own account: the first one really exists after this.
    const email = `amina-${testInfo.project.name}-${process.env.E2E_RUN_SEED}@maskan.com`;
    // Each project's member has her own name, so the moderator finds the right check.
    const name = testInfo.project.name === 'desktop' ? 'Amina' : 'Amira';
    await page.goto('/join');
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();

    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Write your email or phone number.')).toBeVisible();

    await page.getByLabel('Email or phone number').fill(email);
    await page.getByLabel('Password').fill('short');
    await page.getByLabel('Name others will see').fill(name);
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
    // A link cannot send her to another site.
    await page.goto('/verify?next=https%3A%2F%2Fmaskan.com');
    await expect(page.getByRole('link', { name: 'I will do this later' })).toHaveAttribute(
      'href',
      '/',
    );
    await page.goto('/verify');
    // The picture goes in once the page is ready for it.
    await page.waitForLoadState('networkidle');
    await takePhoto(page, 'passport.png');
    await expect(page.getByRole('heading', { name: 'Take a live selfie' })).toBeVisible();
    await page.getByRole('button', { name: 'Prefer a woman to review your photos?' }).click();
    await expect(page.getByText('A woman on our team will review your photos.')).toBeVisible();
    await takePhoto(page, 'selfie.png');
    await expect(page.getByRole('heading', { name: 'A person is checking your ID' })).toBeVisible({
      timeout: 10_000,
    });
    // Coming back later from a booking, she sees the same: one check at a time.
    await page.goto('/listing/room-near-university/request?in=2027-09-01&out=2027-09-20');
    await page.getByRole('main').locator('a[href^="/verify"]').click();
    await expect(page.getByRole('heading', { name: 'A person is checking your ID' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue where you were' })).toHaveAttribute(
      'href',
      // The dates she chose come back with her.
      '/listing/room-near-university/request?in=2027-09-01&out=2027-09-20',
    );
    await page.goto('/verify');
    await page.getByRole('link', { name: 'Finish my profile' }).click();

    await expect(page.getByRole('heading', { name: 'A few words about you' })).toBeVisible();
    await page.getByRole('button', { name: 'Save and continue' }).click();
    await expect(page.getByText('Choose your date of birth.')).toBeVisible();
    await page.getByLabel('Year').selectOption('1999');
    await page.getByLabel('Month').selectOption({ label: 'March' });
    await page.getByLabel('Day').selectOption('4');
    await expect(page.getByText(/^Age \d+\.$/)).toBeVisible();
    await page.getByLabel('City you are in now').fill('Istanbul');
    await page.getByLabel('Add a language').selectOption('Arabic');
    await expect(page.getByRole('button', { name: 'Remove Arabic' })).toBeVisible();
    await page.getByRole('button', { name: 'Save and continue' }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Read our guidelines' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Join Maskan' })).toHaveCount(0);

    // Her profile was saved to her account.
    await page.goto('/account/profile');
    await expect(page.getByLabel('Year')).toHaveValue('1999');
    await expect(page.getByRole('button', { name: 'Remove Arabic' })).toBeVisible();

    // A moderator looks at her pictures (each look logged) and approves.
    const own = await context.cookies();
    await switchTo(context, 'moderator');
    await page.goto('/admin/verifications');
    await page.getByRole('link', { name: `Review ${name}'s ID check` }).click();
    await expect(page.getByRole('heading', { name: 'Check by hand' })).toBeVisible();
    await page.getByRole('button', { name: 'Show ID' }).click();
    const picture = page.getByRole('img', { name: 'ID photo page' });
    await expect(picture).toBeVisible();
    await expect
      .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await page.getByRole('button', { name: `Approve, ${name} is verified` }).click();
    await expect(page.getByText(`${name} is verified.`)).toBeVisible();

    // Back as her: verified.
    await context.addCookies(own);
    await page.goto('/verify');
    await expect(page.getByRole('heading', { name: 'You are verified' })).toBeVisible();
  });

  test('a visitor cannot open an ID picture', async ({ request }) => {
    const res = await request.get('/api/id-checks/00000000-0000-4000-8000-000000000000/id');
    expect(res.status()).toBe(404);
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
    await expect(page).toHaveURL(/\/$/);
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
    await expect(page).toHaveURL(/\/$/);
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
  await page
    .getByRole('region', { name: 'Account and safety' })
    .getByRole('link', { name: 'Edit profile' })
    .click();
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

test('a new profile photo is saved and shown to verified women', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Changes a shared account: one project only.');
  await page.goto('/account/profile');
  await expect(page.getByText('Only verified women see your photo.')).toBeVisible();
  await takePhoto(page, 'me.png');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible({ timeout: 10_000 });

  await page.goto('/members/member-layla');
  const photo = page.getByRole('img', { name: 'Layla' }).first().locator('img');
  await expect(photo).toHaveAttribute('src', /^\/api\/profile-photos\/member-layla\//);
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const src = (await photo.getAttribute('src'))!;

  // A visitor gets nothing at that address.
  const visitor = await page.context().browser()!.newContext({ storageState: signedOut });
  expect((await visitor.request.get(new URL(src, page.url()).href)).status()).toBe(404);
  await visitor.close();
});

test('a host profile lists her room', async ({ page }) => {
  await page.goto('/listing/room-near-university');
  await page.getByRole('link', { name: 'View profile' }).click();
  await expect(page.getByRole('heading', { name: 'Maryam', level: 1 })).toBeVisible();
  await expect(page.getByText('Host in Fatih · Arabic, Turkish')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Her room' })).toBeVisible();
});

test('her chosen mode is saved and her account leads with it', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Changes a shared account: one project only.');
  await page.goto('/account');
  const mode = (name: string) => page.getByRole('button', { name, exact: true });
  const counters = page.getByRole('list', { name: 'Your numbers' });
  const hero = page.getByRole('region', { name: /^Salam,/ });

  // Layla travels and runs an event; she does not host.
  await expect(mode('Hosting')).toHaveCount(0);
  await mode('Organizing').click();
  await expect(mode('Organizing')).toHaveAttribute('aria-pressed', 'true');
  await expect(counters.getByText('Your events')).toBeVisible();
  await expect(hero.getByRole('link', { name: 'Create an event' })).toBeVisible();

  // Saved with her account: still chosen after a reload.
  await page.reload();
  await expect(mode('Organizing')).toHaveAttribute('aria-pressed', 'true');
  await expect(counters.getByText('Your events')).toBeVisible();

  await mode('Traveling').click();
  await expect(counters.getByText('Upcoming stays')).toBeVisible();
  await expect(hero.getByRole('link', { name: 'Find a stay' })).toBeVisible();
});

test('her account shows what needs her once, and the requests she sent', async ({ page }) => {
  await page.goto('/account');
  const needs = page.getByRole('region', { name: 'Needs you now' });
  await expect(needs.getByRole('listitem').first()).toBeVisible();

  const sent = page.getByRole('region', { name: 'Requests you sent' });
  await expect(sent.getByText(/^Room near the university · /).first()).toBeVisible();
  await expect(sent.getByText('Confirmed').first()).toBeVisible();
});

test.describe('a host', () => {
  test.use({ storageState: signedInAs('host') });
  test('sees a request to her only under Needs you now', async ({ page }) => {
    await page.goto('/account');
    const main = page.getByRole('main');
    const needs = page.getByRole('region', { name: 'Needs you now' });
    await expect(needs.getByText(/^Fatima asked to stay/)).toBeVisible();
    await expect(main.getByText(/Fatima/)).toHaveCount(1);
  });
});

test('saved stays sit under Account and safety, with arrows once there are more', async ({
  page,
  isMobile,
}) => {
  // Two members nobody else saves for or signs out: desktop and phone share one database.
  await switchToMember(page.context(), isMobile ? 'member-sara' : 'member-hatice');
  const save = async (id: string) => {
    await page.goto('/search');
    const card = page.locator('.rcard', { has: page.locator(`a[href="/listing/${id}"]`) });
    const bookmark = card.getByRole('button', { name: /^Save / });
    const done = page.waitForResponse((r) => r.request().method() === 'POST');
    await bookmark.click();
    await done;
  };
  const saved = page.getByRole('region', { name: 'Saved stays' });
  const next = saved.getByRole('button', { name: 'Next saved stay' });

  await save('room-near-university');
  await page.goto('/account');
  await expect(saved.getByRole('listitem')).toHaveCount(1);
  await expect(next).toHaveCount(0);

  await save('guesthouse-sultanahmet');
  await page.goto('/account');
  const links = page.getByRole('region', { name: 'Account and safety' });
  await expect(saved.getByText('1 of 2')).toBeVisible();
  const [above, below] = [await links.boundingBox(), await saved.boundingBox()];
  expect(below!.y).toBeGreaterThan(above!.y + above!.height);
  expect(below!.x).toBeCloseTo(above!.x, 0);
  expect(below!.width).toBeCloseTo(above!.width, 0);

  await next.scrollIntoViewIfNeeded();
  await expect(saved.getByRole('link', { name: /Guesthouse near Sultanahmet/ })).toBeInViewport();
  await next.click();
  await expect(saved.getByText('2 of 2')).toBeVisible();
  await expect(saved.getByRole('link', { name: /Room near the university/ })).toBeInViewport();
  // After the last comes the first.
  await next.click();
  await expect(saved.getByText('1 of 2')).toBeVisible();
  await saved.getByRole('button', { name: 'Previous saved stay' }).click();
  await expect(saved.getByText('2 of 2')).toBeVisible();
});
