import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument, degrees } from 'pdf-lib';

async function planClick(page: Page, x: number, y: number) {
  const svg = page.locator('.overlay-surface');
  const box = (await svg.boundingBox())!;
  const [, , width, height] = (await svg.getAttribute('viewBox'))!.split(' ').map(Number);
  await page.mouse.click(box.x + x / width * box.width, box.y + y / height * box.height);
}

test('places, moves, edits, saves and prints a callout on its plan page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  await page.getByRole('button', { name: 'Callout (T)', exact: true }).click();
  await planClick(page, 250, 300);
  await planClick(page, 420, 150);
  const textbox = page.getByRole('textbox', { name: 'Callout note' });
  await expect(textbox).toBeFocused();
  await textbox.fill('Check door clearance\nConfirm on site');
  await page.getByRole('button', { name: 'Add callout', exact: true }).click();

  const callout = page.locator('[data-callout-id]');
  await expect(callout.locator('tspan')).toHaveText(['Check door clearance', 'Confirm on site']);
  const tip = page.getByTestId('callout-target');
  const start = (await tip.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + 30, start.y + 20, { steps: 4 });
  await page.mouse.up();
  const moved = (await tip.boundingBox())!;
  expect(moved.x).toBeGreaterThan(start.x + 15);

  const box = callout.locator('rect');
  const position = await box.getAttribute('x');
  await box.dblclick();
  await textbox.fill('Check door clearance\nConfirm on site\n施工');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(callout).toContainText('施工');
  await expect(box).toHaveAttribute('x', position!);
  const boxCenter = (await box.boundingBox())!;
  const x = boxCenter.x + boxCenter.width / 2;
  const y = boxCenter.y + boxCenter.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 45, y, { steps: 4 });
  await page.mouse.up();
  const movedBoxX = (await box.getAttribute('x'))!;
  expect(Number(movedBoxX)).toBeGreaterThan(Number(position));

  await page.getByRole('button', { name: 'Delete callout', exact: true }).click();
  await expect(callout).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo (⌘/Ctrl Z)' }).click();
  await expect(callout).toContainText('施工');

  const savedPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable project/ }).click();
  const saved = await readFile((await (await savedPromise).path())!);
  await page.getByLabel('Open PDF or project').setInputFiles({
    name: 'Callout plan.overlayer.json', mimeType: 'application/json', buffer: saved,
  });
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  await expect(callout).toContainText('施工');
  await expect(box).toHaveAttribute('x', movedBoxX);

  const exportPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  const bytes = await readFile((await (await exportPromise).path())!);
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo(1190.55);
  expect(pdf.getPage(0).getHeight()).toBeCloseTo(841.89);
  const text = await page.evaluate(async input => {
    const modulePath = '/src/pdf.ts';
    const { openDocument } = await import(/* @vite-ignore */ modulePath);
    const { document } = await openDocument(new Uint8Array(input));
    try {
      const content = await (await document.getPage(1)).getTextContent();
      return content.items.map((item: { str?: string }) => item.str ?? '').join(' ');
    } finally { await document.loadingTask.destroy(); }
  }, Array.from(bytes));
  expect(text).toContain('Check door clearance');
  expect(text).toContain('Confirm on site');
});

test('keeps the leader aligned on a rotated PDF at narrow editor widths', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto('/');
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  const source = await PDFDocument.create();
  source.addPage([300, 420]).setRotation(degrees(90));
  await page.getByLabel('Open PDF or project').setInputFiles({
    name: 'Rotated plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()),
  });
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  const tool = page.getByRole('button', { name: 'Callout (T)', exact: true });
  const help = page.getByRole('button', { name: 'Drawing help' });
  const helpBox = (await help.boundingBox())!;
  expect(helpBox.x + helpBox.width).toBeLessThanOrEqual(360);
  await tool.click();
  await planClick(page, 40, 100);
  await planClick(page, 250, 100);
  await page.getByRole('textbox', { name: 'Callout note' }).fill('Inspect conduit');
  await page.getByRole('button', { name: 'Add callout', exact: true }).click();

  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  const bytes = await readFile((await (await exported).path())!);
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPage(0).getRotation().angle).toBe(90);
  const leader = await page.evaluate(async input => {
    const modulePath = '/src/pdf.ts';
    const { openDocument } = await import(/* @vite-ignore */ modulePath);
    const opened = await openDocument(new Uint8Array(input));
    try {
      const pdfPage = await opened.document.getPage(1);
      const viewport = pdfPage.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width; canvas.height = viewport.height;
      await pdfPage.render({ canvas, viewport }).promise;
      const ctx = canvas.getContext('2d')!;
      const on = ctx.getImageData(200, 199, 1, 1).data;
      const off = ctx.getImageData(200, 180, 1, 1).data;
      return { on: on[0], off: off[0] };
    } finally { await opened.document.loadingTask.destroy(); }
  }, Array.from(bytes));
  expect(leader.on).toBeLessThan(160);
  expect(leader.off).toBe(255);
});
