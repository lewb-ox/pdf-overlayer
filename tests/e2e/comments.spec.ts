import { test, expect } from '@playwright/test';
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, degrees } from 'pdf-lib';
import { readFile } from 'node:fs/promises';

test('reviews, edits, replies to, and submits native comments on a rotated PDF', async ({ page }, testInfo) => {
  const source = await PDFDocument.create();
  source.addPage([600, 400]);
  const second = source.addPage([600, 400]);
  second.setCropBox(40, 50, 500, 300);
  second.setRotation(degrees(90));
  second.drawRectangle({ x: 120, y: 120, width: 200, height: 100, borderWidth: 2 });
  const note = source.context.obj({
    Type: 'Annot', Subtype: 'Text', P: second.ref, Rect: [140, 150, 158, 168],
    Contents: PDFHexString.fromText('Check the door swing'), T: PDFHexString.fromText('Alex'), Name: 'Comment',
  });
  // Also exercise replying to a direct annotation next to an unrelated link.
  const link = source.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [280, 280, 300, 300] });
  second.node.set(PDFName.of('Annots'), source.context.obj([note, source.context.register(link)]));

  await page.goto('/');
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  const input = page.getByLabel('Open PDF or project');
  await input.setInputFiles({ name: 'doors.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) });
  await page.getByRole('button', { name: 'Comments', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Comments' });
  await panel.getByRole('button', { name: /Check the door swing/ }).click();
  await expect(page.getByLabel('PDF page')).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'Show comment by Alex' })).toBeVisible();
  await panel.getByRole('button', { name: 'Edit', exact: true }).click();
  await panel.getByLabel('Comment', { exact: true }).fill('Check the clear width — 900 mm');
  await panel.getByRole('button', { name: 'Save comment' }).click();
  await panel.getByRole('button', { name: 'Reply', exact: true }).click();
  await panel.getByLabel('Author').fill('Morgan');
  await panel.getByLabel('Comment', { exact: true }).fill('I’ll verify on site.');
  await panel.getByRole('button', { name: 'Save comment' }).click();
  await panel.getByRole('button', { name: 'Add comment' }).click();
  await page.locator('.overlay-surface').click({ position: { x: 85, y: 100 } });
  await panel.getByLabel('Comment', { exact: true }).fill('避難経路');
  await panel.getByRole('button', { name: 'Save comment' }).click();

  const projectDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable project/ }).click();
  const project = await readFile((await (await projectDownload).path())!);
  await input.setInputFiles({ name: 'doors.overlayer.json', mimeType: 'application/json', buffer: project });
  await page.getByRole('button', { name: 'Comments', exact: true }).click();
  await panel.getByRole('button', { name: /Check the clear width/ }).click();
  await expect(panel.getByText('Reply to Alex')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('comments-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel.getByRole('button', { name: 'Download PDF with comments' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('comments-mobile.png') });

  const exportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  const overlayExport = await PDFDocument.load(await readFile((await (await exportDownload).path())!));
  expect(overlayExport.getPage(1).node.Annots()?.size()).toBe(4);

  const submitDownload = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Download PDF with comments' }).click();
  const download = await submitDownload;
  expect(download.suggestedFilename()).toBe('doors-comments.pdf');
  await download.saveAs(testInfo.outputPath('submitted.pdf'));
  const bytes = await readFile((await download.path())!);
  const submitted = await PDFDocument.load(bytes);
  const sheet = submitted.getPage(1);
  expect(sheet.getCropBox()).toEqual(second.getCropBox());
  expect(sheet.getRotation()).toEqual(second.getRotation());
  const annots = sheet.node.lookup(PDFName.of('Annots'), PDFArray);
  const edited = annots.lookup(0, PDFDict);
  const reply = annots.lookup(2, PDFDict);
  expect(annots.size()).toBe(4);
  expect(annots.get(0)).toBeInstanceOf(PDFRef);
  expect(reply.get(PDFName.of('IRT'))).toBe(annots.get(0));
  expect(edited.lookup(PDFName.of('Contents'), PDFHexString).decodeText()).toBe('Check the clear width — 900 mm');
  expect(annots.lookup(1, PDFDict).get(PDFName.of('Subtype'))).toBe(PDFName.of('Link'));

  await input.setInputFiles({ name: 'doors-comments.pdf', mimeType: 'application/pdf', buffer: bytes });
  await page.getByRole('button', { name: 'Comments', exact: true }).click();
  await expect(panel.getByText('I’ll verify on site.')).toBeVisible();
  await expect(panel.getByText('避難経路')).toBeVisible();
});

test('edits and adds text DXF comments without rewriting other group pairs', async ({ page }) => {
  const drawing = Buffer.from('  0\r\nSECTION\r\n  2\r\nENTITIES\r\n  0\r\nTEXT\r\n  1\r\n999\r\n999\r\nOriginal note\r\n  0\r\nENDSEC\r\n  0\r\nEOF\r\n', 'ascii');
  await page.goto('/');
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  const input = page.getByLabel('Open PDF or project');
  await input.setInputFiles({ name: 'drawing.dxf', mimeType: 'application/octet-stream', buffer: drawing });
  const dialog = page.getByRole('dialog', { name: 'DXF comments' });
  await expect(dialog.getByText('Original note')).toBeVisible();
  await dialog.getByRole('button', { name: 'Edit DXF comment 1' }).click();
  await dialog.getByLabel('Comment', { exact: true }).fill('Revised café');
  await dialog.getByRole('button', { name: 'Save comment' }).click();
  await dialog.getByRole('button', { name: 'Add comment' }).click();
  await dialog.getByLabel('Comment', { exact: true }).fill('Check Layout 1');
  await dialog.getByRole('button', { name: 'Save comment' }).click();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download DXF with comments' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('drawing-comments.dxf');
  const bytes = await readFile((await file.path())!);
  expect(bytes.toString('ascii')).toBe(drawing.toString('ascii').replace('Original note', 'Revised caf\\U+00E9')
    .replace('  0\r\nEOF', '999\r\nCheck Layout 1\r\n  0\r\nEOF'));
  await dialog.getByRole('button', { name: 'Close DXF comments' }).click();
  await input.setInputFiles({ name: 'drawing-comments.dxf', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(dialog.getByText('Revised café')).toBeVisible();
  await expect(dialog.getByText('Check Layout 1')).toBeVisible();
});

test('refuses a crafted DXF or project with a clear message and keeps the current plan open', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
  const input = page.getByLabel('Open PDF or project');
  const flood = Buffer.from('999\nx\n'.repeat(5001) + '  0\nEOF\n', 'ascii');
  await input.setInputFiles({ name: 'flood.dxf', mimeType: 'application/octet-stream', buffer: flood });
  await expect(page.getByRole('alert')).toContainText('more than 5,000 comments');
  await expect(page.getByRole('dialog', { name: 'DXF comments' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Dismiss error' }).click();
  const project = { format: 'pdf-overlayer', version: 1, filename: 'x'.repeat(300), pdf: 'AAAA',
    state: { categories: [{ id: 'a', label: 'A', color: '#000000', opacity: 0.3 }], overlays: [], legends: {} } };
  await input.setInputFiles({ name: 'long.overlayer.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await expect(page.getByRole('alert')).toContainText('file name is longer than 255 characters');
  await expect(page.locator('.document-name')).toContainText('Ground floor');
});
