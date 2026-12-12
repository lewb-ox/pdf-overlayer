import { test, expect, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

async function ready(page: Page) {
  await expect(page.locator('.paper canvas')).toBeVisible();
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
}
async function point(page: Page, x: number, y: number) {
  const svg = page.locator('.overlay-surface');
  const box = (await svg.boundingBox())!;
  const [, , w, h] = (await svg.getAttribute('viewBox'))!.split(' ').map(Number);
  await page.mouse.click(box.x + x / w * box.width, box.y + y / h * box.height);
}
async function openPlan(page: Page, name = 'Level 2.pdf') {
  const source = await PDFDocument.create();
  source.addPage([842, 595]); source.addPage([842, 595]);
  await page.getByLabel('Open PDF or project').setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) });
  await ready(page);
  await expect(page.locator('.document-name')).toContainText(name);
}
async function drawRoom(page: Page) {
  await page.getByRole('button', { name: 'Straight edge (P)', exact: true }).click();
  for (const [x, y] of [[100, 100], [300, 100], [300, 250], [100, 250]]) await point(page, x, y);
  await page.keyboard.press('Enter');
}

test('restores autosaved work after a reload, and can discard it', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await expect(page.getByRole('region', { name: 'Restore unsaved work' })).toHaveCount(0);
  await openPlan(page);
  await drawRoom(page);
  await page.getByRole('textbox', { name: 'Room name', exact: true }).fill('Boardroom');
  await page.getByRole('textbox', { name: 'Room name', exact: true }).press('Enter');
  await page.waitForTimeout(2000);
  page.on('dialog', dialog => void dialog.accept());
  await page.reload(); await ready(page);
  const offer = page.getByRole('region', { name: 'Restore unsaved work' });
  await expect(offer).toContainText('Level 2.pdf');
  await offer.getByRole('button', { name: /Restore/ }).click();
  await ready(page);
  await expect(page.locator('.document-name')).toContainText('Level 2.pdf');
  await expect(page.getByTestId('plan-legend')).toContainText('Boardroom');
  await expect(page.getByLabel('Unsaved changes')).toBeVisible();
  await page.waitForTimeout(2000);
  await page.reload(); await ready(page);
  await page.getByRole('region', { name: 'Restore unsaved work' }).getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('region', { name: 'Restore unsaved work' })).toHaveCount(0);
  await page.reload(); await ready(page);
  await expect(page.locator('.demo-banner')).toContainText('Example plan');
  await expect(page.getByRole('region', { name: 'Restore unsaved work' })).toHaveCount(0);
});

test('shares legend text and issue details across pages', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await openPlan(page);
  await drawRoom(page);
  await page.getByText('Project details', { exact: true }).click();
  for (const [label, text] of [['Project legend title', 'North Building'], ['Drawing number', 'AV-L2-001'], ['Revision', 'P01'], ['Status', 'For pricing'], ['Issued by', 'AV team']]) {
    await page.getByLabel(label, { exact: true }).fill(text);
    await page.getByLabel(label, { exact: true }).press('Tab');
  }
  await page.getByLabel('Issue date', { exact: true }).fill('2026-12-12');
  const legend = page.getByTestId('plan-legend');
  await expect(legend).toContainText('North Building');
  await expect(legend).toContainText('Drawing AV-L2-001 · Rev P01 · For pricing');
  await expect(legend).toContainText('Issued 12 Dec 2026 by AV team');

  // A page override wins on that page only, and can be reset.
  await page.getByText('Edit legend text', { exact: true }).click();
  await expect(page.getByLabel('Legend title', { exact: true })).toHaveValue('North Building');
  await page.getByLabel('Legend title', { exact: true }).fill('North Building - Level 2');
  await page.getByLabel('Legend title', { exact: true }).press('Tab');
  await expect(legend).toContainText('North Building - Level 2');
  await page.getByRole('button', { name: 'Use project text on this page' }).click();
  await expect(legend).not.toContainText('Level 2');

  await page.getByRole('button', { name: 'Select (V)', exact: true }).click();
  await page.getByLabel('PDF page').selectOption('1');
  await drawRoom(page);
  await expect(page.getByTestId('plan-legend')).toContainText('North Building');
  await expect(page.getByTestId('plan-legend')).toContainText('Rev P01');
});

test('zooms around the pointer with Ctrl and the scroll wheel', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const paper = page.locator('.paper');
  const before = (await paper.boundingBox())!;
  const svg = (await page.locator('.overlay-surface').boundingBox())!;
  const x = svg.x + svg.width * 0.25, y = svg.y + svg.height * 0.25;
  await page.mouse.move(x, y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await paper.boundingBox())!.width).toBeGreaterThan(before.width * 1.3);
  const after = (await page.locator('.overlay-surface').boundingBox())!;
  // The point under the pointer stays in place.
  const fraction = (x - after.x) / after.width;
  expect(Math.abs(fraction - 0.25)).toBeLessThan(0.02);
  // A plain wheel scrolls instead of zooming.
  const width = (await paper.boundingBox())!.width;
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(200);
  expect((await paper.boundingBox())!.width).toBeCloseTo(width, 0);
});
