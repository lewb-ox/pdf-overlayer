import { test, expect } from '@playwright/test';

const HOSTED = 'http://127.0.0.1:4173/';

test('the hosted build keeps working offline after the first visit', async ({ page, context }) => {
  await page.goto(HOSTED);
  await expect(page.locator('.paper canvas')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.paper canvas')).toBeVisible();
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  await expect(page.locator('.demo-banner')).toContainText('Example plan');
  // Lazily loaded code is cached too: exporting needs pdf-lib and the legend fonts.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await context.setOffline(false);
});
