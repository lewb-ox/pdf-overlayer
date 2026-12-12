import { test, expect, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

async function ready(page: Page) {
  await expect(page.locator('.paper canvas')).toBeVisible();
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
}
// Wide enough that one screen pixel is under half a PDF point with the inspector open, so snapping tolerances can be checked.
test.use({ viewport: { width: 1740, height: 1000 } });

async function screen(page: Page, x: number, y: number) {
  const svg = page.locator('.overlay-surface');
  const box = (await svg.boundingBox())!;
  const [, , w, h] = (await svg.getAttribute('viewBox'))!.split(' ').map(Number);
  return { x: box.x + x / w * box.width, y: box.y + y / h * box.height };
}
async function click(page: Page, x: number, y: number, modifiers: ('Alt' | 'Shift')[] = []) {
  const p = await screen(page, x, y);
  for (const key of modifiers) await page.keyboard.down(key);
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  for (const key of modifiers) await page.keyboard.up(key);
}
async function openPlan(page: Page) {
  const source = await PDFDocument.create();
  source.addPage([842, 595]); source.addPage([842, 595]);
  await page.getByLabel('Open PDF or project').setInputFiles({ name: 'Tracing.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) });
  await ready(page);
}
async function saved(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable/ }).click();
  const file = await download;
  const { readFile } = await import('node:fs/promises');
  return JSON.parse(await readFile((await file.path())!, 'utf8')).state;
}

test('draws rectangles that snap to neighbouring rooms, and copies rooms', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await openPlan(page);
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: 'Rectangle (R)', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 100, 100); await click(page, 300, 250);
  await expect(page.getByRole('textbox', { name: 'Room name', exact: true })).toHaveValue('Room 1');

  // The next room starts 1.5 points from the first room's corner and snaps onto it.
  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  const near = await screen(page, 301.5, 101);
  await page.mouse.move(near.x, near.y);
  await expect(page.getByTestId('snap-indicator')).toHaveAttribute('data-snap', 'vertex');
  await page.mouse.click(near.x, near.y);
  await click(page, 450, 250);

  // Alt turns snapping off: this point is close enough to the second room's top edge to snap.
  await page.keyboard.press('Escape');
  await page.keyboard.press('p');
  await click(page, 420, 101.5, ['Alt']);
  // Shift keeps the line level even though the pointer drifts.
  await click(page, 600, 109, ['Shift']);
  await click(page, 600, 200);
  await click(page, 420, 101.5, ['Alt']);

  let state = await saved(page);
  const [first, second, third] = state.overlays;
  // Clicks land on whole screen pixels, so the first room is only close to the points clicked.
  expect(first.vertices).toHaveLength(4);
  expect(Math.abs(first.vertices[1].x - 300)).toBeLessThan(1.5);
  expect(first.vertices[1].y).toBe(first.vertices[0].y);
  // Snapped corners match exactly.
  expect(second.vertices[0]).toEqual(first.vertices[1]);
  expect(second.vertices[3].x).toBe(first.vertices[1].x);
  expect(third.vertices[0].y).toBeCloseTo(101.5, 0);
  expect(third.vertices[1].y).toBeCloseTo(third.vertices[0].y, 5);

  // Duplicate with Ctrl+D, then copy to page 2 from the room panel.
  await page.locator(`[data-overlay-id="${first.id}"]`).click({ position: { x: 10, y: 10 } });
  await page.keyboard.press('Control+d');
  await expect(page.getByRole('textbox', { name: 'Room name', exact: true })).toHaveValue('Room 1');
  await page.getByLabel('Copy room to page').selectOption('1');
  await expect(page.locator('.notice-message')).toContainText('copied to page 2');
  state = await saved(page);
  expect(state.overlays).toHaveLength(5);
  expect(state.overlays[3].vertices[0]).toEqual({ x: first.vertices[0].x + 14, y: first.vertices[0].y + 14 });
  expect(state.overlays[4].page).toBe(1);
  expect(state.overlays[4].vertices).toEqual(state.overlays[3].vertices);
  expect(new Set(state.overlays.map((o: { number: number }) => o.number)).size).toBe(5);
});
