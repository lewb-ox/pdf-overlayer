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

  await page.keyboard.press('r');
  await expect(hint).toHaveText('Click where the trunking starts.');
  await click(page, 100, 420);
  await expect(hint).toContainText('1 point · Click to add bends');
  await click(page, 300, 420);
  await expect(hint).toContainText('2 points · Click to add bends');
  await expect(hint).not.toContainText('first point');
  await expect(page.locator('.draft-bar')).toContainText('2 points');
  await page.keyboard.press('Escape');

  await page.keyboard.press('b');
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

  await page.keyboard.press('p');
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
  await page.keyboard.press('p');
  await expect(inspector.getByRole('group', { name: 'Point type to place' })).toBeVisible();
  await inspector.getByRole('button', { name: /^D Data outlet/ }).click();
  await expect(inspector.getByRole('button', { name: /^D Data outlet/ })).toHaveAttribute('aria-pressed', 'true');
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
  await page.keyboard.press('b');
  await expect(inspector.getByRole('group', { name: 'Colour category for new rooms' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The scale button warns while the scale is unset and starts measuring.
  await page.getByRole('button', { name: 'Scale not set' }).click();
  await expect(inspector).toContainText('Page scale');
  await inspector.getByLabel('Drawing scale, 1 to').fill('50');
  await inspector.getByRole('button', { name: 'Set' }).click();
  await expect(page.getByRole('button', { name: 'Scale 1:50' })).toBeVisible();
});

test('adds, edits and removes project point and route types, shown in the legend', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const inspector = page.getByRole('complementary', { name: 'Inspector' });

  await page.getByRole('button', { name: 'Add point type' }).click();
  const form = inspector.getByRole('form', { name: 'New point type' });
  await form.getByLabel('Name').fill('Ceiling speaker');
  await form.getByLabel('Code on plan').fill('spk');
  await form.getByRole('button', { name: 'Add' }).click();
  await expect(inspector.getByRole('button', { name: /^SPK Ceiling speaker/ })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 500, 300);
  await expect(page.getByTestId('plan-legend')).toContainText('Ceiling speaker');
  await expect(page.locator('[data-point-id]')).toContainText('SPK');

  // A placed type can be renamed but not removed.
  await page.keyboard.press('p');
  await inspector.getByRole('button', { name: 'Edit Ceiling speaker type' }).click();
  const edit = inspector.getByRole('form', { name: 'Edit point type' });
  await expect(edit.getByRole('button', { name: 'Remove' })).toBeDisabled();
  await edit.getByLabel('Name').fill('Pendant speaker');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('plan-legend')).toContainText('Pendant speaker');

  // Route types: add one with a line style, then remove an unused default.
  await page.getByRole('button', { name: 'Add route type' }).click();
  const route = inspector.getByRole('form', { name: 'New route type' });
  await route.getByLabel('Name').fill('Containment 50 mm');
  await route.getByLabel('Line style').selectOption({ label: 'Long dash' });
  await route.getByRole('button', { name: 'Add' }).click();
  await click(page, 100, 420); await click(page, 300, 420);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('plan-legend')).toContainText('Containment 50 mm');
  await page.keyboard.press('r');
  await inspector.getByRole('button', { name: 'Edit Conduit type' }).click();
  await inspector.getByRole('form', { name: 'Edit route type' }).getByRole('button', { name: 'Remove' }).click();
  await expect(inspector.getByRole('button', { name: /Conduit/ })).toHaveCount(0);

  // The types are saved in the project.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save editable project/ }).click();
  const project = JSON.parse(await (await import('node:fs/promises')).readFile((await (await download).path())!, 'utf8'));
  expect(project.state.pointTypes.map((t: { label: string }) => t.label)).toContain('Pendant speaker');
  expect(project.state.routeTypes.find((t: { label: string }) => t.label === 'Containment 50 mm').dash).toEqual([12, 4]);
  expect(project.state.routeTypes.map((t: { label: string }) => t.label)).not.toContain('Conduit');
});

test('warns when the legend covers the drawing, hides legend sections and opens project details from the header', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const legend = page.getByTestId('plan-legend');
  await expect(page.locator('.legend-overlap')).toHaveCount(0);

  // A point placed under the legend makes it cover markup.
  const box = (await legend.boundingBox())!;
  await page.keyboard.press('p');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.press('Escape');
  await expect(page.locator('.legend-overlap')).toContainText('The legend covers part of the drawing');
  await page.getByRole('button', { name: 'Keep it here' }).click();
  await expect(page.locator('.legend-overlap')).toHaveCount(0);

  // Leaving points out of this page's legend.
  await expect(legend).toContainText('Points');
  await page.getByRole('checkbox', { name: 'Points' }).uncheck();
  await expect(legend).not.toContainText('Points');
  await expect(legend).toContainText('AV1');

  // Project details from the file name; the revision tags new clouds.
  await page.getByRole('button', { name: 'Project details' }).click();
  const dialog = page.getByRole('dialog', { name: 'Project details' });
  await dialog.getByLabel('Revision').fill('P02');
  await dialog.getByLabel('Revision').press('Tab');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(legend).toContainText('P02');
  await page.keyboard.press('k');
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toContainText('New clouds are tagged “P02”');
});

test('shows shortcut keys, opens the callout editor beside its callout and removes unused categories from their row', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await expect(page.getByRole('button', { name: 'Point (P)', exact: true })).toContainText('P');
  await page.keyboard.press('m');
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toContainText('Page scale');
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'How to mark up a plan' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('t');
  await click(page, 200, 300);
  await click(page, 300, 150);
  const editor = page.getByRole('form', { name: 'Add callout' });
  const draft = (await page.locator('[data-callout-draft]').boundingBox())!;
  const box = (await editor.boundingBox())!;
  // Opens next to the new callout, not pinned to the bottom of the plan.
  expect(Math.abs(box.y - (draft.y + draft.height)) < 40 || Math.abs(box.y + box.height - draft.y) < 40).toBe(true);
  await page.keyboard.press('Escape');

  // AV4 is unused in the example, so it can be removed from its row; AV1 is used and cannot.
  await expect(page.getByRole('button', { name: 'Remove AV1' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove AV4' }).click();
  await expect(page.getByRole('button', { name: /^AV4/ })).toHaveCount(0);
});
