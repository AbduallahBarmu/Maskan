import { expect, test, type Page } from '@playwright/test';
import { switchTo } from './support/session';

/** Events are shared by every test and both projects: tests that change a sample event run once. */
const desktopOnly = (name: string) =>
  test.skip(name !== 'desktop', 'Changes shared sample data: runs on one project only.');

const futureDay = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test('the list filters with chips', async ({ page }) => {
  await page.goto('/events');
  await expect(page.getByRole('heading', { name: 'Events in Istanbul', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Calligraphy morning' })).toBeVisible();
  const kinds = page.getByRole('navigation', { name: 'Kind of event' });
  await expect(kinds.getByRole('button')).toHaveText(['Walk', 'Study', 'Craft', 'Social']);
  await kinds.getByRole('button', { name: 'Walk' }).click();
  await expect(page).toHaveURL(/kind=walk/);
  await expect(page.getByRole('heading', { name: 'Calligraphy morning' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Halal food walk' })).toBeVisible();
  await kinds.getByRole('button', { name: 'Walk' }).click();
  await expect(page.getByRole('heading', { name: 'Calligraphy morning' })).toBeVisible();
});

/** Pulls the stub of the food walk's ticket: `far` tears it off, a short pull lets it spring back. */
async function pullStub(page: Page, far: boolean) {
  const stub = page
    .locator('article')
    .filter({ hasText: 'Halal food walk' })
    .locator('.tt-stub:visible');
  await stub.scrollIntoViewIfNeeded();
  const box = (await stub.boundingBox())!;
  const x = box.x + box.width * 0.7;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (far ? 90 : 15), y + (far ? 200 : 15), { steps: 12 });
  if (far) {
    const snapped = () =>
      stub.evaluate(
        (el) =>
          [...el.closest('.tear-ticket')!.querySelectorAll('.tt-fibres path')].filter(
            (p) => (p as SVGPathElement).style.opacity !== '0',
          ).length,
      );
    await expect.poll(snapped).toBe(0);
  }
  await page.mouse.up();
}

test('the whole ticket opens the event: a press on it, or on its stub', async ({ page }) => {
  await page.goto('/events');
  const ticket = page.locator('article').filter({ hasText: 'Halal food walk' });
  await ticket.click({ position: { x: 60, y: 140 } });
  await expect(page).toHaveURL(/\/events\/food-walk$/);
  await expect(page.getByRole('heading', { name: 'Halal food walk', level: 1 })).toBeVisible();
  await page.goBack();
  await ticket.locator('.tt-stub:visible').click();
  await expect(page).toHaveURL(/\/events\/food-walk$/);
});

test('tearing off the stub opens the event, and the ticket is whole when she is back', async ({
  page,
}) => {
  await page.goto('/events');
  await pullStub(page, false);
  await page.waitForTimeout(800);
  await expect(page).toHaveURL(/\/events$/);
  await pullStub(page, true);
  await expect(page).toHaveURL(/\/events\/food-walk$/);
  await page.goBack();
  const stub = page
    .locator('article')
    .filter({ hasText: 'Halal food walk' })
    .locator('.tt-stub:visible');
  await expect(stub).toBeVisible();
  await expect(stub.locator('xpath=ancestor::*[contains(@class,"tt-piece-stub")]')).toHaveCSS(
    'opacity',
    '1',
  );
});

test('the meeting point shows only once she is going', async ({ page }) => {
  await page.goto('/events/food-walk');
  await expect(page.getByText('You are going.')).toBeVisible();
  await expect(page.getByText(/^Meet: /)).toBeVisible();
});

test('she says she is coming, then gives up her place', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/events/bosphorus-sunset');
  await expect(
    page.getByText('The meeting point shows after you say you are coming.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'I am coming' }).click();
  await expect(page.getByText('You are going.')).toBeVisible();
  await expect(page.getByText(/^Meet: /)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Event chat' })).toBeVisible();

  await page.getByRole('button', { name: 'I cannot come' }).click();
  await expect(page.getByText('Your place goes to the next woman on the waitlist.')).toBeVisible();
  await page.getByRole('button', { name: 'Give up my place' }).click();
  await expect(page.getByRole('button', { name: 'I am coming' })).toBeVisible();
});

test('a full event puts her on the waitlist', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/events/turkish-circle');
  await expect(page.getByRole('heading', { name: 'This event is full' })).toBeVisible();
  await page.getByRole('button', { name: 'Join the waitlist' }).click();
  await expect(page.getByText('Waitlist · You are number 2')).toBeVisible();
  await page.getByRole('button', { name: 'Leave waitlist' }).click();
  await expect(page.getByRole('button', { name: 'Join the waitlist' })).toBeVisible();
});

test('she creates an event, then cancels it', async ({ page }) => {
  await page.goto('/events/new');
  await page.getByLabel('Date').fill(new Date().toISOString().slice(0, 10));
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Choose a date after today.')).toBeVisible();
  await expect(page.getByText('Say how many can come.')).toBeVisible();
  await expect(page.getByText('Confirm the venue is women only.')).toBeVisible();

  const title = `Qur'an circle ${Math.random().toString(36).slice(2, 7)}`;
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Date').fill(futureDay(9));
  await page.getByLabel('Start time').fill('18:30');
  await page.getByLabel('Area (public)').fill('Fatih');
  await page.getByLabel('Exact meeting point (private)').fill('Room 2, women’s centre');
  await page.getByLabel('Places').fill('8');
  await page.getByLabel(/I confirm the venue is women only/).check();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByRole('heading', { name: 'We are checking your event' })).toBeVisible();

  await page.getByRole('link', { name: 'View event' }).click();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  await expect(page.getByText('Meet: Room 2, women’s centre')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Report this event' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel event' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel event' }).click();
  await expect(page.getByText('Cancelled · By the organizer')).toBeVisible();
});

test('her own pictures show on the card and the page once approved', async ({
  page,
  context,
}, info) => {
  desktopOnly(info.project.name);
  const title = `Garden walk ${Math.random().toString(36).slice(2, 7)}`;
  await page.goto('/events/new');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Date').fill(futureDay(8));
  await page.getByLabel('Start time').fill('16:00');
  await page.getByLabel('Area (public)').fill('Fatih');
  await page.getByLabel('Exact meeting point (private)').fill('North gate');
  await page.getByLabel('Places').fill('8');
  await page.getByLabel(/I confirm the venue is women only/).check();

  const pick = async (button: string, file: string) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: button }).click();
    await (await chooser).setFiles(file);
  };
  await pick('Add picture On the card, square', 'package.json');
  await expect(page.getByText(/We could not use that picture/)).toBeVisible();
  await pick('Add picture On the card, square', 'public/images/hero-breakfast.jpg');
  await expect(page.getByRole('img', { name: 'Your picture for the card' })).toBeVisible();
  await pick('Add picture On its page, wide', 'public/images/istanbul.jpg');
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('link', { name: 'View event' }).click();
  await expect(page).toHaveURL(/\/events\/event-/);
  const url = page.url();
  const picture = page.getByRole('img', { name: `Picture for ${title}` });
  const loaded = () =>
    expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await loaded();
  const src = (await picture.getAttribute('src'))!;

  await switchTo(context, 'both');
  expect((await page.request.get(src)).status()).toBe(404);

  await switchTo(context, 'moderator');
  await page.goto(`/admin/posts/event/${url.split('/').pop()}`);
  await expect(page.getByRole('img', { name: 'The picture on the card' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'The picture on its page' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve, it goes live' }).click();
  await expect(page.getByText('Event approved. It is live.')).toBeVisible();

  await switchTo(context, 'both');
  await page.goto('/events');
  await picture.scrollIntoViewIfNeeded();
  await loaded();
});

test('the organizer approves, checks in and finishes her event', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/events/study-circle/attendees');
  await expect(page.getByRole('heading', { name: 'Check in, 3 going' })).toBeVisible();
  await page.getByRole('button', { name: 'Accept: Sara' }).click();
  await expect(page.getByRole('heading', { name: 'Check in, 4 going' })).toBeVisible();
  await page.getByLabel('Arrived: Fatima').check();
  await page.getByLabel('Arrived: Sara').check();
  await page.getByRole('button', { name: 'Finish event' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Finish event' }).click();
  await expect(page.getByText(/Event finished/)).toBeVisible();
  await page.goto('/events/study-circle');
  await expect(page.getByRole('heading', { name: 'How was it?' })).toBeVisible();
});

test('a moderator reads the meeting point and refuses an event with a reason', async ({
  page,
  context,
}, info) => {
  desktopOnly(info.project.name);
  const title = `Evening walk ${Math.random().toString(36).slice(2, 7)}`;
  await page.goto('/events/new');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Date').fill(futureDay(12));
  await page.getByLabel('Start time').fill('18:30');
  await page.getByLabel('Area (public)').fill('Fatih');
  await page.getByLabel('Exact meeting point (private)').fill('Behind the old gate');
  await page.getByLabel('Places').fill('8');
  await page.getByLabel(/I confirm the venue is women only/).check();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('link', { name: 'View event' }).click();
  await expect(page).toHaveURL(/\/events\/event-/);
  const url = page.url();

  await switchTo(context, 'moderator');
  await page.goto('/admin/posts');
  await page
    .getByRole('row')
    .filter({ hasText: title })
    .getByRole('link', { name: `Open ${title}` })
    .click();
  await expect(page.getByText('Behind the old gate')).toBeVisible();
  await page.getByText('Reject', { exact: true }).click();
  await page.getByLabel('Why, in words she will read').fill('Choose a public place.');
  await page.getByRole('button', { name: 'Reject event' }).click();
  await expect(page.getByText('Event rejected. The organizer sees why.')).toBeVisible();

  await switchTo(context, 'guest');
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'This event was not approved' })).toBeVisible();
  await expect(page.getByText('Choose a public place.')).toBeVisible();
  await page.goto('/account');
  await expect(page.getByText('Reason: Choose a public place.')).toBeVisible();
});

test('a live event is taken down with a reason, and restored', async ({ page, context }, info) => {
  desktopOnly(info.project.name);
  const title = `Tea circle ${Math.random().toString(36).slice(2, 7)}`;
  await page.goto('/events/new');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Date').fill(futureDay(13));
  await page.getByLabel('Start time').fill('17:00');
  await page.getByLabel('Area (public)').fill('Fatih');
  await page.getByLabel('Exact meeting point (private)').fill('Room 4');
  await page.getByLabel('Places').fill('6');
  await page.getByLabel(/I confirm the venue is women only/).check();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('link', { name: 'View event' }).click();
  await expect(page).toHaveURL(/\/events\/event-/);
  const url = page.url();

  await switchTo(context, 'moderator');
  const open = page.getByRole('link', { name: `Open ${title}` });
  await page.goto('/admin/posts');
  await open.click();
  await page.getByRole('button', { name: 'Approve, it goes live' }).click();
  await expect(page.getByText('Event approved. It is live.')).toBeVisible();
  // By address: live events can fill more than one page while the other tests run.
  await page.goto(`/admin/posts/event/${url.split('/').pop()}`);
  await page.getByRole('button', { name: 'Take it down' }).click();
  await expect(page.getByText('Choose or write a reason.')).toBeVisible();
  await page.getByLabel('Why you take it down, in words she will read').fill('The venue is mixed.');
  await page.getByRole('button', { name: 'Take it down' }).click();
  await expect(page.getByText('Taken down. She sees why, and can appeal.')).toBeVisible();
  await page.goto('/admin/posts?show=refused');
  await expect(page.getByRole('row').filter({ hasText: title })).toContainText(
    'The venue is mixed.',
  );

  await switchTo(context, 'guest');
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'This event was taken down' })).toBeVisible();
  await expect(page.getByText('The venue is mixed.')).toBeVisible();

  await switchTo(context, 'moderator');
  await page.goto('/admin/posts?show=refused');
  await open.click();
  await page.getByLabel('Why you restore it (staff only)').fill('She moved it.');
  await page.getByRole('button', { name: 'Restore it' }).click();
  await expect(page.getByText('Restored. It is live again.')).toBeVisible();
  await switchTo(context, 'guest');
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Your event is live' })).toBeVisible();
});

test('each add picture button fits under its picture', async ({ page }) => {
  await page.goto('/events/new');
  const places = page.locator('.pp');
  await expect(places).toHaveCount(2);
  for (const place of await places.all()) {
    const button = (await place.getByRole('button', { name: /^Add picture/ }).boundingBox())!;
    const frame = (await place.locator('.pp-frame').boundingBox())!;
    expect(button.width).toBeLessThanOrEqual(frame.width);
  }
});

test('the send button flies out when she points at it', async ({ page }, info) => {
  desktopOnly(info.project.name);
  await page.goto('/events/new');
  // The words leave the button whole, however long they are.
  const send = page.getByRole('button', { name: 'Send for review' });
  await send.hover();
  await expect
    .poll(() =>
      send.evaluate((button) => {
        const label = button.querySelector('.btn-fly-label')!.getBoundingClientRect();
        return label.left >= button.getBoundingClientRect().right;
      }),
    )
    .toBe(true);
});
