import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { SHOTS, objects, openApp, placeShape } from './helpers';

/** v1.4.0: every 3D shape is back in the catalogue (ADR 0014) and five 3D examples insert editable scenes. */
const ALL = ['box', 'cylinder', 'sphere', 'cone', 'pyramid', 'wedge', 'roof', 'halfsphere', 'torus', 'tube', 'paraboloid', 'polygon', 'star', 'heart', 'gear', 'text'];
async function shot(page: Page, name: string) {
  await page.waitForTimeout(400);
  const path = resolve(SHOTS, `${name}.png`);
  await page.screenshot({ path });
  expect(statSync(path).size, `${name} is not blank`).toBeGreaterThan(20_000);
}
const count = async (page: Page) => (await objects(page)).length;

test.beforeEach(async ({ page }) => { await openApp(page); });

test('F1-US-01.3 (1.4.0): sixteen shapes with real thumbnails; sphere, torus and gear placed from the catalogue; the app still opens in Circuit mode', async ({ page, browser }) => {
  for (const s of ALL) await expect(page.getByTestId(`shape-${s}`)).toBeVisible();
  await expect(page.locator('[data-testid=shape-gear] img')).toHaveAttribute('src', /^data:image\/png;base64,/, { timeout: 30_000 });
  await placeShape(page, 'sphere', [-30, 0, 0]);
  await placeShape(page, 'torus', [0, 0, 0]);
  await placeShape(page, 'gear', [30, 0, 0]);
  expect((await objects(page)).map((o: any) => o.primitive)).toEqual(['sphere', 'torus', 'gear']);
  await shot(page, 'p4-01-formas-claro');
  // F1-US-29.3: a first visit (new browser context, nothing stored) still opens in Circuit mode.
  const fresh = await browser.newPage();
  await openApp(fresh, { fresh: true });
  await fresh.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await expect(fresh.getByTestId('mode-circuit')).toHaveAttribute('aria-selected', 'true');
  await fresh.close();
});

test('1.4.0 3D examples: each inserts an editable scene beside the others, one undo removes it; night, English, saved and exported', async ({ page }) => {
  await expect(page.getByTestId('examples-3d')).toContainText('Ejemplos 3D');
  const ids = ['house', 'rocket', 'keychain', 'gears', 'snowman'];
  let before = 0;
  for (const id of ids) {
    await page.getByTestId(`example3d-${id}`).click();
    await expect.poll(() => count(page)).toBeGreaterThan(before);
    const now = await count(page);
    expect((await page.evaluate(() => (window as any).__elecvocad.store.selection)).length).toBe(now - before);
    before = now;
  }
  await expect(page.getByTestId('toast')).toContainText('Muñeco de nieve');
  // Scenes do not overlap: each starts to the right of the previous one.
  const xs = await page.evaluate(() => (window as any).__elecvocad.store.doc.objects.map((o: any) => o.transform.position[0]));
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(150);
  await shot(page, 'p4-02-ejemplos-claro');
  await page.getByTestId('scheme-dark').click();
  await shot(page, 'p4-03-ejemplos-noche');
  // Undo removes the last example in one step.
  const snow = await count(page);
  await page.getByTestId('btn-undo').click();
  await expect.poll(() => count(page)).toBeLessThan(snow);
  await page.getByTestId('btn-redo').click();
  await expect.poll(() => count(page)).toBe(snow);
  // Saved: the autosave brings the shapes back after a reload.
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect.poll(() => count(page)).toBe(snow);
  // STL export of all of it is a closed mesh file with triangles.
  await page.getByTestId('export-menu').locator('summary').click();
  const dl = page.waitForEvent('download');
  await page.getByTestId('btn-export-stl').click();
  const buf = readFileSync(await (await dl).path());
  const tris = buf.readUInt32LE(80);
  expect(tris).toBeGreaterThan(1000);
  expect(buf.length).toBe(84 + tris * 50);
  // English names.
  await page.getByTestId('lang-select').selectOption('en');
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('examples-3d')).toContainText('3D examples');
  await expect(page.getByTestId('example3d-gears')).toHaveText('Pair of gears');
  await shot(page, 'p4-04-ejemplos-english-noche');
});
