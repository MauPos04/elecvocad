import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { objects, openApp, placeShape, selection, shot } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

const screen = (page: Page, w: [number, number, number]) => page.evaluate((p) => (window as any).__elecvocad.viewport.worldToScreen(p), w);
const night = async (page: Page) => { await page.getByTestId('scheme-dark').click(); };
const prim = (o: any) => o.primitive as string;

test('F1-US-50: freehand and straight-line drawings become solids; revolve in the inspector; light and night', async ({ page }) => {
  // Freehand: a closed loop drawn with the mouse.
  await page.getByTestId('btn-draw').click();
  await page.getByTestId('draw-free').click();
  await expect(page.getByTestId('tool-hint')).toBeVisible();
  const c = [-40, 0, 0] as const;
  const pts = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [c[0] + 15 * Math.cos(a), c[1] + 15 * Math.sin(a), 0] as [number, number, number]; });
  const sp = [];
  for (const p of pts) sp.push(await screen(page, p));
  await page.mouse.move(sp[0].x, sp[0].y);
  await page.mouse.down();
  for (const p of sp.slice(1)) await page.mouse.move(p.x, p.y, { steps: 2 });
  await page.mouse.up();
  await expect.poll(async () => (await objects(page)).length).toBe(1);
  let [o] = await objects(page) as any[];
  expect(prim(o)).toBe('sketch');
  expect(o.params.closed).toBe(true);
  expect(o.transform.scale[0]).toBeGreaterThan(26);
  expect(o.transform.scale[2]).toBe(10);
  await expect(page.getByTestId('tool-hint')).toBeHidden();
  // Straight lines: four clicks, double-click to finish (closed: three or more points), on the grid.
  await page.keyboard.press('Escape');
  await page.getByTestId('btn-draw').click();
  await page.getByTestId('draw-line').click();
  for (const w of [[10, -10, 0], [30, -10, 0], [30, 10, 0]] as [number, number, number][]) { const p = await screen(page, w); await page.mouse.click(p.x, p.y); }
  const last = await screen(page, [10, 10, 0]);
  await page.mouse.dblclick(last.x, last.y);
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  o = (await objects(page) as any[])[1];
  expect(o.params.points).toEqual([10, -10, 30, -10, 30, 10, 10, 10]);
  expect(o.transform.scale).toEqual([20, 20, 10]);
  // Inspector: revolve the square around its left edge → a 40 mm round solid 20 mm tall.
  await page.getByTestId('sketch-op').selectOption('revolve');
  await expect(page.getByTestId('sketch-angle')).toHaveValue('360');
  o = (await objects(page) as any[])[1];
  expect(o.params.op).toBe('revolve');
  expect(o.transform.scale.map((v: number) => Math.round(v))).toEqual([40, 40, 20]);
  await page.getByTestId('sketch-angle').fill('180');
  await page.getByTestId('sketch-angle').press('Enter');
  await expect.poll(async () => ((await objects(page)) as any[])[1].params.angle).toBe(180);
  await shot(page, 'p9-01-drawings-light');
  await night(page);
  await shot(page, 'p9-02-drawings-night');
  // Undo goes back step by step; the drawings are saved with the project.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => ((await objects(page)) as any[])[1].params.angle).toBe(360);
});

test('F1-US-51/52: new shapes in the catalogue; put on a face; new shapes on faces; measure between two points', async ({ page }) => {
  for (const s of ['capsule', 'nut', 'arrow', 'cross']) await expect(page.getByTestId(`shape-${s}`)).toBeVisible();
  await placeShape(page, 'box', [0, 0, 0]);
  await placeShape(page, 'nut', [50, 0, 0]);
  let objs = await objects(page);
  expect(objs).toHaveLength(2);
  const nut = objs[1];
  await expect(page.getByTestId('insp-ratio')).toHaveValue('0.5');
  // Put the selected nut on the right side face of the box.
  expect(await selection(page)).toEqual([nut.id]);
  await page.getByTestId('btn-place-face').click();
  await expect(page.getByTestId('tool-hint')).toBeVisible();
  const side = await screen(page, [10, 0, 10]);
  await page.mouse.click(side.x, side.y);
  await expect.poll(async () => (await objects(page))[1].transform.position[0]).toBeCloseTo(10, 0);
  objs = await objects(page);
  expect(objs[1].transform.position[2]).toBeGreaterThan(2);
  expect(objs[1].transform.position[2]).toBeLessThan(18);
  expect(Math.abs(objs[1].transform.rotation[1]) + Math.abs(objs[1].transform.rotation[0])).toBeGreaterThan(80);
  // With "On faces" checked, a new capsule clicked on the top of the box stands on it.
  await page.getByTestId('toggle-faces').check();
  await placeShape(page, 'capsule', [-5, -5, 20]);
  await expect.poll(async () => (await objects(page)).length).toBe(3);
  objs = await objects(page);
  expect(objs[2].transform.position[2]).toBeCloseTo(20, 1);
  // Measure (K): two clicks on the plane, 40 mm apart along X.
  await page.getByTestId('btn-measure').click();
  for (const w of [[-60, -40, 0], [-20, -40, 0]] as [number, number, number][]) { const p = await screen(page, w); await page.mouse.click(p.x, p.y); }
  await expect(page.getByTestId('measure-distance')).toHaveText('40 mm');
  await expect(page.getByTestId('measure-label')).toContainText('ΔX 40');
  await shot(page, 'p9-03-faces-measure-light');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('measure-label')).toBeHidden();
  // The setting is remembered after a reload.
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('toggle-faces')).toBeChecked();
});

test('F1-US-53: double-click a group to edit its parts in place; new shapes join it when done', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await placeShape(page, 'cylinder', [30, 0, 0]);
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Control+a');
  await page.getByTestId('btn-group').click();
  let objs = await objects(page);
  expect(objs).toHaveLength(1);
  const box = await screen(page, [0, 0, 10]);
  await page.mouse.dblclick(box.x, box.y);
  await expect(page.getByTestId('group-edit-bar')).toBeVisible();
  objs = await objects(page);
  expect(objs.map((o) => o.kind)).toEqual(['primitive', 'primitive']);
  // Change a part and add a new shape while the group is open.
  await placeShape(page, 'sphere', [-30, 0, 0]);
  await shot(page, 'p9-04-group-edit-light');
  await page.getByTestId('group-edit-done').click();
  await expect(page.getByTestId('group-edit-bar')).toBeHidden();
  objs = await objects(page);
  expect(objs).toHaveLength(1);
  expect(objs[0].kind).toBe('group');
  expect(objs[0].children!.length).toBe(3);
});

test('F1-US-54: local version history: save, change, restore, survives a reload', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  // Editing already left one automatic version.
  await page.getByTestId('btn-versions').click();
  await expect(page.getByTestId('version-row')).toHaveCount(1);
  await expect(page.getByTestId('version-row')).toContainText(/automática/);
  await page.getByTestId('version-label').fill('caja sola');
  await page.getByTestId('version-save').click();
  await expect(page.getByTestId('version-row')).toHaveCount(2);
  await expect(page.getByTestId('version-row').first()).toContainText('caja sola');
  // Saving again without changes is refused.
  await page.getByTestId('version-save').click();
  await expect(page.getByTestId('version-row')).toHaveCount(2);
  await page.getByTestId('versions-close').click();
  await placeShape(page, 'sphere', [40, 0, 0]);
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await page.getByTestId('btn-versions').click();
  await expect(page.getByTestId('version-row').first()).toContainText('caja sola');
  await shot(page, 'p9-05-versions-light');
  await page.getByTestId('version-restore-0').click();
  await expect.poll(async () => (await objects(page)).length).toBe(1);
  // Restoring is one undo step.
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await objects(page)).length).toBe(2);
});

test('F1-US-55/57: laser SVG (outline and slice, parts in a row) and 3MF export', async ({ page }) => {
  await page.getByTestId('project-name').fill('mesa taller');
  await page.getByTestId('project-name').press('Enter');
  await page.getByTestId('example3d-workbench').click();
  await expect.poll(async () => (await objects(page)).length).toBe(6);
  await page.getByTestId('export-menu').locator('summary').click();
  await page.getByTestId('btn-export-laser').click();
  await expect(page.getByTestId('laser-dialog')).toBeVisible();
  await expect(page.getByTestId('laser-info')).toContainText('6');
  await expect(page.getByTestId('laser-preview').locator('path')).toHaveCount(6);
  // Slice at 8 mm: the plate (4 mm), the arrow and the cross (7 mm) are below it; nut, capsule and vase are cut.
  await page.getByTestId('laser-source').selectOption('slice');
  await page.getByTestId('laser-height').fill('8');
  await page.getByTestId('laser-height').dispatchEvent('change');
  await expect(page.getByTestId('laser-preview').locator('path')).toHaveCount(3);
  await shot(page, 'p9-06-laser-light');
  const dl = page.waitForEvent('download');
  await page.getByTestId('laser-download').click();
  expect((await dl).suggestedFilename()).toBe('mesa taller-laser.svg');
  const svg = readFileSync((await (await dl).path())!, 'utf8');
  expect(svg).toContain('stroke="#ff0000"');
  expect(svg).toMatch(/width="[\d.]+mm"/);
  expect(await page.evaluate((s) => new DOMParser().parseFromString(s, 'image/svg+xml').getElementsByTagName('parsererror').length, svg)).toBe(0);
  await page.getByTestId('laser-close').click();
  await page.getByTestId('export-menu').locator('summary').click();
  const dl2 = page.waitForEvent('download');
  await page.getByTestId('btn-export-3mf').click();
  const d2 = await dl2;
  expect(d2.suggestedFilename()).toBe('mesa taller.3mf');
  const bytes = readFileSync((await d2.path())!);
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  const text = bytes.toString('latin1');
  expect(text).toContain('3D/3dmodel.model');
  expect((text.match(/<object /g) ?? []).length).toBe(6);
});

test('F1-US-56: block and brick views of the workbench, light and night', async ({ page }) => {
  await page.getByTestId('example3d-workbench').click();
  await expect.poll(async () => (await objects(page)).length).toBe(6);
  await page.getByTestId('view-style-blocks').click();
  await expect(page.getByTestId('voxel-chip')).toBeVisible();
  await expect(page.getByTestId('view-style-blocks')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'p9-07-blocks-light');
  await page.getByTestId('view-style-bricks').click();
  await night(page);
  await shot(page, 'p9-08-bricks-night');
  // Shapes stay selectable and editable while the view is on.
  const ids = (await objects(page)).map((o) => o.id);
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Control+a');
  expect((await selection(page)).sort()).toEqual([...ids].sort());
  await page.getByTestId('view-style-normal').click();
  await expect(page.getByTestId('voxel-chip')).toBeHidden();
});

test('F1-US-58: 3D code blocks: the starter program makes a plate and five cylinders; a second run replaces them; saved with the project', async ({ page }) => {
  await page.getByTestId('btn-blocks3d').click();
  await expect(page.getByTestId('blocks3d-dialog')).toBeVisible();
  await expect(page.locator('[data-testid=blocks3d-host] .blocklyDraggable').first()).toBeVisible({ timeout: 20000 });
  await page.getByTestId('blocks3d-run').click();
  await expect(page.getByTestId('blocks3d-status')).toContainText('6');
  await shot(page, 'p9-09-blocks3d-light');
  await page.getByTestId('blocks3d-run').click();
  await page.getByTestId('blocks3d-close').click();
  const objs = await objects(page);
  expect(objs).toHaveLength(1);
  expect(objs[0].kind).toBe('group');
  expect(objs[0].children!.map((c: any) => c.primitive)).toEqual(['box', 'cylinder', 'cylinder', 'cylinder', 'cylinder', 'cylinder']);
  // The program travels with the project file.
  const file = await page.evaluate(() => (window as any).__elecvocad.serialize() as string);
  expect(JSON.parse(file).blocks3d.workspace.blocks.blocks[0].type).toBe('ev3d_shape');
  expect(JSON.parse(file).blocks3d.groupId).toBe(objs[0].id);
});
