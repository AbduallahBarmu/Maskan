import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { uniqueDates } from './support/dates';
import { signedInAs } from './support/session';

/** Layla sends Maryam a request, then opens its chat from the "sent" screen. */
async function openFreshChat(page: Page) {
  const dates = uniqueDates(30);
  await page.goto(`/listing/room-near-university/request?in=${dates.in}&out=${dates.out}`);
  await page.getByLabel(/I accept the house rules/).check();
  await page.getByLabel('Message to Maryam').fill('Salam Maryam, may I stay for my course?');
  await page.getByRole('button', { name: 'Send request' }).click();
  await page.getByRole('link', { name: 'Message Maryam' }).click();
  await expect(page).toHaveURL(/\/messages\/thread-/);
  await expect(page.getByRole('heading', { name: 'Maryam', level: 2 })).toBeVisible();
}

const log = (page: Page) => page.getByRole('log', { name: 'Conversation' });
const isPhone = (info: TestInfo) => info.project.name === 'phone';
const list = (page: Page) => page.getByRole('region', { name: 'Conversations' });

/**
 * The stay (or members) pane: beside the chat on desktop, in the bottom sheet on phones,
 * opened with "View stay" or "Members".
 */
async function sidePane(page: Page, info: TestInfo, button = 'View stay') {
  if (!isPhone(info)) return page.getByRole('complementary');
  await page.getByRole('button', { name: button }).click();
  return page.getByRole('dialog');
}

/** Report and Block are in the "…" menu in the chat header. */
async function chatMenu(page: Page, item: string) {
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

test('the list shows stay, plan and event chats as whole-row links', async ({ page }, info) => {
  await page.goto('/messages');
  await expect(page.getByRole('heading', { name: 'Messages', level: 1 })).toBeVisible();
  await expect(
    list(page)
      .getByRole('link', { name: /Maryam/ })
      .first(),
  ).toBeVisible();
  await expect(list(page).getByRole('link', { name: /Cappadocia plan/ })).toBeVisible();
  await expect(list(page).getByRole('link', { name: /Halal food walk/ })).toBeVisible();
  // Nothing is open yet: the middle pane asks her to choose (phones show only the list).
  const choose = page.getByRole('heading', { name: 'Choose a conversation' });
  if (isPhone(info)) await expect(choose).toBeHidden();
  else await expect(choose).toBeVisible();
});

test('Chats and Groups each show only their own, and a second press shows all', async ({
  page,
}) => {
  await page.goto('/messages');
  const chats = page.getByRole('button', { name: 'Chats', exact: true });
  const groups = page.getByRole('button', { name: 'Groups', exact: true });
  const cappadocia = list(page).getByRole('link', { name: /Cappadocia plan/ });
  const maryam = list(page).getByRole('link', { name: /Maryam/ });

  await groups.click();
  await expect(groups).toHaveAttribute('aria-pressed', 'true');
  await expect(cappadocia).toBeVisible();
  await expect(maryam).toHaveCount(0);

  await chats.click();
  await expect(groups).toHaveAttribute('aria-pressed', 'false');
  await expect(maryam.first()).toBeVisible();
  await expect(cappadocia).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search conversations' }).fill('cappa');
  await expect(page.getByText('No chat matches “cappa”.')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search conversations' }).fill('');

  await chats.click();
  await expect(maryam.first()).toBeVisible();
  await expect(cappadocia).toBeVisible();
});

test('search filters by name, and a row opens its chat beside the list', async ({ page }, info) => {
  await page.goto('/messages');
  await page.getByRole('searchbox', { name: 'Search conversations' }).fill('cappa');
  await expect(list(page).getByRole('link')).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Search conversations' }).fill('nobody here');
  await expect(page.getByText('No conversation matches “nobody here”.')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search conversations' }).fill('cappa');
  await list(page)
    .getByRole('link', { name: /Cappadocia plan/ })
    .click();
  await expect(page).toHaveURL(/\/messages\/thread-plan-cappadocia$/);
  await expect(page.getByRole('heading', { name: 'Cappadocia plan', level: 2 })).toBeVisible();
  // Group chats name who wrote each message.
  await expect(log(page).getByText('Fatima').first()).toBeVisible();
  if (isPhone(info)) {
    // A chat fills the phone: no list, no top menu, and a way back.
    await expect(list(page)).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
    await page.getByRole('link', { name: 'All messages' }).click();
    await expect(page).toHaveURL(/\/messages$/);
    await expect(list(page)).toBeVisible();
  } else {
    // The list stays, with what she typed in search and the open chat marked.
    await expect(page.getByRole('searchbox', { name: 'Search conversations' })).toHaveValue(
      'cappa',
    );
    await expect(list(page).getByRole('link', { name: /Cappadocia plan/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  }
});

test('a group chat lists its members instead of a stay', async ({ page }, info) => {
  await page.goto('/messages/thread-plan-cappadocia');
  const pane = await sidePane(page, info, 'Members');
  await expect(pane.getByRole('link', { name: 'Fatima' })).toBeVisible();
  await expect(pane.getByRole('link', { name: 'Noor' })).toBeVisible();
  await expect(pane.getByRole('link', { name: 'Open the plan' })).toBeVisible();
});

test('the payment note can be dismissed, and stays dismissed for that chat', async ({ page }) => {
  await page.goto('/messages/thread-1042');
  const note = page.getByText(/Maskan never takes payment/);
  await expect(note).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(note).toBeHidden();
  await page.reload();
  await expect(page.getByRole('log', { name: 'Conversation' })).toBeVisible();
  await expect(note).toBeHidden();
});

test('a paid stay chat shows the payment warning and the stay', async ({ page }, info) => {
  await page.goto('/messages/thread-1042');
  await expect(page.getByRole('heading', { name: 'Maryam', level: 2 })).toBeVisible();
  await expect(page.getByText(/Maskan never takes payment/)).toBeVisible();
  await expect(log(page).getByText('Wa alaykum salam. Yes, about 19:00.')).toBeVisible();
  await expect(
    log(page)
      .getByText(/, Read$/)
      .first(),
  ).toBeVisible();
  const aside = await sidePane(page, info);
  await expect(aside.getByRole('heading', { name: 'Your stay' })).toBeVisible();
  await expect(aside.getByText('Check-in')).toBeVisible();
  await expect(aside.getByRole('link', { name: 'Open stay' })).toHaveAttribute(
    'href',
    '/account/stays/stay-1042',
  );
});

test('sending a message and a quick reply', async ({ page }) => {
  await openFreshChat(page);
  await expect(log(page).getByText('Salam Maryam, may I stay for my course?')).toBeVisible();

  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Write a message first.')).toBeVisible();

  await page.getByLabel('Message', { exact: true }).fill('I arrive at 19:00 on the first day.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(log(page).getByText('I arrive at 19:00 on the first day.')).toBeVisible();
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('');

  await page.getByRole('button', { name: 'Thank you' }).click();
  await expect(log(page).getByText('Thank you', { exact: true })).toBeVisible();
  await expect(
    log(page)
      .getByText(/, Sent$/)
      .last(),
  ).toBeVisible();
});

test('a message that fails to send can be sent again', async ({ page }) => {
  await openFreshChat(page);
  const text = `Can I bring a small heater? ${Math.random().toString(36).slice(2, 7)}`;
  // The connection drops while this one message is on its way.
  let dropped = false;
  await page.route('**/messages/**', async (route) => {
    const request = route.request();
    if (!dropped && request.method() === 'POST' && request.postData()?.includes(text)) {
      dropped = true;
      return route.abort('internetdisconnected');
    }
    return route.continue();
  });
  await page.getByLabel('Message', { exact: true }).fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your message was not sent.')).toBeVisible();
  await expect(log(page).getByText(/, Not sent$/)).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Your message was not sent.')).toBeHidden();
  await expect(log(page).getByText(text)).toBeVisible();
});

test('asking for money first shows the safety note', async ({ page }) => {
  await openFreshChat(page);
  await page
    .getByLabel('Message', { exact: true })
    .fill('Should I send the deposit by IBAN first?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/This message is being checked by a moderator/)).toBeVisible();
});

test('reporting a message gives a reference', async ({ page }) => {
  await page.goto('/messages/thread-1042');
  await chatMenu(page, 'Report');
  await expect(page.getByRole('heading', { name: 'Report this message' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'The message' })
      .getByText('Salam Layla. Do you arrive before 22:00 on the 12th?'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Choose what is wrong.')).toBeVisible();
  await page.getByRole('radio', { name: 'Fraud or scam' }).click();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByRole('heading', { name: 'Report received' })).toBeVisible();
  await expect(page.getByText(/Reference RPT-\d{4}\./)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Block her too' })).toBeVisible();
});

test('blocking someone with a confirmed stay asks to cancel it first', async ({ page }) => {
  await page.goto('/messages/thread-1042');
  await chatMenu(page, 'Block');
  await expect(page.getByRole('heading', { name: 'Block Maryam?' })).toBeVisible();
  await expect(page.getByText(/You have a confirmed stay together/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel stay and block' })).toBeVisible();
});

test('blocking stops the chat, and unblocking opens it again', async ({
  page,
  browserName,
}, info) => {
  // Both projects share the sample data: run once, so they do not undo each other.
  test.skip(info.project.name !== 'desktop', 'Runs on one project only.');
  void browserName;
  await page.goto('/messages/thread-1057/block');
  await expect(page.getByRole('heading', { name: 'Block Zeynep?' })).toBeVisible();
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page.getByText('Zeynep cannot contact you.')).toBeVisible();

  await page.goto('/messages/thread-1057');
  await expect(page.getByText(/You blocked Zeynep/)).toBeVisible();
  await expect(page.getByLabel('Message', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Unblock' }).click();
  await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
});

test('a new message shows in the open chat and on the Messages tab without a reload', async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  await openFreshChat(page);
  const chat = page.url();

  // Maryam answers from her own browser.
  const host = await browser.newContext({ storageState: signedInAs('host') });
  const hostPage = await host.newPage();
  await hostPage.goto(chat);
  await hostPage.getByLabel('Message', { exact: true }).fill('Welcome, Layla! The room is ready.');
  await hostPage.getByRole('button', { name: 'Send' }).click();
  await expect(hostPage.getByRole('log').getByText('The room is ready.')).toBeVisible();

  // Layla's open chat shows it on its own.
  await expect(log(page).getByText('Welcome, Layla! The room is ready.')).toBeVisible({
    timeout: 15_000,
  });

  // Maryam writes again while Layla is on another page: the tab counts it.
  await page.goto('/account');
  const badge = page.getByLabel(/unread message/).filter({ visible: true });
  await expect(badge).toBeVisible();
  // The label has the exact count; the badge itself shows 9+ above nine.
  const count = async () => Number((await badge.getAttribute('aria-label'))!.match(/\d+/)![0]);
  const before = await count();
  await hostPage.getByLabel('Message', { exact: true }).fill('Do you need a towel?');
  await hostPage.getByRole('button', { name: 'Send' }).click();
  await expect(hostPage.getByRole('log').getByText('Do you need a towel?')).toBeVisible();
  // Other tests write to Layla at the same time: the count goes up by at least this one.
  await expect.poll(count, { timeout: 25_000 }).toBeGreaterThan(before);
  await host.close();
});
