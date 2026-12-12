import { test, expect, type Page } from '@playwright/test';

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

test('shows the right hint for each tool at the top of the plan', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const hint = page.locator('.tool-hint');
  await expect(hint).toHaveCount(0);

  await page.keyboard.press('l');
  await expect(hint).toHaveText('Click where the trunking starts.');
  await click(page, 100, 420);
  await expect(hint).toContainText('1 point · Click to add bends');
  await click(page, 300, 420);
  await expect(hint).toContainText('2 points · Click to add bends');
  await expect(hint).not.toContainText('first point');
  await expect(page.locator('.draft-bar')).toContainText('2 points');
  await page.keyboard.press('Escape');

  await page.keyboard.press('r');
  await click(page, 100, 420);
  await expect(hint).toHaveText('Click the opposite corner. Esc cancels.');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Measure' }).click();
  await click(page, 100, 500);
  await expect(hint).toHaveText('Click the second point of a known distance.');
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  await expect(hint).toHaveCount(0);
});

test('groups other exports under one menu and offers undo after a delete', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await expect(page.getByRole('button', { name: /^Save editable project/ })).toContainText('Save project');
  await page.getByRole('button', { name: 'More export options' }).click();
  await page.getByRole('menuitem', { name: /Schedule and counts/ }).click();
  await expect(page.getByRole('dialog', { name: 'Schedule and counts' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('o');
  await click(page, 500, 300);
  await expect(page.locator('[data-point-id]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  await click(page, 500, 300);
  await page.keyboard.press('Delete');
  await expect(page.locator('[data-point-id]')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Point deleted.' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo delete' }).click();
  await expect(page.locator('[data-point-id]')).toHaveCount(1);
});

test('shows the active tool and the selected item in the inspector', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(inspector).toContainText('Nothing selected');

  // The point tool shows what it places, and the type can be changed there.
  await page.keyboard.press('o');
  await expect(inspector.getByRole('group', { name: 'Point type to place' })).toBeVisible();
  await inspector.getByRole('button', { name: /Data outlet/ }).click();
  await expect(inspector.getByRole('button', { name: /Data outlet/ })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 500, 300);
  await expect(inspector).toContainText('Point · Data outlet');
  await inspector.getByLabel('Mounting height').fill('450 mm AFF');
  await inspector.getByLabel('Mounting height').press('Enter');
  await page.keyboard.press('Escape');
  await expect(inspector).toContainText('Nothing selected');

  // Selecting it again brings its details back beside the plan.
  await page.keyboard.press('v');
  await click(page, 500, 300);
  await expect(inspector.getByLabel('Mounting height')).toHaveValue('450 mm AFF');

  // Room tools show the colour category new rooms will use.
  await page.keyboard.press('r');
  await expect(inspector.getByRole('group', { name: 'Colour category for new rooms' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The scale button warns while the scale is unset and starts measuring.
  await page.getByRole('button', { name: 'Scale not set' }).click();
  await expect(inspector).toContainText('Page scale');
  await inspector.getByLabel('Drawing scale, 1 to').fill('50');
  await inspector.getByRole('button', { name: 'Set' }).click();
  await expect(page.getByRole('button', { name: 'Scale 1:50' })).toBeVisible();
});
