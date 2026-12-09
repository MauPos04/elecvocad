import { mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.3.0: character LCD, ultrasonic sensor, several boards, serial plotter and the starter tutorials. */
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
const scr = (page: Page, x: number, y: number) => page.evaluate(([a, b]) => (window as any).__elecvocadCircuits.toScreen(a, b), [x, y]);
async function clickWorld(page: Page, x: number, y: number) { const p = await scr(page, x, y); await page.mouse.click(p.x, p.y); }
async function example(page: Page, id: string) {
  await page.getByTestId(`example-${id}`).click();
  await page.getByTestId('cx-fit').click();
}
const select = (page: Page, type: string, i = 0) => page.evaluate(([t, k]) => {
  const c = (window as any).__elecvocadCircuits; const p = c.store.doc.parts.filter((x: any) => x.type === t)[k as number]; c.store.select({ parts: [p.id], wires: [] });
}, [type, i] as const);

test('F2-US-29: LCD example shows the greeting and counts, light and night', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'lcd');
  await page.getByTestId('cx-start').click();
  const lcd = page.locator('[data-type=lcd]').first();
  await expect.poll(() => lcd.getAttribute('data-lines'), { timeout: 20_000 }).toMatch(/^Hola, Elecvocad\s*\|Segundos: [1-9]/);
  await expect(lcd).toHaveAttribute('data-backlight', '1');
  await shot(page, 'c01-lcd-claro');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'c02-lcd-noche');
  await page.getByTestId('cx-start').click();
  await expect(lcd).toHaveAttribute('data-lines', '');
});

// The 3D view of the running LCD on its own: with the 2D shots it came close to the 60 s budget on the CI runner.
test('F2-US-29: the running LCD example in the 3D view', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'lcd');
  await page.getByTestId('cx-start').click();
  const lcd = page.locator('[data-type=lcd]').first();
  await expect.poll(() => lcd.getAttribute('data-lines'), { timeout: 20_000 }).toMatch(/^Hola, Elecvocad\s*\|Segundos: [1-9]/);
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.waitForTimeout(800);
  await shot(page, 'c03-lcd-3d');
  await page.getByTestId('circuit-view-2d').click();
  await page.getByTestId('cx-start').click();
  await expect(lcd).toHaveAttribute('data-lines', '');
});

// Separate from the running example above: together they came close to the 60 s budget on the CI runner.
test('F2-US-29: the 20 × 4 LCD variant is saved and reopened', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'lcd');
  // Variant: 20 × 4 panel from the inspector; the document keeps it after a reload.
  await select(page, 'lcd');
  await page.getByTestId('size-select').selectOption('20x4');
  await expect(page.getByTestId('ic-ref')).toContainText('HD44780');
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await expect.poll(async () => (await doc(page)).parts.find((p: { type: string }) => p.type === 'lcd')?.props.size).toBe('20x4');
});

test('F2-US-30: ultrasonic sensor measures the slider distance; the plotter draws it', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'sonar');
  await page.getByTestId('cx-start').click();
  await expect.poll(() => page.evaluate(() => (window as any).__elecvocadCircuits.ws.serialText), { timeout: 20_000 }).toMatch(/cm:(29|30)\./);
  await select(page, 'ultrasonic');
  await page.getByTestId('dist-slider').fill('12');
  await expect(page.locator('[data-type=ultrasonic]').first()).toHaveAttribute('data-dist', '12');
  await expect.poll(() => page.evaluate(() => { const t: string = (window as any).__elecvocadCircuits.ws.serialText; const m = [...t.matchAll(/cm:([\d.]+)/g)]; return m.length ? Number(m[m.length - 1][1]) : 0; }), { timeout: 20_000 }).toBeLessThan(13);
  await shot(page, 'c04-ultrasonico-claro');
  await select(page, 'ev1');
  await page.getByTestId('open-code').click();
  await page.getByTestId('tab-plotter').click();
  await expect(page.getByTestId('plotter-svg')).toHaveAttribute('data-series', '1');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'c05-trazador-noche');
  await page.getByTestId('cx-start').click();
});

test('F2-US-14.5 + F2-US-16.6: two boards talk over serial; each has its monitor; sine and cosine on the plotter', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'boards');
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
  await select(page, 'ev1', 1);
  await page.getByTestId('open-code').click();
  await expect(page.getByTestId('serial-board')).toHaveText(/EV-1 #2/);
  await expect.poll(() => page.evaluate(() => (window as any).__elecvocadCircuits.ws.serialText), { timeout: 20_000 }).toContain('recibido 1');
  await shot(page, 'c06-dos-placas-claro');
  await select(page, 'ev1', 0);
  await expect(page.getByTestId('serial-board')).toHaveText(/EV-1 #1/);
  await expect.poll(() => page.evaluate(() => (window as any).__elecvocadCircuits.ws.serialText)).toMatch(/^[01]+$/);
  await page.getByTestId('cx-start').click();
  await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; c.store.load({ v: 1, parts: [], wires: [] }); });
  await example(page, 'plotter');
  await page.getByTestId('cx-start').click();
  await page.getByTestId('tab-plotter').click();
  await expect(page.getByTestId('plotter-svg')).toHaveAttribute('data-series', '2');
  await expect.poll(async () => Number(await page.getByTestId('plotter-svg').getAttribute('data-points')), { timeout: 20_000 }).toBeGreaterThan(20);
  await expect(page.locator('.cx-plot-line')).toHaveCount(2);
  await shot(page, 'c07-trazador-claro');
  await page.getByTestId('cx-start').click();
});

test('F2-US-31: starter tutorials: steps, drawing the missing wire reaches the goal; English', async ({ page }) => {
  await openCircuits(page);
  await expect(page.getByTestId('grp-tutorials')).toHaveText('Tutoriales para empezar');
  for (const id of ['first-led', 'push-button', 'multimeter', 'first-program', 'read-button']) await expect(page.getByTestId(`tutorial-${id}`)).toBeVisible();
  await page.getByTestId('tutorial-first-led').click();
  const panel = page.getByTestId('tutorial-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('tutorial-count')).toHaveText('Paso 1 de 5');
  await expect(page.getByTestId('tutorial-prev')).toBeDisabled();
  await page.getByTestId('tutorial-next').click();
  await expect(page.getByTestId('tutorial-step-2')).toHaveAttribute('aria-current', 'step');
  expect((await doc(page)).wires.length).toBe(2);
  // Step 2: the missing wire, LED cathode (11, 4) → battery − (2, 12).
  await clickWorld(page, 11, 4);
  await clickWorld(page, 2, 12);
  expect((await doc(page)).wires.length).toBe(3);
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('tutorial-goal')).toHaveAttribute('data-done', '1', { timeout: 20_000 });
  await expect(page.locator('[data-type=led]').first()).toHaveAttribute('data-state', 'on');
  await shot(page, 'c08-tutorial-led-claro');
  await page.getByTestId('cx-start').click();
  // Tutorial 4 (program): goal after seeing the LED on and off.
  await page.getByTestId('tutorial-first-program').click();
  await expect(page.getByTestId('tutorial-goal')).toHaveAttribute('data-done', '');
  await page.getByTestId('cx-scheme-dark').click();
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('tutorial-goal')).toHaveAttribute('data-done', '1', { timeout: 20_000 });
  await shot(page, 'c09-tutorial-programa-noche');
  await page.getByTestId('cx-start').click();
  await page.getByTestId('tutorial-close').click();
  await expect(panel).toBeHidden();
  await page.getByTestId('cx-lang').selectOption('en');
  await expect(page.getByTestId('grp-tutorials')).toHaveText('Starter tutorials');
  await page.getByTestId('tutorial-multimeter').click();
  await expect(page.getByTestId('tutorial-count')).toHaveText('Step 1 of 5');
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('tutorial-goal')).toHaveAttribute('data-done', '1', { timeout: 20_000 });
  await shot(page, 'c10-tutorial-multimeter-english');
  await page.getByTestId('cx-start').click();
});
