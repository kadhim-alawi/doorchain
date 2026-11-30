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

test('extension hand-off: text after # fills the box, is removed from the address bar, and never reaches the server', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto(`/#/check?text=${encodeURIComponent(SCAM)}`);
  await expect(page.getByLabel('Paste a message you are unsure about')).toHaveValue(SCAM);
  expect(page.url()).not.toContain('harborline');
  expect(requested.filter((u) => /harborline/i.test(decodeURIComponent(u.split('#')[0] ?? '')))).toEqual([]);
});

test('"Open full result" lands on a finished result in the full page, with the text in the box', async ({ page }) => {
  // A stand-in for Chrome's on-device model that always answers "likely scam", so a real result appears.
  await page.addInitScript(() => {
    const answer = JSON.stringify({ verdict: 'likely_scam', confidence: 'high', tactics: ['urgency'], impersonates: 'none', reason: 'It sets a deadline.' });
    (globalThis as { LanguageModel?: unknown }).LanguageModel = {
      availability: async () => 'available',
      params: async () => ({ defaultTopK: 3, maxTopK: 8, defaultTemperature: 1, maxTemperature: 2 }),
      create: async () => ({ prompt: async () => answer, promptStreaming: () => new ReadableStream({ start(c) { c.enqueue(answer); c.close(); } }), destroy() {}, inputUsage: 0, inputQuota: 9216, measureInputUsage: async () => 10 }),
    };
  });
  await page.goto(`/#/check?run=1&text=${encodeURIComponent(SCAM)}`);
  await expect(page.getByRole('heading', { name: 'This looks like a scam' })).toBeVisible();
  await expect(page.getByText('Checked on this device')).toBeVisible();
  await expect(page.getByLabel('Paste a message you are unsure about')).toHaveValue(SCAM);
  await expect(page.getByRole('navigation')).toBeVisible(); // the full page, not the small card
  expect(page.url()).not.toContain('harborline');
});

test('"Open full result" shows the card\'s own result with no new check (no model here, so a re-run could not produce it)', async ({ page }) => {
  const res = JSON.stringify({
    v: { verdict: 'likely_scam', confidence: 'high', tactics: ['urgency'], impersonates: 'none', reason: 'It sets a deadline.' },
    source: 'on_device', mode: 'ONLY_ON_DEVICE', ms: 7000, pv: 'triage-2',
  });
  await page.goto(`/#/check?run=1&text=${encodeURIComponent(SCAM)}&res=${encodeURIComponent(res)}`);
  await expect(page.getByRole('heading', { name: 'This looks like a scam' })).toBeVisible();
  await expect(page.getByText('Checked on this device')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Receipts' }).click();
  await expect(page.getByRole('cell', { name: 'ONLY_ON_DEVICE' }).first()).toBeVisible();
});

test('a handed-over "no red flags" is not trusted: the page does not show it', async ({ page }) => {
  const res = JSON.stringify({
    v: { verdict: 'no_red_flags', confidence: 'high', tactics: [], impersonates: 'none', reason: 'Fine.' },
    source: 'on_device', mode: 'ONLY_ON_DEVICE', ms: 1, pv: 'triage-2',
  });
  await page.goto(`/#/check?text=${encodeURIComponent(SCAM)}&res=${encodeURIComponent(res)}`);
  await expect(page.getByLabel('Paste a message you are unsure about')).toHaveValue(SCAM);
  await expect(page.getByRole('heading', { name: 'No red flags' })).toHaveCount(0);
});

test('a plain hand-off without run=1 fills the box but does not start a check', async ({ page }) => {
  await page.goto(`/#/check?text=${encodeURIComponent(SCAM)}`);
  await expect(page.getByLabel('Paste a message you are unsure about')).toHaveValue(SCAM);
  await page.waitForTimeout(800);
  // With no on-device model a started check would open the cloud question; none appears.
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toHaveCount(0);
});

test('extension small window: short result with a link to the full app, no nav and no text box', async ({ page, context }) => {
  await page.goto(`/#/check?compact=1&text=${encodeURIComponent(SCAM)}`);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByLabel('Paste a message you are unsure about')).toHaveCount(0);
  // No tap needed: the card checks as soon as it opens. With no on-device model here it asks about the cloud; decline, then go offline.
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Check this message' }).click();
  await expect(page.getByRole('heading', { name: 'This looks like a scam' })).toBeVisible();
  // Once a result shows, the card has nothing left to ask: no second "Check this message" button.
  await expect(page.getByRole('button', { name: 'Check this message' })).toHaveCount(0);
  const link = page.getByRole('link', { name: 'Open full result' });
  await expect(link).toHaveAttribute('href', /\/#\/check\?run=1&text=/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});

test('extension card: a cloud "yes" is not remembered, the card asks again next time', async ({ page }) => {
  const url = `/#/check?compact=1&text=${encodeURIComponent(SCAM)}`;
  await page.route('**/firebasevertexai.googleapis.com/**', (r) => r.abort()); // "yes" must not make a real cloud call in a test
  await page.goto(url);
  // The card checks on open; with no on-device model it goes straight to asking.
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeVisible();
  await page.getByRole('button', { name: /^Yes/ }).click();
  await page.goto('about:blank'); // the next card is a fresh load of the same address
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Check in the cloud?' })).toBeVisible();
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
