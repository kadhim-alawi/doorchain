// Runs against the production build (`vite preview`), because the service worker only exists there.
import { expect, test } from '@playwright/test';

const box = 'Paste a message you are unsure about';

test('the app shell opens with no connection after one visit', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByLabel(box)).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByLabel(box)).toBeVisible();
  await expect(page.getByText('You are offline')).toBeVisible();
});
