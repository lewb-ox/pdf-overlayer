import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

async function ready(page: Page) {
  await expect(page.locator('.paper canvas')).toBeVisible();
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
}
async function screen(page: Page, x: number, y: number) {
  const svg = page.locator('.overlay-surface');
  const box = (await svg.boundingBox())!;
  const [, , w, h] = (await svg.getAttribute('viewBox'))!.split(' ').map(Number);
  return { x: box.x + x / w * box.width, y: box.y + y / h * box.height };
}
async function click(page: Page, x: number, y: number) { const p = await screen(page, x, y); await page.mouse.click(p.x, p.y); }

test('places, edits, moves and exports points with counts in the legend', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const source = await PDFDocument.create();
  source.addPage([842, 595]);
  await page.getByLabel('Open PDF or project').setInputFiles({ name: 'Points.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) });
  await ready(page);

  await page.locator('.sidebar').getByRole('button', { name: /Floor box/ }).click();
  await expect(page.getByRole('button', { name: 'Point (P)', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 200, 200);
  await page.getByLabel('Quantity').fill('3'); await page.getByLabel('Quantity').press('Enter');
  await page.getByLabel('Mounting height').fill('Floor'); await page.getByLabel('Mounting height').press('Enter');
  await page.locator('.sidebar').getByRole('button', { name: /Data outlet/ }).click();
  await click(page, 400, 200);
  await click(page, 500, 200);
  const legend = page.getByTestId('plan-legend');
  await expect(legend).toContainText('Floor box × 3');
  await expect(legend).toContainText('Data outlet × 2');
  await expect(page.locator('[data-point-id]').first()).toContainText('FB×3');

  // Undo removes the last point; Delete removes the selected one.
  await page.keyboard.press('Control+z');
  await expect(legend).toContainText('Data outlet × 1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Select (V)', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Drag the floor box.
  const floorBox = page.locator('[data-point-id]').first();
  const box = (await floorBox.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 40, { steps: 5 }); await page.mouse.up();
  await expect(page.getByLabel('Quantity')).toHaveValue('3');

  const savePromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable/ }).click();
  const project = JSON.parse(await readFile((await (await savePromise).path())!, 'utf8'));
  expect(project.version).toBe(2);
  expect(project.state.points).toHaveLength(2);
  const [fb] = project.state.points;
  expect(fb).toMatchObject({ typeId: 'floor-box', quantity: 3, mountingHeight: 'Floor' });
  expect(fb.position.x).toBeGreaterThan(220);

  // Reopen the saved project, delete the data outlet, then export.
  await page.getByLabel('Open PDF or project').setInputFiles({ name: 'Points.overlayer.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await ready(page);
  await expect(page.getByTestId('plan-legend')).toContainText('Floor box × 3');
  await page.locator('[data-point-id]').nth(1).click();
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('plan-legend')).not.toContainText('Data outlet');
  const exportPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  const exported = await PDFDocument.load(await readFile((await (await exportPromise).path())!));
  expect(exported.getPageCount()).toBe(1);
});

test('rejects points in a version 1 project file', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const project = { format: 'pdf-overlayer', version: 1, filename: 'x.pdf', pdf: '', state: { categories: [{ id: 'a', label: 'A', color: '#000000', opacity: 0.3 }], overlays: [], legends: {}, points: [] } };
  await page.getByLabel('Open PDF or project').setInputFiles({ name: 'x.overlayer.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await expect(page.getByRole('alert')).toContainText('not a valid PDF Overlayer project');
});
