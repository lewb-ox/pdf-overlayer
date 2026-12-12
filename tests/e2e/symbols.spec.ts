import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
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

test('loads a symbol pack, places coloured symbols with attributes, and keeps them in the project', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await page.getByRole('button', { name: 'Symbol library', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Symbol library' });
  await expect(dialog).toContainText('None are built in');
  await dialog.getByLabel('Symbol pack file').setInputFiles({ name: 'bad.symbols.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"x"}') });
  await expect(dialog.getByRole('alert')).toContainText('not a PDF Overlayer symbol pack');
  await dialog.getByLabel('Symbol pack file').setInputFiles('tests/fixtures/test.symbols.json');
  await expect(dialog.getByLabel('Symbol pack', { exact: true })).toHaveValue('test-pack');
  await expect(dialog).toContainText('Simple shapes for automated tests');
  await dialog.getByLabel('Search symbols').fill('wed');
  await expect(dialog.getByRole('button', { name: /^Add / })).toHaveCount(1);
  await dialog.getByLabel('Search symbols').fill('');
  await dialog.getByRole('button', { name: 'Add Ring' }).click();
  await expect(dialog).toHaveCount(0);

  // The Point tool is now placing rings.
  await expect(page.getByRole('button', { name: 'Point (O)' })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 200, 300);
  const point = page.locator('[data-point-id]');
  await expect(point).toHaveCount(1);
  await expect(point.locator('path').first()).toHaveAttribute('stroke', '#2563EB');
  await page.getByLabel('Symbol rotation').selectOption('90');
  await page.getByLabel('Symbol size').selectOption('2');
  await page.getByLabel('Symbol mounting').fill('W300');
  await page.getByLabel('Symbol mounting').press('Enter');
  await expect(point).toContainText('W300');
  await page.getByText('Abbreviations for this symbol').click();
  await expect(page.getByText('C – Ceiling')).toBeVisible();

  // Colour the type for easy identification.
  await page.getByLabel('Ring colour').fill('#16a34a');
  await expect(point.locator('path').first()).toHaveAttribute('stroke', '#16a34a');
  await expect(page.getByTestId('plan-legend')).toContainText('Ring × 1');

  // The pack is kept in the browser, and the added symbol shows as in the project.
  await page.getByRole('button', { name: 'Symbol library', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Use Ring' })).toContainText('1 placed');
  await dialog.getByRole('button', { name: 'Add Hook' }).click();
  await page.getByRole('button', { name: 'Symbol library', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove Hook from project' }).click();
  await expect(dialog.getByRole('button', { name: 'Add Hook' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close symbol library' }).click();
  await expect(page.getByRole('button', { name: /Hook/ })).toHaveCount(0);

  const save = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable/ }).click();
  const project = JSON.parse(await readFile((await (await save).path())!, 'utf8'));
  expect(project.version).toBe(5);
  expect(Object.keys(project.state.symbols)).toEqual(['test-pack:ring']);
  expect(project.state.pointTypes.at(-1)).toMatchObject({ code: 'RG', color: '#16a34a', symbolId: 'test-pack:ring' });
  expect(project.state.points[0]).toMatchObject({ rotation: 90, size: 2, attributes: { mount: 'W300' } });

  // A saved project opens with its symbols even where the pack was never loaded.
  await page.evaluate(() => new Promise(resolve => { const r = indexedDB.deleteDatabase('pdf-overlayer-symbols'); r.onsuccess = r.onerror = r.onblocked = () => resolve(null); }));
  await page.getByLabel('Open PDF or project').setInputFiles({ name: 'Symbols.overlayer.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await ready(page);
  await expect(page.locator('[data-point-id]')).toContainText('W300');

  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  expect((await PDFDocument.load(await readFile((await (await exported).path())!))).getPageCount()).toBe(1);

  await page.getByRole('button', { name: 'More export options' }).click();
  await page.getByRole('menuitem', { name: /Export for CAD/ }).click();
  const dxf = page.waitForEvent('download');
  await page.getByRole('dialog', { name: 'Export for CAD' }).getByRole('button', { name: 'Download DXF' }).click();
  const text = await readFile((await (await dxf).path())!, 'latin1');
  expect(text).toContain('PDFO-POINT-RG');
  expect(text).toContain('\r\nW300\r\n');
});
