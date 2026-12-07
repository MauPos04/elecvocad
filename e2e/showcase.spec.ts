import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { openApp } from './helpers';

/**
 * Curated 1440×900 screenshots of the integrated app (3D editor + Circuit mode, light and night).
 * Output: SHOWCASE_DIR (default ../screenshots-qa). Each image is checked to be non-trivial (size > 25 kB).
 */
const OUT = process.env.SHOWCASE_DIR ?? resolve(process.cwd(), '../screenshots-qa');
mkdirSync(OUT, { recursive: true });
async function snap(page: Page, name: string) {
  await page.waitForTimeout(400);
  const path = resolve(OUT, `${name}.png`);
  await page.screenshot({ path });
  expect(statSync(path).size, `${name} is not blank`).toBeGreaterThan(25_000);
}
async function demoScene(page: Page) {
  await page.evaluate(() => {
    const app = (window as any).__elecvocad.app;
    // Enclosure for the EV-1: a box with cylinder holes (no loose primitives).
    app.addShape('box', [0, 0, 0]);
    app.addShape('cylinder', [-20, 0, 0], [0, 0, 0], { hole: true }); app.addShape('cylinder', [20, 0, 0], [0, 0, 0], { hole: true });
    app.addShape('text', [0, -40, 0]);
  });
}
async function open(page: Page, s: 'light' | 'dark') {
  await page.addInitScript((v) => { try { localStorage.setItem('elecvocad:scheme', v); localStorage.removeItem('elecvocad:mode'); } catch { /* */ } }, s);
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
}
/** Screenshot taken while the LED is lit (Blink toggles every 1 s): retry until the LED is still on right after the shot. */
async function snapLedOn(page: Page, name: string) {
  const led = page.locator('[data-type=led]').first();
  await page.waitForTimeout(400); // let colour transitions of a scheme switch finish
  for (let i = 0; i < 12; i++) {
    await expect.poll(() => led.getAttribute('data-state'), { timeout: 30_000 }).toBe('on');
    const path = resolve(OUT, `${name}.png`);
    await page.screenshot({ path });
    if ((await led.getAttribute('data-state')) === 'on') { expect(statSync(path).size, `${name} is not blank`).toBeGreaterThan(25_000); return; }
  }
  throw new Error(`could not capture ${name} with the LED on`);
}
async function thumbs(page: Page) { await expect(page.locator('[data-testid=shape-cylinder] img')).toBeVisible({ timeout: 30_000 }); }
async function toCircuits(page: Page) { await page.getByTestId('mode-circuit').click(); await expect(page.getByTestId('circuits')).toBeVisible(); }
async function runBlink(page: Page) {
  await page.getByTestId('example-blink').click();
  await page.getByTestId('cx-start').click();
  await expect.poll(() => page.locator('[data-type=led]').first().getAttribute('data-state'), { timeout: 30_000 }).toBe('on');
}

test('3D editor, light + catalogue drawer + inspector', async ({ page }) => {
  await open(page, 'light');
  await demoScene(page);
  await page.evaluate(() => { const E = (window as any).__elecvocad; E.store.select([E.store.doc.objects[0].id]); });
  await thumbs(page);
  await snap(page, '01-editor-3d-claro');
  await page.getByTestId('viewport-canvas').focus();
  await page.keyboard.press('/');
  await expect(page.getByTestId('catalog-drawer')).toBeVisible();
  await page.getByTestId('drawer-shape-cylinder').first().hover();
  await expect(page.getByTestId('catalog-pop')).toBeVisible();
  await snap(page, '03-catalogo-cajon');
  await page.keyboard.press('Escape');
  await page.getByTestId('tab-circuitos').click();
  await expect(page.getByTestId('circuits-open')).toBeVisible();
  await snap(page, '09-catalogo-pestana-circuitos');
  await page.getByTestId('tab-basicas').click();
  await page.evaluate(() => { const E = (window as any).__elecvocad; E.store.select([E.store.doc.objects[0].id]); });
  await expect(page.getByTestId('insp-sec-transform')).toBeVisible();
  await snap(page, '04-inspector');
});

test('3D editor, night', async ({ page }) => {
  await open(page, 'dark');
  await demoScene(page);
  await page.evaluate(() => { const E = (window as any).__elecvocad; E.store.select([E.store.doc.objects[0].id]); });
  await thumbs(page);
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  await snap(page, '02-editor-3d-noche');
});

test('circuit mode: Blink running (LED on), light and night; blocks; multimeter', async ({ page }) => {
  await open(page, 'light');
  await toCircuits(page);
  await runBlink(page);
  await snapLedOn(page, '05-circuito-blink-claro');
  await page.getByTestId('cx-scheme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  await snapLedOn(page, '06-circuito-noche');
  await page.getByTestId('cx-start').click();
  await page.getByTestId('cx-code-toggle').click();
  page.on('dialog', (d) => void d.accept());
  await page.getByTestId('code-mode-blocksText').click();
  await expect(page.locator('.cx-blocks .blocklyMainBackground')).toBeVisible();
  await expect(page.locator('.cx-editor .cm-content')).toContainText('delay(500);');
  await snap(page, '07-editor-bloques-noche');
  await page.getByTestId('cx-scheme-light').click();
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
  await snap(page, '07b-editor-bloques-claro');
  await page.getByTestId('cx-code-toggle').click();
  await page.getByTestId('example-series').click();
  await page.getByTestId('cx-start').click();
  await expect.poll(async () => Number(await page.locator('[data-type=multimeter]').getAttribute('data-reading')), { timeout: 20_000 }).toBeCloseTo(6, 1);
  await snap(page, '08-multimetro');
  await page.getByTestId('cx-scheme-dark').click();
  await snap(page, '08b-multimetro-noche');
});
