import { expect, test, type Page } from '@playwright/test';

/**
 * Chats are shared by every test and both projects, so tests that send messages first
 * open their own chat by sending a request on dates no other run will pick.
 */
function freshDates(nights: number) {
  const start = new Date(Date.UTC(2032, 0, 1) + Math.floor(Math.random() * 3000) * 86_400_000);
  const end = new Date(start.getTime() + nights * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { in: iso(start), out: iso(end) };
}

/** Layla sends Maryam a request, then opens its chat from the "sent" screen. */
async function openFreshChat(page: Page) {
  const dates = freshDates(30);
  await page.goto(`/listing/room-near-university/request?in=${dates.in}&out=${dates.out}`);
  await page.getByLabel(/I accept the house rules/).check();
  await page.getByLabel('Message to Maryam').fill('Salam Maryam, may I stay for my course?');
  await page.getByRole('button', { name: 'Send request' }).click();
  await page.getByRole('link', { name: 'Message Maryam' }).click();
  await expect(page).toHaveURL(/\/messages\/thread-/);
  await expect(page.getByRole('heading', { name: 'Maryam', level: 1 })).toBeVisible();
}

const log = (page: Page) => page.getByRole('log', { name: 'Conversation' });

test('the inbox lists stay, plan and event chats', async ({ page }) => {
  await page.goto('/messages');
  await expect(page.getByRole('heading', { name: 'Messages', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open chat with Maryam' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open chat with Cappadocia plan' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open chat with Halal food walk' })).toBeVisible();
});

test('a paid stay chat shows the payment warning and the stay', async ({ page }) => {
  await page.goto('/messages/thread-1042');
  await expect(page.getByRole('heading', { name: 'Maryam', level: 1 })).toBeVisible();
  await expect(page.getByText(/Maskan never takes payment/)).toBeVisible();
  await expect(log(page).getByText('Wa alaykum salam. Yes, about 19:00.')).toBeVisible();
  await expect(
    log(page)
      .getByText(/, Read$/)
      .first(),
  ).toBeVisible();
  const aside = page.getByRole('complementary');
  await expect(aside.getByRole('heading', { name: 'Your stay' })).toBeVisible();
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
  await page.getByRole('link', { name: 'Report', exact: true }).click();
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
  await page.getByRole('link', { name: 'Block' }).click();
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
