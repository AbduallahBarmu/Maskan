import { expect, test } from '@playwright/test';
import { signedOut, switchTo } from './support/session';

/** Clicks every field a woman types in, and lists those that change their looks. */
async function changed(page: import('@playwright/test').Page) {
  await page.waitForLoadState('networkidle');
  return page.evaluate(() => {
    const look = (el: Element) => {
      const c = getComputedStyle(el);
      return [c.borderColor, c.boxShadow, c.borderRadius, c.outlineStyle].join(' ');
    };
    const fields = [
      ...document.querySelectorAll<HTMLElement>(
        "input:not([type='checkbox'], [type='radio'], [type='range'], [type='file'], [type='hidden']), textarea",
      ),
    ].filter((f) => f.offsetParent && !(f as HTMLInputElement).disabled);
    const wrong = fields.filter((field) => {
      (document.activeElement as HTMLElement | null)?.blur();
      const parts = [field, field.parentElement!];
      const before = parts.map(look);
      field.focus();
      return parts.some((part, i) => look(part) !== before[i]);
    });
    return { fields: fields.length, wrong: wrong.map((f) => f.outerHTML.slice(0, 120)) };
  });
}

test('fields keep a plain border when she clicks them', async ({ page, context }) => {
  for (const path of [
    '/search',
    '/plans',
    '/messages/thread-1042',
    '/account/profile',
    '/listing/room-near-university',
  ]) {
    await page.goto(path);
    const result = await changed(page);
    expect(result.wrong, path).toEqual([]);
    if (path !== '/search') expect(result.fields, path).toBeGreaterThan(0);
  }
  await switchTo(context, 'moderator');
  await page.goto('/admin/reports');
  expect((await changed(page)).wrong).toEqual([]);
});

test.describe('signed out', () => {
  test.use({ storageState: signedOut });

  test('the sign-in fields stay plain, and the keyboard still shows where she is', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    const result = await changed(page);
    expect(result.fields).toBeGreaterThan(0);
    expect(result.wrong).toEqual([]);

    // From the last field on to a link or a button: that one has its outline.
    await page.keyboard.press('Tab');
    const outline = await page.evaluate(
      () => getComputedStyle(document.activeElement!).outlineStyle,
    );
    expect(outline).toBe('solid');
  });
});

test('a checkbox draws its scribble, by mouse and by keyboard', async ({ page }) => {
  await page.goto('/plans/new');
  const box = page.getByRole('checkbox', { name: 'Open to companions' });
  const scribble = page.locator('.chk-box', { has: box }).locator('path');
  await expect(box).toBeChecked();
  await expect(scribble).toHaveCSS('stroke-dashoffset', '0px');
  await page.getByText('Open to companions').click();
  await expect(box).not.toBeChecked();
  await expect(scribble).toHaveCSS('stroke-dashoffset', '420px');
  await box.press('Space');
  await expect(box).toBeChecked();
  await expect(scribble).toHaveCSS('stroke-dashoffset', '0px');
});
