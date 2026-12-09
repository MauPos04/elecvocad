import { mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.2.0 integrated circuits, seven-segment display, relay and the schematic view. Shots go to screenshots-qa-circuits/. */
const OUT = process.env.SCREENSHOT_DIR_CIRCUITS ?? resolve(process.cwd(), '../screenshots-qa-circuits');
mkdirSync(OUT, { recursive: true });
async function shot(page: Page, name: string) {
  await page.waitForTimeout(300);
  const path = resolve(OUT, `${name}.png`);
  await page.screenshot({ path });
  expect(statSync(path).size, `${name} is not blank`).toBeGreaterThan(20_000);
}
async function openCircuits(page: Page, scheme: 'light' | 'dark' = 'light') {
  await page.addInitScript((s) => { try { localStorage.setItem('elecvocad:scheme', s); } catch { /* */ } }, scheme);
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect(page.getByTestId('circuits')).toBeVisible();
}
const doc = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc);
async function example(page: Page, id: string) {
  await page.getByTestId(`example-${id}`).click();
  await page.getByTestId('cx-fit').click();
}

test('F2-US-28.2 + F2-US-20.3: 555 blinker runs; the schematic view draws it and exports SVG', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'timer555');
  await page.getByTestId('cx-start').click();
  const led = page.locator('[data-type=led]').first();
  await expect.poll(() => led.getAttribute('data-state'), { timeout: 20_000 }).toBe('on');
  await shot(page, 'b01-555-claro');
  await expect.poll(() => led.getAttribute('data-state'), { timeout: 20_000 }).toBe('off');
  await page.getByTestId('cx-scheme-dark').click();
  await expect.poll(() => led.getAttribute('data-state'), { timeout: 20_000 }).toBe('on');
  await shot(page, 'b02-555-noche');
  await page.getByTestId('cx-start').click();
  // Schematic: one symbol per part (no breadboard here), nets joined, read-only note.
  await page.getByTestId('circuit-view-sch').click();
  await expect(page.getByTestId('circuit-view-sch')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('cx-sch')).toBeVisible();
  const n = (await doc(page)).parts.length;
  await expect(page.getByTestId('cx-sch-svg')).toHaveAttribute('data-symbols', String(n));
  expect(Number(await page.getByTestId('cx-sch-svg').getAttribute('data-nets'))).toBeGreaterThanOrEqual(5);
  await expect(page.locator('.cx-sym')).toHaveCount(n);
  await shot(page, 'b03-555-esquema-noche');
  await page.getByTestId('cx-scheme-light').click();
  await shot(page, 'b04-555-esquema-claro');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('sch-export').click()]);
  expect(dl.suggestedFilename()).toBe('Sin titulo-schematic.svg');
  // The schematic follows the document: deleting a part removes its symbol.
  await page.getByTestId('circuit-view-2d').click();
  await page.locator('[data-type=led] .cx-body').first().click({ force: true });
  await page.keyboard.press('Delete');
  await page.getByTestId('circuit-view-sch').click();
  await expect(page.locator('.cx-sym')).toHaveCount(n - 1);
  await page.getByTestId('circuit-view-2d').click();
});

test('F2-US-28.4: shift register example counts on eight LEDs; 3D view of the chips', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'shift595');
  await page.getByTestId('cx-start').click();
  const sr = page.locator('[data-type=shift595]').first();
  await expect.poll(async () => Number(await sr.getAttribute('data-bits')), { timeout: 20_000 }).toBeGreaterThan(2);
  await shot(page, 'b05-595-claro');
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.waitForTimeout(600);
  await shot(page, 'b06-595-3d');
  await page.getByTestId('circuit-view-2d').click();
  await page.getByTestId('cx-start').click();
});

test('F2-US-28.5: seven-segment counter shows 0 then 1, in 2D and 3D, light and night', async ({ page }) => {
  await openCircuits(page, 'dark');
  await example(page, 'seg7');
  await page.getByTestId('cx-start').click();
  const d7 = page.locator('[data-type=seg7]').first();
  await expect.poll(() => d7.getAttribute('data-segs'), { timeout: 20_000 }).toBe('11111100');
  await shot(page, 'b07-7seg-noche');
  await expect.poll(() => d7.getAttribute('data-segs'), { timeout: 20_000 }).toBe('01100000');
  await page.getByTestId('cx-scheme-light').click();
  await shot(page, 'b08-7seg-claro');
  await page.getByTestId('circuit-view-3d').click();
  await page.waitForTimeout(800);
  await shot(page, 'b09-7seg-3d');
  await page.getByTestId('circuit-view-2d').click();
  await page.getByTestId('cx-start').click();
});

test('F2-US-28.6 + F2-US-28.3: relay switched by a transistor; op-amp amplifier on the oscilloscope', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'relay');
  await page.getByTestId('cx-start').click();
  await expect.poll(() => page.locator('[data-type=relay]').first().getAttribute('data-on'), { timeout: 20_000 }).toBe('1');
  await expect(page.locator('[data-type=led]').first()).toHaveAttribute('data-state', 'on');
  await shot(page, 'b10-rele-claro');
  await page.getByTestId('cx-start').click();
  await example(page, 'opamp');
  await page.getByTestId('cx-start').click();
  const scope = page.locator('[data-type=scope]').first();
  await expect.poll(() => scope.getAttribute('data-triggered'), { timeout: 20_000 }).toBe('true');
  // Output (CH2) twice the input amplitude: its scale is at least the input's.
  expect(Number(await scope.getAttribute('data-vdiv2'))).toBeGreaterThanOrEqual(Number(await scope.getAttribute('data-vdiv1')));
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'b11-opamp-noche');
  await page.getByTestId('cx-start').click();
});

test('F2-US-28.1: chips in the palette with generic names, reference in the inspector, save and reopen, English', async ({ page }) => {
  await openCircuits(page);
  await expect(page.getByTestId('grp-ics')).toHaveText('Circuitos integrados');
  for (const t of ['gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not', 'timer555', 'opamp', 'shift595', 'seg7', 'relay']) await expect(page.getByTestId(`part-${t}`)).toBeVisible();
  await expect(page.getByTestId('part-gate_and')).toHaveText('Puertas AND ×4 (DIP-14)');
  await page.getByTestId('part-gate_and').click();
  const p = await page.evaluate(() => (window as any).__elecvocadCircuits.toScreen(10, 10));
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId('ic-ref')).toContainText('74HC08');
  await example(page, 'gates');
  await page.getByTestId('cx-start').click();
  const led = page.locator('[data-type=led]').first();
  await expect.poll(() => led.getAttribute('data-state'), { timeout: 20_000 }).toBe('off');
  await page.getByTestId('cx-start').click();
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await expect.poll(async () => (await doc(page)).parts.filter((x: { type: string }) => x.type === 'gate_and').length).toBe(2); // the placed chip + the example's
  await page.getByTestId('cx-lang').selectOption('en');
  await expect(page.getByTestId('part-timer555')).toHaveText('555 timer (DIP-8)');
  await expect(page.getByTestId('example-gates')).toHaveText('Logic gate truth table');
  await page.getByTestId('circuit-view-sch').click();
  await expect(page.getByTestId('circuit-view-sch')).toHaveText('Schematic');
  await shot(page, 'b12-gates-schematic-english');
  await page.getByTestId('circuit-view-2d').click();
});
