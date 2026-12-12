import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('exports visible rooms as paper-space overlay data for the DWG tool', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  await page.getByRole('button', { name: 'Export overlays for DWG' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export overlays for DWG' });
  await expect(dialog.getByLabel('Layout for page 1')).toHaveValue('Layout1');

  await dialog.getByLabel('Layout for page 1').fill('');
  await dialog.getByRole('button', { name: 'Download overlay data' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter a layout name for page 1.');

  await dialog.getByLabel('Layout for page 1').fill('A3 Plan');
  await dialog.getByLabel('Sheet origin X').fill('-5');
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download overlay data' }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe('Ground floor-dwg-overlays.json');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.notice-message')).toContainText('3 rooms');

  const overlays = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(overlays).toHaveLength(3);
  expect(overlays[0]).toMatchObject({ layout: 'A3 Plan', name: 'Seminar room', color: '#399b88', opacity: 0.3 });
  // Demo point (92, 192) on an 841.89 pt tall page, in mm with y up and a -5 mm origin.
  expect(overlays[0].vertices[0].x).toBeCloseTo(-5 + 92 * 25.4 / 72, 5);
  expect(overlays[0].vertices[0].y).toBeCloseTo((841.89 - 192) * 25.4 / 72, 5);
});
