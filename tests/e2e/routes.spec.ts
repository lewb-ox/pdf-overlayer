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

test('sets a page scale, measures rooms and draws routes with lengths', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await expect(page.locator('.scale-section')).toContainText('Not set');

  // Measure 300 points on the plan as 6 m, so one point is 2 cm.
  await page.getByRole('button', { name: 'Measure' }).click();
  await click(page, 100, 500);
  await click(page, 400, 500);
  await page.getByLabel('Real distance').fill('6000 mm');
  await page.getByRole('button', { name: 'Set scale' }).click();
  await expect(page.locator('.scale-section')).toContainText(/Calibrated, about 1:\d+/);

  // The Seminar room (92–358 × 192–363) is about 266 × 171 points, so about 18 m².
  await page.getByRole('button', { name: /^Select/ }).click();
  await click(page, 200, 300);
  const footer = page.locator('.room-properties-footer').first();
  await expect(footer).toContainText(/1[78]\.\d m²/);

  // A cable tray route, finished with Enter.
  await page.locator('.sidebar').getByRole('button', { name: /Cable tray/ }).click();
  await click(page, 100, 420);
  await click(page, 300, 420);
  await expect(page.getByRole('button', { name: /Finish route/ })).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-route-id]')).toHaveCount(1);
  await expect(page.getByTestId('plan-legend')).toContainText(/Cable tray · (3\.9\d|4\.0\d) m/);

  // A trunking route, finished by clicking its last point again.
  await page.locator('.sidebar').getByRole('button', { name: /Trunking/ }).click();
  await click(page, 500, 420);
  await click(page, 600, 420);
  await click(page, 600, 470);
  await click(page, 600, 470);
  await expect(page.locator('[data-route-id]')).toHaveCount(2);
  await expect(page.getByTestId('plan-legend')).toContainText(/Trunking · (2\.9\d|3\.0\d) m/);
  await page.getByLabel('Route notes').fill('Above ceiling');
  await page.getByLabel('Route notes').press('Tab');

  // The schedule lists both routes with their lengths.
  await page.getByRole('button', { name: 'Schedule and counts' }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule and counts' });
  const routes = dialog.getByRole('table', { name: 'Routes' }).locator('tbody tr');
  await expect(routes).toHaveCount(2);
  await expect(routes.nth(0)).toContainText('Trunking');
  await expect(routes.nth(0)).toContainText('Above ceiling');
  await expect(routes.nth(1)).toContainText('Cable tray');
  await expect(dialog.getByLabel('Totals')).toContainText(/Cable tray \d\.\d\d m/);
  await dialog.getByLabel('Add the schedule to the end of the exported PDF').check();
  await dialog.getByRole('button', { name: 'Close schedule' }).click();

  // Typing a drawing scale replaces the measured one.
  await page.getByLabel('Drawing scale, 1 to').fill('100');
  await page.getByRole('button', { name: 'Set', exact: true }).click();
  await expect(page.locator('.scale-section')).toContainText('1:100');

  const savePromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable/ }).click();
  const project = JSON.parse(await readFile((await (await savePromise).path())!, 'utf8'));
  expect(project.version).toBe(3);
  expect(project.state.routes).toHaveLength(2);
  expect(project.state.routes[1]).toMatchObject({ typeId: 'trunking', notes: 'Above ceiling' });
  expect(project.state.routes[1].vertices).toHaveLength(3);
  expect(project.state.scales[0].source).toBe('1:100');

  const exportPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  const bytes = await readFile((await (await exportPromise).path())!);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  await mkdir('tmp', { recursive: true });
  await writeFile('tmp/routes-export.pdf', bytes);

  // Reopening the project keeps the scale and routes; deleting a route updates the legend.
  await page.getByLabel('Open PDF or project').setInputFiles({ name: 'Routes.overlayer.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await ready(page);
  await expect(page.locator('.scale-section')).toContainText('1:100');
  await page.getByRole('button', { name: /^Select/ }).click();
  await click(page, 200, 420);
  await expect(page.getByLabel('Route type', { exact: true })).toHaveValue('tray');
  await page.keyboard.press('Delete');
  await expect(page.locator('[data-route-id]')).toHaveCount(1);
  await expect(page.getByTestId('plan-legend')).not.toContainText('Cable tray');
});
