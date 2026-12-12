import { test, expect, type Page } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

async function ready(page: Page) {
  await expect(page.locator('.paper canvas')).toBeVisible();
  await expect(page.locator('.busy-overlay')).toHaveCount(0);
}
async function exportBytes(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  return readFile((await (await download).path())!);
}

test('exports PDF layers and black and white patterns', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await expect(page.locator('.room-hatch')).toHaveCount(0);
  await page.getByLabel(/Black and white patterns/).check();
  await expect(page.locator('.room-hatch')).toHaveCount(3);
  await expect(page.locator('.room-hatch').first()).toHaveAttribute('d', /^M /);

  const bytes = await exportBytes(page);
  await mkdir('tmp', { recursive: true });
  await writeFile('tmp/polish-export.pdf', bytes);
  const pdf = await PDFDocument.load(bytes);
  const properties = pdf.catalog.lookup(PDFName.of('OCProperties'), PDFDict);
  const groups = properties.lookup(PDFName.of('OCGs'), PDFArray).asArray()
    .map(ref => (pdf.context.lookup(ref, PDFDict).lookup(PDFName.of('Name')) as PDFHexString).decodeText());
  expect(groups).toEqual(expect.arrayContaining(['Rooms', 'Legend']));
  // Every layer is listed in the viewer's layer panel and starts switched on.
  const config = properties.lookup(PDFName.of('D'), PDFDict);
  expect(config.lookup(PDFName.of('Order'), PDFArray).size()).toBe(groups.length);
  expect(config.lookup(PDFName.of('ON'), PDFArray).size()).toBe(groups.length);
  const contents = pdf.getPage(0).node.Contents()!;
  const streams = contents instanceof PDFArray ? contents.asArray().map(ref => pdf.context.lookup(ref)) : [contents];
  const text = streams.map(stream => new TextDecoder('latin1').decode(decodePDFRawStream(stream as PDFRawStream).decode())).join('\n');
  expect(text).toMatch(/\/OC \/PdfOverlayer\d+ BDC/);
  expect(text.match(/BDC/g)!.length).toBe(text.match(/EMC/g)!.length);

  // Turning patterns off removes the hatching again.
  await page.getByLabel(/Black and white patterns/).uncheck();
  await expect(page.locator('.room-hatch')).toHaveCount(0);
});

async function click(page: Page, x: number, y: number) {
  const svg = page.locator('.overlay-surface');
  const box = (await svg.boundingBox())!;
  const [, , w, h] = (await svg.getAttribute('viewBox'))!.split(' ').map(Number);
  await page.mouse.click(box.x + x / w * box.width, box.y + y / h * box.height);
}

test('draws a revision cloud with a tag, saves it and exports it on its own layer', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await mkdir('tmp', { recursive: true });
  await page.keyboard.press('k');
  await expect(page.getByRole('button', { name: 'Revision cloud (K)' })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 420, 220);
  await click(page, 560, 330);
  const cloud = page.locator('[data-cloud-id]');
  await expect(cloud).toHaveCount(1);
  await page.getByLabel('Revision tag').fill('B');
  await page.getByLabel('Revision tag').press('Enter');
  await expect(cloud.locator('text')).toHaveText('B');

  const save = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable/ }).click();
  const project = JSON.parse(await readFile((await (await save).path())!, 'utf8'));
  expect(project.version).toBe(4);
  expect(project.state.clouds).toHaveLength(1);
  expect(project.state.clouds[0]).toMatchObject({ revision: 'B', page: 0 });
  expect(project.state.clouds[0].width).toBeGreaterThan(120);

  const bytes = await exportBytes(page);
  await writeFile('tmp/cloud-export.pdf', bytes);
  const pdf = await PDFDocument.load(bytes);
  const groups = pdf.catalog.lookup(PDFName.of('OCProperties'), PDFDict).lookup(PDFName.of('OCGs'), PDFArray).asArray()
    .map(ref => (pdf.context.lookup(ref, PDFDict).lookup(PDFName.of('Name')) as PDFHexString).decodeText());
  expect(groups).toContain('Revision clouds');

  // Select it again from the plan and delete it.
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Revision tag')).toHaveCount(0);
  await click(page, 420, 275);
  await expect(page.getByLabel('Revision tag')).toHaveValue('B');
  await page.keyboard.press('Delete');
  await expect(cloud).toHaveCount(0);
});
