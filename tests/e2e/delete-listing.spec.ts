import { expect, test, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { addDays, isoDay } from '../../src/lib/stay-rules';
import { openDb } from '../../src/server/db/connect';
import * as schema from '../../src/server/db/schema';
import { e2eEnv } from './support/env';
import { signedInAs, switchTo, switchToMember } from './support/session';

// Staff delete a listing. Each test makes its own, in London, where no other test
// looks, with a host and guests whose accounts no other test holds or counts messages for.
test.use({ storageState: signedInAs('moderator') });

/** A copy of a sample home, with one confirmed stay and one request on it. */
async function ownListing(id: string, title: string, status: 'live' | 'paused' = 'live') {
  const { db, pool } = openDb(e2eEnv.DATABASE_URL, 1);
  const from = 'guesthouse-sultanahmet';
  try {
    const [home] = await db.select().from(schema.listings).where(eq(schema.listings.id, from));
    const [place] = await db
      .select()
      .from(schema.listingLocations)
      .where(eq(schema.listingLocations.listingId, from));
    const [room] = await db.select().from(schema.rooms).where(eq(schema.rooms.listingId, from));
    const [photo] = await db
      .select()
      .from(schema.listingPhotos)
      .where(eq(schema.listingPhotos.listingId, from));
    await db.insert(schema.listings).values({
      ...home,
      id,
      hostId: 'member-zeynep',
      title,
      status,
      draft: { ...home.draft, title },
    });
    await db.insert(schema.listingLocations).values({ ...place, listingId: id, city: 'London' });
    await db.insert(schema.rooms).values({ ...room, id: `${id}-room`, listingId: id });
    await db.insert(schema.prices).values({ roomId: `${id}-room`, amount: '30' });
    await db.insert(schema.listingPhotos).values({ ...photo, id: `${id}-photo`, listingId: id });
    const today = isoDay(new Date());
    const stay = {
      listingId: id,
      roomId: `${id}-room`,
      checkIn: addDays(today, 40),
      checkOut: addDays(today, 42),
      message: 'Salam',
    };
    await db.insert(schema.bookingRequests).values([
      {
        ...stay,
        id: `${id}-booked`,
        reference: `T-${id}-1`,
        guestId: 'member-nur',
        status: 'confirmed',
        confirmedAt: new Date(),
      },
      {
        ...stay,
        id: `${id}-asked`,
        reference: `T-${id}-2`,
        guestId: 'member-selin',
        status: 'requested',
        expiresAt: new Date(Date.now() + 20 * 3_600_000),
      },
    ]);
    await db.insert(schema.stays).values({ requestId: `${id}-booked` });
  } finally {
    await pool.end();
  }
}

async function noSideways(page: Page) {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over).toBeLessThanOrEqual(0);
}

test('a moderator deletes a paused listing: guests and host are told', async ({ page }, info) => {
  const id = `e2e-delete-${info.project.name}`;
  const title = `Loft to delete ${info.project.name}`;
  await ownListing(id, title, 'paused');

  await page.goto('/admin/listings?show=paused');
  await page.getByRole('link', { name: `Review ${title}` }).click();
  await page.getByRole('link', { name: 'Delete listing…' }).click();
  await expect(page.getByRole('heading', { name: `Delete ${title}?`, level: 1 })).toBeVisible();
  await expect(page.getByText('1 upcoming booking will be cancelled')).toBeVisible();
  await expect(page.getByText('1 open request will be closed')).toBeVisible();
  await noSideways(page);

  const submit = page.getByRole('button', { name: 'Delete listing' });
  await submit.click();
  await expect(page.getByText('Write why.')).toBeVisible();
  await page.getByLabel('Why, in words Zeynep will read').fill('The photos are of another home.');
  await submit.click();
  await expect(page).toHaveURL(/\/admin\/listings\?done=delete$/);
  await expect(page.getByText(/^Deleted\. The host and every guest/)).toBeVisible();

  await page.goto('/admin/listings?show=paused');
  await expect(page.getByText(title)).toHaveCount(0);
  await page.goto(`/listing/${id}`);
  await expect(page.getByRole('heading', { name: 'We could not find that page' })).toBeVisible();

  await switchToMember(page.context(), 'member-nur');
  await page.goto(`/account/stays/${id}-booked`);
  await expect(page.getByRole('heading', { name: 'Maskan cancelled this' })).toBeVisible();
  await expect(page.getByText('another home')).toHaveCount(0);
  await page.goto('/account');
  await expect(
    page.getByText(`Your booking is cancelled. ${title} is no longer on Maskan`),
  ).toBeVisible();

  await switchToMember(page.context(), 'member-zeynep');
  await page.goto('/account');
  await expect(page.getByText(`We removed your listing ${title}`)).toBeVisible();
  await expect(page.getByText('The photos are of another home.').first()).toBeVisible();

  await switchTo(page.context(), 'admin');
  await page.goto('/admin/audit?action=deletedListing');
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
});

test('a live listing leaves the Stays page, and a host’s draft is found on her record', async ({
  page,
}, info) => {
  const id = `e2e-live-${info.project.name}`;
  const title = `Live loft ${info.project.name}`;
  await ownListing(id, title);
  await page.goto('/admin/users/member-zeynep');
  const hers = page.getByRole('region', { name: 'Listings' });
  await hers.getByRole('link', { name: title }).click();
  await page.getByRole('link', { name: 'Delete listing…' }).click();
  await page.getByLabel(/^Why, in words/).fill('Not a real home.');
  await page.getByRole('button', { name: 'Delete listing' }).click();
  await expect(page).toHaveURL(/done=delete$/);

  await page.goto('/admin/users/member-maryam');
  await expect(
    page.getByRole('region', { name: 'Listings' }).getByText('Draft', { exact: true }).first(),
  ).toBeVisible();

  await switchTo(page.context(), 'guest');
  await page.goto('/search?city=London');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
});

test('an owner switches it off for admins: the server refuses one', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Changes a shared role: runs on one project only.');
  const id = 'e2e-refused';
  await ownListing(id, 'Loft that stays');
  // The Admin role, as the other tests here delete as a moderator meanwhile.
  await switchTo(page.context(), 'admin');
  // Open before the switch, as a page left open would be.
  await page.goto(`/admin/listings/${id}/delete`);
  await page.getByLabel(/^Why, in words/).fill('Not a real home.');

  const owner = await page
    .context()
    .browser()!
    .newContext({ storageState: signedInAs('owner') });
  const roles = await owner.newPage();
  const flip = roles.getByRole('switch', { name: /^Delete listings/ });
  const save = roles.getByRole('button', { name: 'Save changes' });
  await roles.goto(new URL('/admin/roles?role=supervisor', page.url()).href);
  await expect(flip).toBeChecked();
  await flip.uncheck();
  await save.click();
  await expect(roles.getByText(/^Saved\./)).toBeVisible();
  try {
    await page.getByRole('button', { name: 'Delete listing' }).click();
    await expect(page.getByText('Your role cannot do this. Ask an admin.')).toBeVisible();
    await page.goto(`/admin/listings/${id}`);
    await expect(page.getByRole('heading', { name: 'Loft that stays', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Delete listing…' })).toHaveCount(0);
    await page.goto(`/admin/listings/${id}/delete`);
    await expect(page.getByRole('heading', { name: /not found|find/i })).toBeVisible();
  } finally {
    await flip.check();
    await save.click();
    await expect(save).toHaveCount(0);
    await owner.close();
  }
  await page.goto(`/admin/listings/${id}`);
  await expect(page.getByRole('link', { name: 'Delete listing…' })).toBeVisible();
});
