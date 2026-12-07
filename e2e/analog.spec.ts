import { mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.1.0 time-domain simulation: new parts, oscilloscope, generator and examples. Shots go to screenshots-qa-circuits/. */
const OUT = process.env.SCREENSHOT_DIR_CIRCUITS ?? resolve(process.cwd(), '../screenshots-qa-circuits');
mkdirSync(OUT, { recursive: true });
async function shot(page: Page, name: string) {
  await page.waitForTimeout(300);
  const path = resolve(OUT, `${name}.png`);
  await page.screenshot({ path });
  expect(statSync(path).size, `${name} is not blank`).toBeGreaterThan(20_000);
}
async function openCircuits(page: Page, scheme: 'light' | 'dark' = 'light', lang?: 'en') {
  await page.addInitScript(([s, l]) => { try { localStorage.setItem('elecvocad:scheme', s as string); if (l) localStorage.setItem('elecvocad:lang', l as string); } catch { /* */ } }, [scheme, lang ?? ''] as const);
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect(page.getByTestId('circuits')).toBeVisible();
}
const doc = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc);
const scope = (page: Page) => page.locator('[data-type=scope]').first();
async function example(page: Page, id: string) {
  await page.getByTestId(`example-${id}`).click();
  await page.getByTestId('cx-fit').click();
}

test('F2-US-13.1/13.2: RC filter example — two traces, triggered, auto scale; time base changes live', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'filter');
  const types = (await doc(page)).parts.map((p: { type: string }) => p.type).sort();
  expect(types).toEqual(['capacitor', 'funcgen', 'resistor', 'scope']);
  await page.getByTestId('cx-start').click();
  await expect.poll(() => scope(page).getAttribute('data-triggered'), { timeout: 20_000 }).toBe('true');
  await expect(scope(page)).toHaveAttribute('data-n', '500');
  await expect(scope(page)).toHaveAttribute('data-vdiv1', '1');
  expect(Number(await scope(page).getAttribute('data-vdiv2'))).toBeLessThanOrEqual(1);
  expect((await scope(page).locator('.cx-trace1').getAttribute('points'))!.split(' ').length).toBe(500);
  expect((await scope(page).locator('.cx-trace2').getAttribute('points'))!.split(' ').length).toBe(500);
  await shot(page, 'a01-filtro-rc-claro');
  // Manual time base, live.
  await page.locator('[data-type=scope] .cx-body').first().click({ force: true });
  await expect(page.getByTestId('scope-tdiv')).toBeVisible();
  await page.getByTestId('scope-tdiv').selectOption(String(500e-6));
  await expect.poll(() => scope(page).getAttribute('data-tdiv'), { timeout: 10_000 }).toBe(String(500e-6));
  await expect.poll(() => scope(page).getAttribute('data-triggered'), { timeout: 20_000 }).toBe('true');
  await page.getByTestId('cx-scheme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  await shot(page, 'a02-filtro-rc-noche');
  // The generator can change waveform during the simulation.
  await page.locator('[data-type=funcgen] .cx-body').first().click({ force: true });
  await page.getByTestId('gen-wave').selectOption('square');
  await expect.poll(() => page.locator('[data-type=funcgen]').getAttribute('data-wave')).toBe('square');
  await page.getByTestId('cx-start').click();
});

test('F2-US-26: transistor-switch example — the LED on the collector blinks with pin 13', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'transistor');
  await page.getByTestId('cx-start').click();
  const led = page.locator('[data-type=led]').first();
  await expect.poll(() => led.getAttribute('data-state'), { timeout: 20_000 }).toBe('on');
  await shot(page, 'a03-transistor-claro');
  await expect.poll(() => led.getAttribute('data-state'), { timeout: 20_000 }).toBe('off');
  await expect.poll(() => led.getAttribute('data-state'), { timeout: 20_000 }).toBe('on');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'a04-transistor-noche');
});

test('F2-US-26: RC charge and RLC ringing examples show their curves; the 2D/3D view stays available', async ({ page }) => {
  await openCircuits(page, 'dark');
  await example(page, 'rlc');
  await page.getByTestId('cx-start').click();
  await expect.poll(() => scope(page).getAttribute('data-triggered'), { timeout: 30_000 }).toBe('true');
  await shot(page, 'a05-rlc-noche');
  await page.getByTestId('cx-start').click();
  page.on('dialog', (d) => void d.accept());
  await page.getByTestId('cx-new').click();
  await expect.poll(async () => (await doc(page)).parts.length).toBe(0);
  await example(page, 'rc');
  await page.getByTestId('cx-start').click();
  await expect.poll(async () => Number(await scope(page).getAttribute('data-n')), { timeout: 20_000 }).toBeGreaterThan(50);
  await page.getByTestId('cx-scheme-light').click();
  await shot(page, 'a06-carga-rc-claro');
  // The same circuit in 3D: capacitor, resistor and oscilloscope have their own models.
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('circuit-view-3d')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.waitForTimeout(600);
  await shot(page, 'a08-carga-rc-3d');
  await page.getByTestId('circuit-view-2d').click();
});

test('new parts: palette, value entry with SI prefixes, save and reopen, English names', async ({ page }) => {
  await openCircuits(page);
  for (const t of ['capacitor', 'inductor', 'npn', 'pnp', 'nmos', 'funcgen', 'scope']) await expect(page.getByTestId(`part-${t}`)).toBeVisible();
  await expect(page.getByTestId('grp-semis')).toHaveText('Semiconductores');
  await page.getByTestId('part-capacitor').click();
  const p = await page.evaluate(() => (window as any).__elecvocadCircuits.toScreen(10, 10));
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId('farads-value')).toHaveValue('10 µF');
  await page.getByTestId('farads-value').fill('100n');
  await page.getByTestId('farads-value').press('Enter');
  await expect.poll(async () => (await doc(page)).parts[0].props.farads).toBeCloseTo(100e-9, 15);
  await expect(page.getByTestId('farads-value')).toHaveValue('100 nF');
  await page.getByTestId('farads-value').fill('2 F');
  await page.getByTestId('farads-value').press('Enter');
  await expect(page.getByTestId('farads-error')).not.toBeEmpty();
  await example(page, 'filter');
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await expect.poll(async () => (await doc(page)).parts.map((x: { type: string }) => x.type).sort().join(',')).toBe('capacitor,capacitor,funcgen,resistor,scope');
  await page.getByTestId('cx-lang').selectOption('en');
  await expect(page.getByTestId('part-scope')).toHaveText('Oscilloscope');
  await expect(page.getByTestId('example-filter')).toHaveText('RC filter with an AC signal');
  await page.getByTestId('cx-fit').click();
  await page.getByTestId('cx-start').click();
  await expect.poll(() => scope(page).getAttribute('data-triggered'), { timeout: 20_000 }).toBe('true');
  await shot(page, 'a07-filter-english');
});
