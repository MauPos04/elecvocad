import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { objects, openApp } from './helpers';

/** Design v2 flows. Screenshots go to ../screenshots-qa-v2 unless V2_SCREENSHOT_DIR is set. */
const V2 = process.env.V2_SCREENSHOT_DIR ?? resolve(process.cwd(), '../screenshots-qa-v2');
mkdirSync(V2, { recursive: true });
const snap = async (page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }) => {
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(V2, `${name}.png`), clip });
};
const E = (page: Page) => page.evaluateHandle(() => (window as any).__elecvocad);
const viewDir = (page: Page) => page.evaluate(() => (window as any).__elecvocad.viewport.getViewDirection() as number[]);

async function demoScene(page: Page) {
  await page.evaluate(() => {
    const app = (window as any).__elecvocad.app;
    app.addShape('box', [-40, -10, 0]);
    app.addShape('cylinder', [-5, 25, 0]);
    app.addShape('torus', [-30, 35, 0]);
    app.addShape('cone', [-25, -45, 0]);
    app.addShape('sphere', [25, -15, 0]);
    app.addShape('star', [50, 20, 0]);
    app.addShape('gear', [5, -5, 0]);
  });
}

test.beforeEach(async ({ page }) => { await openApp(page); });

test('v2 P0 tooltips: shortcut keys on hover after a delay, on keyboard focus, Esc closes', async ({ page }) => {
  const tip = page.getByTestId('tooltip');
  await page.getByTestId('mode-rotate').hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('Rotar');
  await expect(tip.locator('kbd')).toHaveText(['2']);
  await expect(page.getByTestId('mode-rotate')).toHaveAttribute('aria-describedby', 'ev-tooltip');
  expect(await page.getByTestId('mode-rotate').getAttribute('title')).toBeNull();
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  await page.mouse.move(700, 500);
  await page.getByTestId('view-home').focus();
  await page.keyboard.press('Tab');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('Vista superior');
});

test('v2 P0 rich status bar: selection chip, counts, Claro/Noche/Sistema; dev-only theme picker', async ({ page }) => {
  await expect(page.getByTestId('status-selection')).toHaveText('Sin selección');
  await expect(page.getByTestId('theme-label')).toBeHidden();
  await demoScene(page);
  await page.evaluate(() => { const E = (window as any).__elecvocad; E.store.select([E.store.doc.objects[6].id]); });
  await expect(page.getByTestId('status-selection')).toContainText('Engranaje');
  await expect(page.getByTestId('status-selection')).toContainText('mm');
  await expect(page.getByTestId('counts')).toContainText('7 formas');
  await page.getByTestId('scheme-light').click();
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
  await expect(page.locator('[data-testid=shape-gear] img')).toBeVisible({ timeout: 20_000 });
  await snap(page, 'v2-01-editor-claro');
  await page.getByTestId('scheme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())).toBe('#17130f');
  await expect(page.getByTestId('scheme-dark')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-testid=shape-gear] img')).toBeVisible({ timeout: 20_000 }); // thumbnails re-render in the night palette
  await snap(page, 'v2-02-editor-noche');
  await page.getByTestId('scheme-system').click();
  await page.goto('/?dev=1');
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('theme-label')).toBeVisible();
});

test('v2 P0 catalogue thumbnails are real 3D renders; skeleton only with motion allowed', async ({ page }) => {
  await expect(page.locator('[data-testid=shape-box] img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect(page.locator('[data-testid=shape-gear] img')).toHaveAttribute('src', /^data:image\/png;base64,/, { timeout: 20_000 });
  await snap(page, 'v2-03-catalogo-panel', { x: 0, y: 40, width: 260, height: 820 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.locator('[data-testid=shape-box]').evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await page.locator('[data-testid=shape-box]').evaluate((el) => getComputedStyle(el).transitionDuration)).not.toBe('0s');
});

test('v2 P0 contact shadows: on for a normal scene, auto-off above the measured threshold (200 shapes)', async ({ page }) => {
  await demoScene(page);
  expect(await page.evaluate(() => (window as any).__elecvocad.viewport.shadowsActive)).toBe(true);
  await expect(page.getByTestId('status-shadows')).toBeHidden();
  const max = await page.evaluate(() => (window as any).__elecvocad.shadowMax as number);
  await page.evaluate(() => {
    const E = (window as any).__elecvocad;
    const types = ['box', 'cylinder', 'sphere', 'cone', 'torus', 'pyramid', 'tube', 'star'];
    E.store.run('200', (d: any) => {
      let doc = { ...d, objects: [], settings: { ...d.settings, planeSize: 300 } };
      for (let i = 0; i < 200; i++) {
        doc = E.ops.addPrimitive(doc, types[i % types.length], { position: [(i % 15) * 18 - 126, Math.floor(i / 15) * 18 - 126, 0] }).doc;
        doc = E.ops.setTransform(doc, doc.objects[doc.objects.length - 1].id, { scale: [12, 12, 12] });
      }
      return doc;
    });
    E.store.select([]);
    E.viewport.fit();
  });
  expect(await page.evaluate(() => (window as any).__elecvocad.viewport.shadowCasterCount())).toBe(200);
  expect(200).toBeGreaterThan(max);
  expect(await page.evaluate(() => (window as any).__elecvocad.viewport.shadowsActive)).toBe(false);
  await expect(page.getByTestId('status-shadows')).toBeVisible();
  await expect(page.getByTestId('counts')).toContainText('200 formas');
  await expect(page.locator('[data-testid=shape-gear] img')).toBeVisible({ timeout: 20_000 });
  await snap(page, 'v2-09-200-formas');
  await page.evaluate(() => { const E = (window as any).__elecvocad; E.store.run('menos', (d: any) => ({ ...d, objects: d.objects.slice(0, 20) })); });
  expect(await page.evaluate(() => (window as any).__elecvocad.viewport.shadowsActive)).toBe(true);
});

test('v2 P1 catalogue tabs: search inside the tab, empty state with clear, keyboard, persisted', async ({ page }) => {
  await page.getByTestId('tab-texto').click();
  await expect(page.getByTestId('shape-text-abc')).toBeVisible();
  await expect(page.getByTestId('shape-box')).toHaveCount(0);
  await page.getByTestId('shape-search').fill('zzz');
  await expect(page.getByTestId('shape-empty')).toContainText('Sin resultados para «zzz»');
  await page.getByTestId('shape-clear').click();
  await expect(page.getByTestId('shape-text-123')).toBeVisible();
  await page.getByTestId('tab-texto').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('tab-conectores')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('tab-circuitos-entry')).toContainText('EV-1');
  await expect(page.getByTestId('circuits-open')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/arduino/i);
  await page.getByTestId('tab-texto').click();
  await page.getByTestId('shape-text-abc').focus();
  await page.keyboard.press('Enter');
  const [o] = await objects(page);
  expect((o as any).params.text).toBe('ABC');
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('tab-texto')).toHaveAttribute('aria-selected', 'true');
});

test('v2 P1 catalogue drawer: «/», 6 columns, favourites, most used, pop-over, ⇧+clic hole, Esc', async ({ page }) => {
  await page.evaluate(() => { const app = (window as any).__elecvocad.app; app.addShape('torus', [60, 60, 0]); app.addShape('torus', [-60, 60, 0]); });
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('/');
  const drawer = page.getByTestId('catalog-drawer');
  await expect(drawer).toBeVisible();
  await expect(page.getByTestId('drawer-search')).toBeFocused();
  const cols = await drawer.locator('.v2-grid').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(6);
  await drawer.locator('[data-testid=drawer-sect-basicas] + .v2-grid').getByTestId('fav-star').click();
  await expect(page.getByTestId('drawer-sect-fav')).toBeVisible();
  await expect(drawer.locator('.v2-sect + .v2-grid').first().getByTestId('drawer-shape-star')).toBeVisible();
  await page.getByTestId('drawer-sort').selectOption('used');
  const basics = drawer.locator('[data-testid=drawer-sect-basicas] + .v2-grid > *');
  await expect(basics.first()).toHaveAttribute('data-testid', 'drawer-shape-torus');
  await drawer.locator('[data-testid=drawer-sect-basicas] + .v2-grid').getByTestId('drawer-shape-cone').hover();
  const pop = page.getByTestId('catalog-pop');
  await expect(pop).toBeVisible();
  await expect(pop).toContainText('Tamaño inicial');
  await expect(pop).toContainText('hueco');
  await snap(page, 'v2-04-catalogo-cajon');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await page.getByTestId('catalog-open').click();
  await expect(drawer).toBeVisible();
  await drawer.locator('[data-testid=drawer-sect-basicas] + .v2-grid').getByTestId('drawer-shape-cylinder').click({ modifiers: ['Shift'] });
  await expect(drawer).toBeHidden();
  const p = await page.evaluate(() => (window as any).__elecvocad.viewport.worldToScreen([0, -40, 0]));
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await objects(page)).length).toBe(3);
  const last = (await objects(page)).at(-1)!;
  expect(last.hole).toBe(true);
  // favourites and usage persist
  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('elecvocad:catalog') ?? '{}'));
  expect(prefs.fav).toContain('star');
  expect(prefs.used.torus).toBe(2);
});

test('v2 P1 Mis piezas: save the selection as a piece (IndexedDB), reinsert it, survives reload, delete', async ({ page }) => {
  await page.evaluate(() => { const app = (window as any).__elecvocad.app; app.addShape('box', [40, 40, 0]); app.addShape('cylinder', [60, 40, 0]); app.selectAll(); });
  await page.getByTestId('tab-piezas').click();
  await page.getByTestId('piece-save').click();
  await page.getByTestId('piece-name').fill('Torre');
  await page.getByTestId('piece-save-confirm').click();
  const item = page.getByTestId('piece-item');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Torre');
  await expect(item.locator('img')).toHaveAttribute('src', /^data:image\/png/);
  await page.getByTestId('insp-save-piece').click();
  await expect(page.getByTestId('piece-item')).toHaveCount(2);
  await snap(page, 'v2-05-mis-piezas');
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('tab-piezas')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('piece-item')).toHaveCount(2);
  const before = await objects(page);
  await page.getByTestId('piece-item').filter({ hasText: 'Torre' }).first().click();
  await expect.poll(async () => (await objects(page)).length).toBe(before.length + 2);
  const after = await objects(page);
  const newIds = after.slice(before.length).map((o) => o.id);
  expect(newIds.some((id) => before.some((b) => b.id === id))).toBe(false);
  // the piece is centred on the origin, base on z = 0
  const xs = after.slice(before.length).map((o) => o.transform.position[0]);
  expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0, 6);
  page.once('dialog', (d) => d.accept());
  await page.getByTestId('piece-item').filter({ hasText: 'Torre' }).first().getByTestId('piece-delete').click();
  await expect(page.getByTestId('piece-item')).toHaveCount(1);
});

test('v2 P1 inspector in sections: persisted open state, header actions, coloured axis scrub', async ({ page }) => {
  await page.evaluate(() => { const app = (window as any).__elecvocad.app; app.addShape('gear', [0, 0, 0]); });
  for (const s of ['object', 'transform', 'params', 'align', 'notes']) await expect(page.getByTestId(`insp-sec-${s}`)).toBeVisible();
  await expect(page.getByTestId('insp-header')).toContainText('Engranaje');
  await snap(page, 'v2-06-inspector');
  // scrub X position: 30 px → +10 mm, with Shift ×10
  const b = (await page.getByTestId('insp-pos-x-scrub').boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 15, b.y + b.height / 2);
  await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2);
  await page.mouse.up();
  await expect.poll(async () => (await objects(page))[0].transform.position[0]).toBe(10);
  // header lock
  await page.getByTestId('insp-hdr-lock').click();
  expect((await objects(page))[0]).toMatchObject({ locked: true });
  await expect(page.getByTestId('insp-lock')).toBeChecked();
  await page.getByTestId('insp-hdr-lock').click();
  // collapse «Transformación», reload, still collapsed
  await page.getByTestId('insp-sec-transform').locator('summary').click();
  await expect(page.getByTestId('insp-dim-x')).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await page.evaluate(() => { const E = (window as any).__elecvocad; E.store.select([E.store.doc.objects[0].id]); });
  await expect(page.getByTestId('insp-sec-transform')).not.toHaveAttribute('open', '');
  await page.getByTestId('insp-sec-transform').locator('summary').click();
  await expect(page.getByTestId('insp-dim-x')).toBeVisible();
});

test('v2 P1 view cube: faces, edges and corners orient the camera; drag orbits; keyboard', async ({ page }) => {
  await demoScene(page);
  await page.evaluate(() => (window as any).__elecvocad.store.select([]));
  const cube = page.getByTestId('viewcube');
  await expect(cube).toBeVisible();
  const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-3);
  const r3 = 1 / Math.sqrt(3);
  const r2 = Math.SQRT1_2;
  await cube.locator('[data-region="1,-1,1"]').first().click();
  await expect.poll(async () => near(await viewDir(page), [r3, -r3, r3])).toBe(true);
  await cube.locator('[data-region="0,-1,0"]').first().click();
  await expect.poll(async () => near(await viewDir(page), [0, -1, 0])).toBe(true);
  await expect(cube).toHaveAttribute('data-view', '0,-1,0');
  await cube.locator('[data-region="1,-1,0"]').first().click();
  await expect.poll(async () => near(await viewDir(page), [r2, -r2, 0])).toBe(true);
  await cube.locator('[data-region="0,-1,1"]').first().click();
  await expect.poll(async () => near(await viewDir(page), [0, -r2, r2])).toBe(true);
  await cube.locator('[data-region="0,0,1"]').first().click();
  await expect.poll(async () => (await viewDir(page))[2]).toBeGreaterThan(0.9999);
  await snap(page, 'v2-07-cubo-arriba');
  // drag orbits
  await cube.locator('[data-region="1,-1,1"]').count();
  await page.evaluate(() => (window as any).__elecvocad.viewport.viewHome());
  const before = await viewDir(page);
  const bb = (await cube.boundingBox())!;
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.mouse.down();
  await page.mouse.move(bb.x + bb.width / 2 + 20, bb.y + bb.height / 2 + 4, { steps: 4 });
  await page.mouse.up();
  const after = await viewDir(page);
  expect(near(before, after)).toBe(false);
  // keyboard: arrows orbit, Home returns home
  await cube.focus();
  const k0 = await viewDir(page);
  await page.keyboard.press('ArrowLeft');
  expect(near(k0, await viewDir(page))).toBe(false);
  await page.keyboard.press('Home');
  const home = await viewDir(page);
  const l = Math.hypot(0.55, 1, 0.85);
  expect(near(home, [0.55 / l, -1 / l, 0.85 / l])).toBe(true);
  await snap(page, 'v2-08-cubo-de-vista');
  const box = (await page.getByTestId('viewport').boundingBox())!;
  await snap(page, 'v2-08b-cubo-detalle', { x: box.x + box.width - 200, y: box.y + box.height - 190, width: 200, height: 190 });
  void E;
});
