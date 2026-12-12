import { test, expect, type Page } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

async function ready(page: Page) {
  await expect(page.locator('.paper canvas')).toBeVisible();
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
}
async function click(page: Page, x: number, y: number) {
  const svg = page.locator('.overlay-surface');
  const box = (await svg.boundingBox())!;
  const [, , w, h] = (await svg.getAttribute('viewBox'))!.split(' ').map(Number);
  await page.mouse.click(box.x + x / w * box.width, box.y + y / h * box.height);
}

test('lists points by room, downloads a CSV and adds schedule pages to the PDF', async ({ page }) => {
  await page.goto('/'); await ready(page);
  // The example plan has a Seminar room (92–358, 192–363) and a Meeting room (652–888, 192–363).
  await page.locator('.sidebar').getByRole('button', { name: /Floor box/ }).click();
  await click(page, 200, 300);
  await page.getByLabel('Quantity').fill('2'); await page.getByLabel('Quantity').press('Enter');
  await page.locator('.sidebar').getByRole('button', { name: /Data outlet/ }).click();
  await click(page, 700, 250);
  await page.getByLabel('Mounting height').fill('450 mm AFF'); await page.getByLabel('Mounting height').press('Enter');
  await page.getByLabel('Point notes').fill('2 × Cat6A, "lockable"'); await page.getByLabel('Point notes').press('Tab');
  await click(page, 500, 100);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Schedule and counts' }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule and counts' });
  const rows = dialog.locator('tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Seminar room');
  await expect(rows.nth(0)).toContainText('Floor box');
  await expect(rows.nth(1)).toContainText('Meeting room');
  await expect(rows.nth(1)).toContainText('450 mm AFF');
  await expect(rows.nth(2)).toContainText('Not in a marked room');
  await expect(dialog.getByLabel('Totals')).toContainText('Data outlet 2');

  const csvPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download schedule (CSV)' }).click();
  const csvFile = await csvPromise;
  expect(csvFile.suggestedFilename()).toBe('Ground floor-schedule.csv');
  const csv = await readFile((await csvFile.path())!, 'utf8');
  expect(csv).toContain('1,2,Meeting room,AV2,,D,Data outlet,1,450 mm AFF,,"2 × Cat6A, ""lockable"""');
  expect(csv).toContain('1,3,AV & support,AV3,,,,0,,,');

  await page.getByRole('button', { name: 'Schedule and counts' }).click();
  await dialog.getByLabel('Add the schedule to the end of the exported PDF').check();
  await dialog.getByRole('button', { name: 'Close schedule' }).click();
  const pdfPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  const bytes = await readFile((await (await pdfPromise).path())!);
  const exported = await PDFDocument.load(bytes);
  expect(exported.getPageCount()).toBe(2);
  const sheet = exported.getPage(1);
  expect(Math.round(sheet.getWidth())).toBe(842);
  expect(Math.round(sheet.getHeight())).toBe(595);
  await mkdir('tmp', { recursive: true });
  await writeFile('tmp/schedule-export.pdf', bytes);

  // Turning the option off again leaves the plan pages only.
  await page.getByRole('button', { name: 'Schedule and counts' }).click();
  await dialog.getByLabel('Add the schedule to the end of the exported PDF').uncheck();
  await dialog.getByRole('button', { name: 'Close schedule' }).click();
  const again = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  expect((await PDFDocument.load(await readFile((await (await again).path())!))).getPageCount()).toBe(1);
});
