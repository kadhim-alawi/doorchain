// Flow tests for blueprint section 18. They simulate a browser with NO on-device model (the "unsupported device" rows)
// by removing Chrome's LanguageModel before the page loads, so they are deterministic and never download anything.
// On-device inference itself cannot be tested here; that is checked by hand (docs/HYBRID.md).
import { expect, test, type Page } from '@playwright/test';

const SCAM = 'Harborline Bank: your account is locked. Buy a gift card and read me the code within 30 minutes at https://harborline-verify.example/login';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { delete (globalThis as { LanguageModel?: unknown }).LanguageModel; });
});

async function paste(page: Page, text: string) {
  await page.goto('/#/check');
  await page.getByLabel('Paste a message you are unsure about').fill(text);
}

/** Bodies of every request to the AI endpoint. The weekly-scams refresh may call it on load (region only); a message must never appear in one. */
const aiBodies = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r) => { if (r.url().includes('firebasevertexai.googleapis.com')) seen.push(r.postData() ?? ''); });
  return seen;
};
const MESSAGE_WORDS = /harborline|gift card|verify\.example/i;

test('every screen has exactly one level-one heading', async ({ page }) => {
  for (const route of ['check', 'week', 'receipts', 'settings', 'circle', 'diagnostics']) {
    await page.goto(`/#/${route}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  }
});

test('unsupported device: asks for consent first and the message is not sent to the AI endpoint', async ({ page }) => {
  const ai = aiBodies(page);
  await paste(page, SCAM);
  await expect(page.getByText('This browser cannot check messages itself')).toBeVisible();
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(ai.filter((b) => MESSAGE_WORDS.test(b))).toEqual([]);
});

test('keyboard: Escape closes the consent sheet and focus returns to the message box', async ({ page }) => {
  await paste(page, SCAM);
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeHidden();
  await expect(page.getByLabel('Paste a message you are unsure about')).toBeFocused();
});

test('unsupported device: declining sends no message and does not crash', async ({ page }) => {
  const ai = aiBodies(page);
  await paste(page, SCAM);
  await page.getByRole('button', { name: 'Check this message' }).click();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeHidden();
  await page.waitForTimeout(500);
  expect(ai.filter((b) => MESSAGE_WORDS.test(b))).toEqual([]);
});

test('offline with no model: a labelled basic check that only uses fixed safety rules', async ({ page, context }) => {
  await paste(page, SCAM);
  await context.setOffline(true);
  await expect(page.getByText('You are offline')).toBeVisible();
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByText('Basic check, on this device')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'This looks like a scam' })).toBeVisible();
  await expect(page.getByText(/\bsafe\b/i)).toHaveCount(0);
});

test('a harmless message with no model offline is "We cannot tell", never "no red flags" or "safe"', async ({ page, context }) => {
  await paste(page, 'Hi Sam, your appointment is on Tuesday at 3.');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByRole('heading', { name: 'We cannot tell' })).toBeVisible();
});

test('receipts record the check without the message text', async ({ page, context }) => {
  await paste(page, SCAM);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByText('Basic check, on this device')).toBeVisible();
  await page.getByRole('link', { name: 'Receipts' }).click();
  await expect(page.getByRole('cell', { name: /message text, \d+ characters/ }).first()).toBeVisible();
  expect(await page.locator('main').innerText()).not.toContain('harborline-verify');
});

test('Strict private never shows the cloud consent sheet', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByLabel(/Strict private/).check();
  await paste(page, SCAM);
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeHidden();
  await expect(page.getByText(/Strict private is on/)).toBeVisible();
});

test('empty input keeps the button disabled; a very long message offers deep read consent', async ({ page }) => {
  await page.goto('/#/check');
  await expect(page.getByRole('button', { name: 'Check this message' })).toBeDisabled();
  await page.getByLabel('Paste a message you are unsure about').fill('word '.repeat(1500));
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByRole('heading', { name: 'Read the whole message in the cloud?' })).toBeVisible();
});
