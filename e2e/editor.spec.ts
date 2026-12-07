import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { canvasBox, clickObject, metrics, objects, openApp, placeShape, selection, setField, shot } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('loads with the robust CSG engine and an empty-scene hint', async ({ page }) => {
  await expect(page.getByTestId('empty-hint')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__elecvocad.engine)).toBe('manifold');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain('wasm-unsafe-eval');
  await shot(page, '01-empty-editor');
});

test('F1-US-01.1 drag a box from the panel onto the plane', async ({ page }) => {
  const target = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([40, 40, 0]));
  const canvas = await canvasBox(page);
  await page.getByTestId('shape-box').dragTo(page.getByTestId('viewport-canvas'), {
    targetPosition: { x: target.x - canvas.x, y: target.y - canvas.y },
  });
  const objs = await objects(page);
  expect(objs).toHaveLength(1);
  expect(objs[0].transform.position).toEqual([40, 40, 0]);
  expect(objs[0].transform.scale).toEqual([20, 20, 20]);
  expect(await selection(page)).toEqual([objs[0].id]);
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('20');
  await shot(page, '02-drag-box');
});

test('F1-US-01.2 click a shape, then click the plane to place it (snapped)', async ({ page }) => {
  await placeShape(page, 'cylinder', [-30.4, 20.2, 0]);
  const [o] = await objects(page);
  expect(o.transform.position[0]).toBeCloseTo(-30, 6);
  expect(o.transform.position[1]).toBeCloseTo(20, 6);
});

test('catalogue (circuits focus) offers only box, cylinder and text; no loose primitives; search filters them', async ({ page }) => {
  for (const s of ['box', 'cylinder', 'text']) {
    await expect(page.getByTestId(`shape-${s}`)).toBeVisible();
  }
  for (const s of ['sphere', 'cone', 'pyramid', 'wedge', 'roof', 'halfsphere', 'torus', 'tube', 'paraboloid', 'polygon', 'star', 'heart', 'gear']) {
    await expect(page.getByTestId(`shape-${s}`)).toHaveCount(0);
  }
  await page.getByTestId('shape-search').fill('cil');
  await expect(page.getByTestId('shape-cylinder')).toBeVisible();
  await expect(page.getByTestId('shape-box')).toHaveCount(0);
  await page.getByTestId('shape-search').fill('zzz');
  await expect(page.getByTestId('shape-empty')).toBeVisible();
});

test('move with the gizmo snaps to the grid; arrows and numeric fields move precisely', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  // Drag the red X arrow of the move gizmo.
  const { o, x } = await page.evaluate(() => {
    const v = (window as any).__elecvocad.viewport;
    return { o: v.worldToScreen([0, 0, 0]), x: v.worldToScreen([10, 0, 0]) };
  });
  const len = Math.hypot(x.x - o.x, x.y - o.y);
  const dir = { x: (x.x - o.x) / len, y: (x.y - o.y) / len };
  let moved = false;
  for (const d of [60, 75, 90, 50]) {
    const start = { x: o.x + dir.x * d, y: o.y + dir.y * d };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(start.x + dir.x * 12 * i, start.y + dir.y * 12 * i);
    await page.mouse.up();
    const [b] = await objects(page);
    if (b.transform.position[0] !== 0) { moved = true; break; }
  }
  expect(moved).toBe(true);
  let [b] = await objects(page);
  expect(b.transform.position[0]).toBeGreaterThan(0);
  expect(Number.isInteger(b.transform.position[0])).toBe(true);
  expect(b.transform.position[1]).toBe(0);
  await shot(page, '03-gizmo-move');
  const x0 = b.transform.position[0];
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Control+ArrowUp');
  [b] = await objects(page);
  expect(b.transform.position).toEqual([x0 + 11, 0, 1]);
  await page.keyboard.press('d');
  [b] = await objects(page);
  expect(b.transform.position[2]).toBe(0);
  await setField(page, 'insp-pos-y', '12.5');
  [b] = await objects(page);
  expect(b.transform.position[1]).toBe(12.5);
  await setField(page, 'insp-dim-x', '35,5');
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('35.5');
  await setField(page, 'insp-dim-y', '-5');
  await expect(page.getByTestId('toast')).toContainText('0,01');
  await expect(page.getByTestId('insp-dim-y')).toHaveValue('20');
  await setField(page, 'insp-rot-z', '90');
  [b] = await objects(page);
  expect(b.transform.rotation[2]).toBe(90);
});

test('F1-US-16.1 hole + group cuts a through-hole; export is watertight', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await placeShape(page, 'cylinder', [0, 0, 0]);
  await setField(page, 'insp-dim-x', '6');
  await setField(page, 'insp-dim-y', '6');
  await setField(page, 'insp-dim-z', '30');
  await setField(page, 'insp-pos-z', '-5');
  await setField(page, 'insp-sides', '64');
  await page.getByTestId('insp-hole').click();
  await shot(page, '04-hole-before-group');
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Control+a');
  expect(await selection(page)).toHaveLength(2);
  await page.getByTestId('btn-group').click();
  const objs = await objects(page);
  expect(objs).toHaveLength(1);
  expect(objs[0].kind).toBe('group');
  const m = await metrics(page);
  expect(Math.abs(m.volume - 7434.5) / 7434.5).toBeLessThan(0.005);
  expect(m.closed).toBe(true);
  expect(m.vertices - m.edges + m.faces).toBe(0);
  await shot(page, '05-hole-grouped');
  await page.getByTestId('btn-ungroup').click();
  expect(await objects(page)).toHaveLength(2);
});

test('F1-US-23 undo/redo with buttons and shortcuts; buttons disabled when history is empty', async ({ page }) => {
  await expect(page.getByTestId('btn-undo')).toBeDisabled();
  await placeShape(page, 'box', [0, 0, 0]);
  await placeShape(page, 'sphere', [40, 0, 0]);
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('ArrowRight');
  expect(await objects(page)).toHaveLength(2);
  await page.keyboard.press('Control+z'); // move
  await page.getByTestId('btn-undo').click(); // sphere
  expect(await objects(page)).toHaveLength(1);
  await page.keyboard.press('Control+z'); // box
  expect(await objects(page)).toHaveLength(0);
  await expect(page.getByTestId('btn-undo')).toBeDisabled();
  await page.keyboard.press('Control+y');
  await page.getByTestId('btn-redo').click();
  await page.keyboard.press('Control+Shift+z');
  const objs = await objects(page);
  expect(objs).toHaveLength(2);
  expect(objs[1].transform.position[0]).toBe(41);
  await expect(page.getByTestId('btn-redo')).toBeDisabled();
  await shot(page, '06-undo-redo');
});

test('F1-US-24 autosave survives reload; save to file and reopen it', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await placeShape(page, 'torus', [50, 10, 0]);
  await setField(page, 'insp-color-hex', '#FFAA00');
  await page.getByTestId('project-name').fill('Mi pieza');
  await page.getByTestId('project-name').press('Enter');
  await expect(page.getByTestId('save-indicator')).toContainText('Guardado');
  const before = await objects(page);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  expect(await objects(page)).toEqual(before);
  await expect(page.getByTestId('project-name')).toHaveValue('Mi pieza');

  const dl = page.waitForEvent('download');
  await page.getByTestId('btn-save').click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('Mi pieza.elecvocad.json');
  const path = await file.path();
  const json = JSON.parse(readFileSync(path, 'utf8'));
  expect(json.version).toBe(1);

  await page.getByTestId('btn-new').click();
  expect(await objects(page)).toHaveLength(0);
  await page.getByTestId('open-input').setInputFiles(path);
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  expect(await objects(page)).toEqual(before);
  await page.getByTestId('open-input').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"x"}') });
  await expect(page.getByTestId('toast')).toContainText('No se pudo abrir');
  expect(await objects(page)).toHaveLength(2);
  await shot(page, '07-saved-reopened');
});

test('F1-US-19 export STL (binary) and OBJ; re-import the STL', async ({ page }) => {
  await page.getByTestId('export-menu').locator('summary').click();
  await page.getByTestId('btn-export-stl').click();
  await expect(page.getByTestId('toast')).toContainText('No hay formas sólidas');
  await placeShape(page, 'box', [0, 0, 0]);
  await page.getByTestId('project-name').fill('caja: prueba?');
  await page.getByTestId('project-name').press('Enter');
  await page.getByTestId('export-menu').locator('summary').click();
  const dl = page.waitForEvent('download');
  await page.getByTestId('btn-export-stl').click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('caja prueba.stl');
  const buf = readFileSync(await file.path());
  expect(buf.readUInt32LE(80)).toBe(12);
  expect(buf.length).toBe(84 + 12 * 50);
  let minZ = Infinity, maxX = -Infinity, minX = Infinity;
  for (let i = 0; i < 12; i++) for (let v = 0; v < 3; v++) {
    const off = 84 + i * 50 + 12 + v * 12;
    minX = Math.min(minX, buf.readFloatLE(off)); maxX = Math.max(maxX, buf.readFloatLE(off));
    minZ = Math.min(minZ, buf.readFloatLE(off + 8));
  }
  expect(maxX - minX).toBeCloseTo(20, 2);
  expect(minZ).toBeCloseTo(0, 4);

  await page.getByTestId('export-menu').locator('summary').click();
  const dl2 = page.waitForEvent('download');
  await page.getByTestId('btn-export-obj').click();
  const obj = readFileSync(await (await dl2).path(), 'utf8');
  expect(obj.match(/^f /gm)!.length).toBe(12);

  await page.getByTestId('import-input').setInputFiles({ name: 'CUBO.STL', mimeType: 'model/stl', buffer: buf });
  await page.getByTestId('import-confirm').click();
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  const imported = (await objects(page))[1];
  expect(imported.kind).toBe('mesh');
  await expect(page.getByTestId('insp-dim-z')).toHaveValue('20');
  await page.getByTestId('import-input').setInputFiles({ name: 'vacio.stl', mimeType: 'model/stl', buffer: Buffer.alloc(0) });
  await expect(page.getByTestId('toast')).toContainText('No se pudo importar');
  expect(await objects(page)).toHaveLength(2);
  await shot(page, '08-export-import');
});

test('selection: click, shift+click, box select, Esc; shortcuts ignored while typing', async ({ page }) => {
  await placeShape(page, 'box', [-40, 0, 0]);
  await placeShape(page, 'box', [0, 0, 0]);
  await placeShape(page, 'box', [40, 0, 0]);
  const ids = (await objects(page)).map((o) => o.id);
  await clickObject(page, ids[0]);
  expect(await selection(page)).toEqual([ids[0]]);
  await clickObject(page, ids[2], ['Shift']);
  expect((await selection(page)).sort()).toEqual([ids[0], ids[2]].sort());
  await clickObject(page, ids[2], ['Shift']);
  expect(await selection(page)).toEqual([ids[0]]);
  await page.keyboard.press('Escape');
  expect(await selection(page)).toEqual([]);
  // Box-select the two left boxes.
  const a = await page.evaluate((i) => (window as any).__elecvocad.viewport.projectToScreen(i), ids[0]);
  const b = await page.evaluate((i) => (window as any).__elecvocad.viewport.projectToScreen(i), ids[1]);
  const c = await page.evaluate((i) => (window as any).__elecvocad.viewport.projectToScreen(i), ids[2]);
  const x1 = Math.min(a.x, b.x) - 30, x2 = (b.x + c.x) / 2, y1 = Math.min(a.y, b.y) - 120, y2 = Math.max(a.y, b.y) + 120;
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
  await page.mouse.move(x2, y2, { steps: 4 });
  await shot(page, '09-box-select');
  await page.mouse.up();
  expect((await selection(page)).sort()).toEqual([ids[0], ids[1]].sort());
  // Typing "h" in the name field must not turn the shape into a hole.
  await clickObject(page, ids[1]);
  await page.getByTestId('insp-name').fill('hhh');
  await page.getByTestId('insp-name').press('Enter');
  expect((await objects(page))[1].hole).toBe(false);
  expect((await objects(page))[1].name).toBe('hhh');
});

test('duplicate-and-repeat, align, mirror, hole/solid shortcuts, lock', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Control+d');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Control+d');
  await page.keyboard.press('Control+d');
  const xs = (await objects(page)).map((o) => o.transform.position[0]);
  expect(xs).toEqual([0, 30, 60, 90]);
  await page.keyboard.press('Control+a');
  await page.getByTestId('btn-align').click();
  await page.getByTestId('align-y-max').click();
  await page.keyboard.press('h');
  expect((await objects(page)).every((o) => o.hole)).toBe(true);
  await page.keyboard.press('s');
  expect((await objects(page)).every((o) => !o.hole)).toBe(true);
  await page.keyboard.press('Escape');
  await placeShape(page, 'wedge', [0, 60, 0]);
  await page.getByTestId('mirror-menu').locator('summary').click();
  await page.getByTestId('mirror-x').click();
  const w = (await objects(page)).at(-1)!;
  expect(w.transform.scale[0]).toBeLessThan(0);
  await page.getByTestId('insp-lock').check();
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('toast')).toContainText('bloqueada');
  expect((await objects(page)).at(-1)!.transform.position[0]).toBe(0);
  await page.keyboard.press('Delete');
  expect(await objects(page)).toHaveLength(5);
  await shot(page, '10-pattern-align-mirror');
});

test('language switch, shortcuts dialog and settings persist', async ({ page }) => {
  await page.getByTestId('snap-select').selectOption('0.5');
  await page.getByTestId('units-select').selectOption('in');
  await placeShape(page, 'box', [0, 0, 0]);
  await expect(page.getByTestId('insp-dim-x')).toHaveValue(String(Math.round((20 / 25.4) * 1000) / 1000));
  await page.getByTestId('lang-select').selectOption('en');
  await expect(page.getByTestId('btn-undo')).toHaveAttribute('aria-label', /Undo/);
  await expect(page.getByTestId('export-menu').locator('summary')).toHaveAttribute('aria-label', 'Export');
  await expect(page.getByTestId('modes-toolbar')).toHaveAttribute('aria-label', 'Mode');
  await expect(page.getByTestId('views-toolbar')).toHaveAttribute('aria-label', 'Views');
  await page.getByTestId('btn-help').click();
  await expect(page.getByTestId('help-dialog')).toBeVisible();
  await expect(page.getByTestId('about')).toContainText('Elecvocad');
  expect(await page.title()).toBe('Elecvocad — circuit simulator with the EV-1 board and a 3D view');
  await shot(page, '11-help-en');
  await page.getByTestId('help-close').click();
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('snap-select')).toHaveValue('0.5');
  await expect(page.getByTestId('units-select')).toHaveValue('in');
  await expect(page.getByTestId('btn-undo')).toHaveAttribute('aria-label', /Undo/);
});

test('every shape type (catalogue ones and legacy ones from old projects) can be placed and the scene renders', async ({ page }) => {
  const types = ['box', 'cylinder', 'sphere', 'cone', 'pyramid', 'wedge', 'roof', 'halfsphere', 'torus', 'tube', 'paraboloid', 'polygon', 'star', 'heart', 'gear', 'text'];
  for (let i = 0; i < types.length; i++) {
    await placeShape(page, types[i], [-70 + (i % 5) * 35, -40 + Math.floor(i / 5) * 40, 0]);
  }
  expect(await objects(page)).toHaveLength(16);
  const m = await metrics(page);
  expect(m.triangles).toBeGreaterThan(1000);
  await page.keyboard.press('Escape');
  await page.getByTestId('view-fit').click();
  await shot(page, '12-all-shapes');
});

test('F1-US-10 workplane on the top face of a box; new shapes rest on it; base plane button restores', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await page.keyboard.press('Escape');
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('w');
  const top = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([3, 3, 20]));
  await page.mouse.click(top.x, top.y);
  await expect(page.getByTestId('btn-base-plane')).toBeVisible();
  const cyl = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([0, 0, 20]));
  await page.getByTestId('shape-cylinder').click();
  await page.mouse.click(cyl.x, cyl.y);
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  const c = (await objects(page))[1];
  expect(c.transform.position[2], JSON.stringify(c.transform) + JSON.stringify(await page.evaluate(() => (window as any).__elecvocad.viewport.workplane?.elements))).toBeCloseTo(20, 3);
  expect(c.transform.position[0]).toBeCloseTo(0, 3);
  await shot(page, '13-workplane');
  // D drops onto the (horizontal) active workplane.
  await setField(page, 'insp-pos-z', '35');
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('d');
  expect((await objects(page))[1].transform.position[2]).toBeCloseTo(20, 3);
  await page.getByTestId('btn-base-plane').click();
  await expect(page.getByTestId('btn-base-plane')).toBeHidden();
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('d');
  expect((await objects(page))[1].transform.position[2]).toBeCloseTo(0, 3);
});

test('F1-US-11 ruler shows editable offsets from its origin; R removes it', async ({ page }) => {
  await placeShape(page, 'box', [20, 10, 0]);
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('r');
  const o = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([0, 0, 0]));
  await page.mouse.click(o.x, o.y);
  const [box] = await objects(page);
  await clickObject(page, box.id);
  await expect(page.getByTestId('ruler-section')).toBeVisible();
  await expect(page.getByTestId('ruler-off-x')).toHaveValue('10');
  await expect(page.getByTestId('ruler-off-y')).toHaveValue('0');
  await shot(page, '14-ruler');
  await setField(page, 'ruler-off-x', '5');
  expect((await objects(page))[0].transform.position[0]).toBe(15);
  await page.getByTestId('ruler-symmetric').check();
  await setField(page, 'insp-dim-z', '40');
  const b = (await objects(page))[0];
  expect(b.transform.position[2]).toBeCloseTo(-10, 6);
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('r');
  await expect(page.getByTestId('ruler-section')).toHaveCount(0);
});

test('F1-US-21/22 import in inches, OBJ and SVG (with hole); unsafe SVG rejected; glTF/SVG export', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await page.getByTestId('export-menu').locator('summary').click();
  const dl = page.waitForEvent('download');
  await page.getByTestId('btn-export-stl').click();
  const stl = readFileSync(await (await dl).path());
  await page.getByTestId('btn-new').click();

  await page.getByTestId('import-input').setInputFiles({ name: 'cube.stl', mimeType: 'model/stl', buffer: stl });
  await page.getByTestId('import-units').selectOption('25.4');
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('508');

  const obj = 'o a\nv 0 0 0\nv 10 0 0\nv 0 10 0\nv 0 0 10\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\no b\nv 20 0 0\nv 30 0 0\nv 20 10 0\nv 20 0 10\nf 5 7 6\nf 5 6 8\nf 5 8 7\nf 6 7 8\n';
  await page.getByTestId('import-input').setInputFiles({ name: 'two.obj', mimeType: 'text/plain', buffer: Buffer.from(obj) });
  await page.getByTestId('import-confirm').click();
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  expect((await objects(page))[1].kind).toBe('mesh');
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('30');

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" viewBox="0 0 20 20"><path d="M0 0 H20 V20 H0 Z M5 5 V15 H15 V5 Z" fill="black" fill-rule="evenodd"/></svg>';
  await page.getByTestId('import-input').setInputFiles({ name: 'marco.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
  await expect.poll(async () => (await objects(page)).length).toBe(3);
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('20');
  await expect(page.getByTestId('insp-dim-z')).toHaveValue('10');
  const vol = await page.evaluate(() => {
    const b = (window as any).__elecvocad;
    const objs = b.store.doc.objects;
    b.store.select([objs[2].id]);
    return b.metrics();
  });
  expect(vol.triangles).toBeGreaterThan(0);

  const bad = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>';
  await page.getByTestId('import-input').setInputFiles({ name: 'malo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(bad) });
  await expect(page.getByTestId('toast')).toContainText('no soportado');
  expect(await objects(page)).toHaveLength(3);
  const zero = '<svg xmlns="http://www.w3.org/2000/svg" width="0" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
  await page.getByTestId('import-input').setInputFiles({ name: 'zero.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(zero) });
  await expect(page.getByTestId('toast')).toContainText('tamaño no válido');
  expect(await objects(page)).toHaveLength(3);
  await page.getByTestId('import-input').setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByTestId('toast')).toContainText('Formato no soportado');

  await page.getByTestId('export-menu').locator('summary').click();
  const d2 = page.waitForEvent('download');
  await page.getByTestId('btn-export-svg').click();
  const svgOut = readFileSync(await (await d2).path(), 'utf8');
  expect(svgOut).toContain('<path');
  await page.getByTestId('export-menu').locator('summary').click();
  const d3 = page.waitForEvent('download');
  await page.getByTestId('btn-export-glb').click();
  const glb = readFileSync(await (await d3).path());
  expect(glb.subarray(0, 4).toString()).toBe('glTF');
  await page.getByTestId('view-fit').click();
  await shot(page, '15-imports');
});

test('F1-US-24.3 project list: create, open, rename, duplicate, delete (local only)', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await page.getByTestId('project-name').fill('Llavero');
  await page.getByTestId('project-name').press('Enter');
  await page.getByTestId('btn-new').click();
  await placeShape(page, 'cylinder', [10, 10, 0]);
  await placeShape(page, 'sphere', [-30, 10, 0]);

  await page.getByTestId('btn-projects').click();
  const items = page.getByTestId('project-item');
  await expect(items).toHaveCount(2);
  const llavero = items.filter({ has: page.locator('input[value="Llavero"]') });
  await llavero.getByTestId('project-duplicate').click();
  await expect(items).toHaveCount(3);
  await expect(page.locator('[data-testid=project-rename][value="Llavero (2)"]')).toHaveCount(1);
  // rename the current (untitled) project to an existing name -> suffix
  const current = page.locator('[data-testid=project-item][data-current=true]');
  await current.getByTestId('project-rename').fill('Llavero');
  await current.getByTestId('project-rename').press('Enter');
  await expect(current.getByTestId('project-rename')).toHaveValue('Llavero (3)');
  await expect(page.getByTestId('project-name')).toHaveValue('Llavero (3)');
  // delete the duplicate with confirmation
  page.once('dialog', (dlg) => dlg.accept());
  await page.locator('[data-testid=project-item]', { has: page.locator('input[value="Llavero (2)"]') }).getByTestId('project-delete').click();
  await expect(items).toHaveCount(2);
  await shot(page, '16-projects');
  // open the first project again
  await page.locator('[data-testid=project-item]', { has: page.locator('input[value="Llavero"]') }).getByTestId('project-open').click();
  await expect(page.getByTestId('project-name')).toHaveValue('Llavero');
  await expect.poll(async () => (await objects(page)).map((o: any) => o.primitive)).toEqual(['box']);

  await page.reload();
  await expect(page.getByTestId('project-name')).toHaveValue('Llavero');
  await page.getByTestId('btn-projects').click();
  await expect(items).toHaveCount(2);
  await page.locator('[data-testid=project-item]', { has: page.locator('input[value="Llavero (3)"]') }).getByTestId('project-open').click();
  await expect.poll(async () => (await objects(page)).length).toBe(2);
});

test('F1-US-27 gear generator: 12 teeth, module 2; out-of-range teeth are clamped with a message', async ({ page }) => {
  await placeShape(page, 'gear', [0, 0, 0]);
  await expect(page.getByTestId('insp-teeth')).toHaveValue('12');
  await expect(page.getByTestId('insp-module')).toHaveValue('2');
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('28');
  await expect(page.getByTestId('insp-dim-z')).toHaveValue('5');
  await page.getByTestId('insp-teeth').fill('3');
  await page.getByTestId('insp-teeth').press('Enter');
  await expect(page.getByTestId('toast')).toContainText('6–60');
  await expect(page.getByTestId('insp-teeth')).toHaveValue('6');
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('16');
  await page.getByTestId('insp-teeth').fill('20');
  await page.getByTestId('insp-teeth').press('Enter');
  await expect(page.getByTestId('insp-dim-x')).toHaveValue('44');
  expect((await metrics(page)).closed).toBe(true);
  await page.getByTestId('view-fit').click();
  await shot(page, '17-gear');
});

test('F1-US-17.3–17.5 notes: place on a surface, 5-line limit, one open at a time, hide all, not exported', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  const before = await metrics(page);
  await page.keyboard.press('Escape');
  const top = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([0, 0, 20]));
  await page.keyboard.press('n');
  await page.mouse.click(top.x, top.y);
  const notes = () => page.evaluate(() => (window as any).__elecvocad.store.doc.notes ?? []);
  await expect.poll(async () => (await notes()).length).toBe(1);
  expect((await notes())[0].position[2]).toBeCloseTo(20, 1);
  const ta = page.getByTestId('note-text');
  await expect(ta).toBeFocused();
  await ta.pressSequentially('1\n2\n3\n4\n5');
  await ta.press('Enter'); // 6th line rejected
  await expect(page.getByTestId('toast')).toContainText('5 líneas');
  await expect(ta).toHaveValue('1\n2\n3\n4\n5');
  await ta.blur();
  await expect.poll(async () => (await notes())[0].text).toBe('1\n2\n3\n4\n5');

  const plane = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([50, -40, 0]));
  await page.keyboard.press('n');
  await page.mouse.click(plane.x, plane.y);
  await expect.poll(async () => (await notes()).length).toBe(2);
  await expect(page.getByTestId('note-text')).toHaveCount(1); // only the new one is open
  await expect(page.locator('[data-testid=note][data-open=true] .note-pin')).toHaveText('2');
  await shot(page, '18-notes');

  // notes are not part of the exported geometry
  const after = await metrics(page);
  expect(after.triangles).toBe(before.triangles);
  await page.getByTestId('view-notes').click();
  await expect(page.getByTestId('notes-layer')).toBeHidden();
  await page.getByTestId('view-notes').click();
  await expect(page.getByTestId('notes-layer')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await notes()).length).toBe(1);
});

test('F1-US-14.3 align with a reference (pin) shape: only the others move', async ({ page }) => {
  await placeShape(page, 'box', [-40, 0, 0]);
  await placeShape(page, 'cylinder', [40, 20, 0]);
  await page.keyboard.press('Control+a');
  const [a, b] = await objects(page);
  await page.keyboard.press('l');
  await page.getByTestId('align-pin').selectOption(b.id);
  await page.getByTestId('align-x-min').click();
  const after = await objects(page);
  expect(after[1].transform.position).toEqual(b.transform.position);
  expect(after[0].transform.position[0]).toBeCloseTo(40, 3);
  expect(after[0].transform.position[1]).toBe(a.transform.position[1]);
});

test('F1-US-13.4 Alt+drag on the move handle copies; a later plain drag does not', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await page.getByTestId('view-home').click();
  const { o, x } = await page.evaluate(() => {
    const v = (window as any).__elecvocad.viewport;
    return { o: v.worldToScreen([0, 0, 0]), x: v.worldToScreen([10, 0, 0]) };
  });
  const len = Math.hypot(x.x - o.x, x.y - o.y);
  const dir = { x: (x.x - o.x) / len, y: (x.y - o.y) / len };
  const dragArrow = async (alt: boolean) => {
    for (const k of [60, 75, 90, 50]) {
      const before = JSON.stringify(await objects(page));
      const cur = (await objects(page))[0].transform.position;
      const oc = await page.evaluate((w) => (window as any).__elecvocad.viewport.worldToScreen(w), cur);
      if (alt) await page.keyboard.down('Alt');
      await page.mouse.move(oc.x + dir.x * k, oc.y + dir.y * k);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(oc.x + dir.x * (k + 12 * i), oc.y + dir.y * (k + 12 * i));
      await page.mouse.up();
      if (alt) await page.keyboard.up('Alt');
      if (JSON.stringify(await objects(page)) !== before) return true;
    }
    return false;
  };
  expect(await dragArrow(true), 'Alt+drag should copy').toBe(true);
  expect((await objects(page)).length).toBe(2);
  const n = (await objects(page)).length;
  expect(await dragArrow(false), 'plain drag after Alt+drag should still move').toBe(true);
  expect((await objects(page)).length).toBe(n);
});

test('dragging a shape body moves it on the plane with snap; multi-select and Alt+copy; one undo', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await page.getByTestId('view-home').click();
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Escape'); // detach gizmo so the drag hits the body
  const start = (await objects(page))[0].transform.position.slice();
  const body = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([8, -8, 16]));
  await page.mouse.move(body.x, body.y);
  await page.mouse.down();
  await page.mouse.move(body.x + 160, body.y + 30, { steps: 12 });
  await page.mouse.up();
  let [b] = await objects(page);
  expect(b.transform.position[0]).not.toBe(start[0]);
  expect(Number.isInteger(b.transform.position[0])).toBe(true);
  expect(Number.isInteger(b.transform.position[1])).toBe(true);
  expect(b.transform.position[2]).toBe(0);
  await page.getByTestId('btn-undo').click();
  [b] = await objects(page);
  expect(b.transform.position).toEqual(start);
  expect((await objects(page)).length).toBe(1);

  await placeShape(page, 'box', [40, 0, 0]);
  await expect.poll(async () => (await objects(page)).length).toBe(2);
  const ids = (await objects(page)).map((o) => o.id);
  await clickObject(page, ids[0]);
  await clickObject(page, ids[1], ['Shift']);
  expect((await selection(page)).length).toBe(2);
  const before = (await objects(page)).map((o) => o.transform.position.slice());
  const mid = await page.evaluate((id) => {
    const v = (window as any).__elecvocad.viewport;
    const o = (window as any).__elecvocad.store.doc.objects.find((x: { id: string }) => x.id === id);
    const p = o.transform.position;
    return v.worldToScreen([p[0] + 9, p[1] + 9, p[2] + 5]);
  }, ids[1]);
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x + 120, mid.y, { steps: 10 });
  await page.mouse.up();
  const after = (await objects(page)).map((o) => o.transform.position);
  const dx0 = after[0][0] - before[0][0];
  const dx1 = after[1][0] - before[1][0];
  expect(dx0).not.toBe(0);
  expect(dx0).toBeCloseTo(dx1, 5);
  expect(after[0][2]).toBe(0);
  expect(after[1][2]).toBe(0);

  await page.getByTestId('btn-new').click();
  await placeShape(page, 'box', [0, 0, 0]);
  await page.getByTestId('view-home').click();
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Escape');
  const origin = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([8, -8, 16]));
  await page.keyboard.down('Alt');
  await page.mouse.move(origin.x, origin.y);
  await page.mouse.down();
  await page.mouse.move(origin.x + 160, origin.y + 20, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  expect((await objects(page)).length).toBe(2);
});

test('F1-US-16.4 changing a group to Intersection warns when the result is empty', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  await placeShape(page, 'sphere', [80, 0, 0]);
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('Control+a');
  await page.getByTestId('btn-group').click();
  await expect.poll(async () => (await objects(page))[0]?.kind).toBe('group');
  await page.getByTestId('insp-group-mode').selectOption('intersect');
  await expect(page.getByTestId('toast')).toContainText(/vacío|empty/i);
});
