import { mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.7.0: debugger, interrupts, I2C and SPI, digital instruments and the bus parts (F2-US-34 … F2-US-38). */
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
async function example(page: Page, id: string) {
  await page.evaluate(() => { (window as any).__elecvocadCircuits.store.load({ v: 1, parts: [], wires: [] }); });
  await page.getByTestId(`example-${id}`).click();
  await page.getByTestId('cx-fit').click();
}
const select = (page: Page, type: string, i = 0) => page.evaluate(([t, k]) => {
  const c = (window as any).__elecvocadCircuits; const p = c.store.doc.parts.filter((x: any) => x.type === t)[k as number]; c.store.select({ parts: [p.id], wires: [] });
}, [type, i] as const);
const serial = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.ws.serialText as string);
const simUs = (page: Page) => page.evaluate(() => Number(document.querySelector('[data-testid=cx-time]')?.getAttribute('data-us') ?? 0));
/**
 * Press and hold until the simulation has run `simMs` with the button down, then release and let it run `simMs` again
 * (or stop waiting once `stopped()` is true, for a debugger that halts the program). A fixed hold in wall-clock time can
 * cover almost no simulated time on a busy CI runner, and the program would never see the press.
 */
async function press(page: Page, sel: string, simMs = 30, stopped: () => Promise<boolean> = async () => false) {
  const b = (await page.locator(sel).first().boundingBox())!;
  const ran = async (from: number) => (await simUs(page)) - from >= simMs * 1000 || (await stopped());
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  const t0 = await simUs(page);
  await expect.poll(() => ran(t0), { timeout: 20_000 }).toBe(true);
  await page.mouse.up();
  const t1 = await simUs(page);
  await expect.poll(() => ran(t1), { timeout: 20_000 }).toBe(true);
}

const NEW_TYPES = ['i2c_expander', 'lcd_i2c', 'motor_encoder', 'logic_analyzer', 'pattern_gen', 'freq_counter', 'i2c_analyzer', 'spi_analyzer', 'voltmeter', 'ammeter'];

test('F2-US-34/36: interrupt counts presses; debugger stops at a breakpoint, steps, shows variables and honours a condition', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'interrupt');
  await page.getByTestId('cx-start').click();
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Pulsaciones: 0');
  for (let i = 0; i < 3; i++) await press(page, '[data-type=button]');
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Pulsaciones: 3');
  await shot(page, 'm01-interrupcion-claro');
  await page.getByTestId('cx-start').click();

  // Line 20 is `Serial.print("Pulsaciones: ");` in the Spanish sketch.
  await page.getByTestId('cx-debug').click();
  await expect(page.getByTestId('dbg-panel')).toBeVisible();
  // The code drawer opened beside the canvas: fit again so the push-button stays reachable.
  await page.getByTestId('cx-fit').click();
  await page.getByTestId('dbg-add-line').fill('20');
  await page.getByTestId('dbg-add').click();
  await expect(page.getByTestId('dbg-status')).toHaveAttribute('data-line', '20', { timeout: 20_000 });
  await expect(page.getByTestId('dbg-status')).toContainText(/línea 20/);
  await expect(page.getByTestId('dbg-var-pulsaciones')).toHaveText('0');
  const t0 = await page.getByTestId('cx-time').getAttribute('data-us');
  await page.waitForTimeout(400);
  // Paused: the whole circuit waits.
  expect(await page.getByTestId('cx-time').getAttribute('data-us')).toBe(t0);
  await expect(page.locator('.cx-dbg-line')).toHaveCount(1);
  await shot(page, 'm02-depurador-detenido-claro');
  await page.getByTestId('dbg-step').click();
  await expect(page.getByTestId('dbg-status')).toHaveAttribute('data-line', '21', { timeout: 10_000 });
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'm03-depurador-paso-noche');
  await page.getByTestId('cx-scheme-light').click();

  // Condition: only stop once a press was counted.
  await page.getByTestId('dbg-cond-20').fill('pulsaciones > 0');
  await page.getByTestId('dbg-cond-20').press('Enter');
  await page.getByTestId('dbg-cond-20').blur();
  await page.getByTestId('dbg-continue').click();
  await expect(page.getByTestId('dbg-status')).toHaveAttribute('data-line', '0', { timeout: 10_000 });
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('dbg-status')).toHaveAttribute('data-line', '0');
  await press(page, '[data-type=button]', 30, async () => (await page.getByTestId('dbg-status').getAttribute('data-line')) !== '0');
  await expect(page.getByTestId('dbg-status')).toHaveAttribute('data-line', '20', { timeout: 20_000 });
  await expect(page.getByTestId('dbg-var-pulsaciones')).toHaveText('1');

  // An invalid condition is reported on its row; removing the breakpoint lets the program run.
  await page.getByTestId('dbg-cond-20').fill('pulsaciones >');
  await page.getByTestId('dbg-cond-20').press('Enter');
  await expect(page.getByTestId('dbg-err-20')).toBeVisible();
  await page.getByTestId('dbg-remove-20').click();
  await page.getByTestId('dbg-continue').click();
  await expect(page.getByTestId('dbg-status')).toHaveAttribute('data-line', '0', { timeout: 10_000 });
  await page.getByTestId('dbg-pause').click();
  await expect(page.getByTestId('dbg-status')).not.toHaveAttribute('data-line', '0', { timeout: 10_000 });
  await page.getByTestId('cx-debug').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

// One test per example: together they took longer than the 60 s test budget on the CI runner.
test('F2-US-35/38: I2C LCD with the bus analyser, light and night', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'lcdi2c');
  await page.getByTestId('cx-start').click();
  const lcd = page.locator('[data-type=lcd_i2c]').first();
  await expect.poll(() => lcd.getAttribute('data-lines'), { timeout: 20_000 }).toMatch(/^Hola por I2C\s*\|Segundos: [1-9]/);
  await expect(lcd).toHaveAttribute('data-backlight', '1');
  await select(page, 'i2c_analyzer');
  await expect(page.getByTestId('i2c-log')).toContainText('W 0x27', { timeout: 10_000 });
  await expect(page.locator('[data-type=i2c_analyzer]').first()).toHaveAttribute('data-last', String(0x27));
  await shot(page, 'm04-lcd-i2c-claro');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'm05-lcd-i2c-noche');
  await page.getByTestId('cx-scheme-light').click();
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-35/38: I2C port expander lights four LEDs and reads the push-button', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'expander');
  await page.getByTestId('cx-start').click();
  const leds = page.locator('[data-type=led]');
  await expect(leds).toHaveCount(4);
  const lit = new Set<number>();
  await expect.poll(async () => {
    (await leds.evaluateAll((els) => els.map((e) => e.getAttribute('data-state')))).forEach((s, i) => { if (s === 'on') lit.add(i); });
    return lit.size;
  }, { timeout: 30_000, intervals: [100] }).toBe(4);
  await page.locator('[data-type=button]').first().hover();
  await page.mouse.down();
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Pulsador: pulsado');
  await page.mouse.up();
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Pulsador: suelto');
  await shot(page, 'm06-expansor-i2c-claro');
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-35/38: SPI shift register matches the SPI analyser', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'spi595');
  await page.getByTestId('cx-start').click();
  await select(page, 'spi_analyzer');
  await expect(page.getByTestId('spi-log')).toContainText('MOSI', { timeout: 20_000 });
  const sr = page.locator('[data-type=shift595]').first();
  await expect.poll(async () => Number(await sr.getAttribute('data-bits')), { timeout: 20_000 }).toBeGreaterThan(2);
  const last = Number(await page.locator('[data-type=spi_analyzer]').first().getAttribute('data-last'));
  expect(Math.abs(Number(await sr.getAttribute('data-bits')) - last)).toBeLessThanOrEqual(1);
  await shot(page, 'm07-spi-595-claro');
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-35/38: encoder motor reports its rpm by interrupt', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'encoder');
  await page.getByTestId('cx-start').click();
  await expect.poll(() => serial(page), { timeout: 20_000 }).toMatch(/rpm: [1-9]\d+/);
  await expect.poll(async () => Number(await page.locator('[data-type=motor_encoder]').first().getAttribute('data-rpm')), { timeout: 10_000 }).toBeGreaterThan(20);
  await shot(page, 'm08-motor-encoder-claro');
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-37: logic analyser, pattern generator, counter, voltmeter and ammeter', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'logic');
  await page.getByTestId('cx-start').click();
  await select(page, 'logic_analyzer');
  const la = page.getByTestId('la-view');
  await expect(la).toBeVisible();
  for (const ch of [0, 1, 2, 3]) await expect.poll(async () => Number(await la.locator(`path[data-ch="${ch}"]`).getAttribute('data-edges')), { timeout: 10_000 }).toBeGreaterThan(0);
  await expect(la.locator('path[data-ch="7"]')).toHaveClass(/off/);
  await shot(page, 'm09-analizador-logico-claro');
  await select(page, 'freq_counter');
  await expect.poll(async () => Number(await page.getByTestId('fc-read').getAttribute('data-freq')), { timeout: 10_000 }).toBe(500);
  await page.getByTestId('fc-reset').click();
  await select(page, 'pattern_gen');
  await expect(page.getByTestId('pg-pattern')).toBeDisabled();
  const vm = page.locator('[data-type=voltmeter]').first(), am = page.locator('[data-type=ammeter]').first();
  // D3 switches every 8 ms: the meters read the LED voltage and current, between zero and their on value.
  await expect.poll(async () => Number(await vm.getAttribute('data-reading')), { timeout: 10_000 }).toBeGreaterThan(0.5);
  expect(Number(await vm.getAttribute('data-reading'))).toBeLessThan(2.6);
  await expect.poll(async () => Number(await am.getAttribute('data-reading')), { timeout: 10_000 }).toBeGreaterThan(0.001);
  expect(Number(await am.getAttribute('data-reading'))).toBeLessThan(0.01);
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'm10-instrumentos-noche');
  await page.getByTestId('cx-scheme-light').click();
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

// Separate from the running instruments above: together they came close to the 60 s budget on the CI runner.
test('F2-US-37: pattern generator: an invalid pattern is refused, a valid one is normalised', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'logic');
  await select(page, 'pattern_gen');
  await page.getByTestId('pg-pattern').fill('01 zz');
  await page.getByTestId('pg-pattern').press('Enter');
  await expect(page.getByTestId('pg-error')).not.toBeEmpty();
  await page.getByTestId('pg-pattern').fill('0x1, 2,ff');
  await page.getByTestId('pg-pattern').press('Enter');
  await expect(page.getByTestId('pg-error')).toBeEmpty();
  expect(await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.find((p: any) => p.type === 'pattern_gen').props.pattern)).toBe('01 02 FF');
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-38: the 10 new parts on one sheet: 2D, schematic, 3D and PCB; variants saved and reopened; light and night; timing', async ({ page }) => {
  await openCircuits(page);
  const t0 = Date.now();
  await page.evaluate((types) => {
    const c = (window as any).__elecvocadCircuits;
    const parts = types.map((type: string, i: number) => ({ id: `n${i}`, type, x: (i % 4) * 36, y: Math.floor(i / 4) * 22 + 16, rot: 0, props: {} }));
    c.store.load({ v: 1, parts, wires: [] });
  }, NEW_TYPES);
  await page.getByTestId('cx-fit').click();
  for (const t of NEW_TYPES) await expect(page.locator(`[data-type=${t}]`), t).toHaveCount(1);
  const t2d = Date.now() - t0;
  await shot(page, 'm11-catalogo-1-7-claro');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'm12-catalogo-1-7-noche');
  await page.getByTestId('cx-scheme-light').click();

  await page.getByTestId('circuit-view-sch').click();
  await expect(page.getByTestId('cx-sch-svg')).toBeVisible();
  await expect(page.getByTestId('cx-sch-svg')).toHaveAttribute('data-symbols', String(NEW_TYPES.length));
  await shot(page, 'm13-catalogo-1-7-esquema');

  const t1 = Date.now();
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.waitForTimeout(800);
  const t3d = Date.now() - t1;
  await shot(page, 'm14-catalogo-1-7-3d');

  await page.getByTestId('circuit-view-pcb').click();
  await expect(page.getByTestId('cx-pcb')).toBeVisible();
  // Bench instruments stay off the board: expander, I2C LCD header and encoder-motor header only.
  await expect(page.getByTestId('pcb-svg')).toHaveAttribute('data-footprints', '3');
  await shot(page, 'm15-catalogo-1-7-pcb');
  await page.getByTestId('circuit-view-2d').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);

  await page.evaluate(() => {
    const c = (window as any).__elecvocadCircuits;
    c.store.load({ v: 1, wires: [], parts: [
      { id: 'a', type: 'i2c_expander', x: 0, y: 10, rot: 0, props: { chip: '8574A', a: 3 } }, { id: 'b', type: 'lcd_i2c', x: 20, y: 20, rot: 0, props: { size: '20x4', addr: '0x3F' } },
      { id: 'c', type: 'motor_encoder', x: 60, y: 10, rot: 0, props: { ratio: 100, ppr: 7 } }, { id: 'd', type: 'logic_analyzer', x: 80, y: 10, rot: 0, props: { tdiv: 0.01 } }] });
  });
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.map((p: any) => JSON.stringify(p.props))))).toEqual(
    [JSON.stringify({ chip: '8574A', a: 3 }), JSON.stringify({ size: '20x4', addr: '0x3F' }), JSON.stringify({ ratio: 100, ppr: 7 }), JSON.stringify({ tdiv: 0.01 })]);
  await select(page, 'i2c_expander');
  await expect(page.getByTestId('chip-select')).toHaveValue('8574A');
  await expect(page.getByTestId('i2c-addr')).toContainText('0x3B');
  await select(page, 'lcd_i2c');
  await expect(page.getByTestId('addr-select')).toHaveValue('0x3F');

  await page.getByTestId('cx-lang').selectOption('en');
  await expect(page.getByTestId('example-logic')).toHaveText('Logic analyzer and pattern generator');
  await expect(page.getByTestId('part-logic_analyzer')).toContainText(/logic analy/i);
  await page.getByTestId('cx-lang').selectOption('es');
  test.info().annotations.push({ type: 'timing', description: `10 parts: 2D ${t2d} ms, 3D ${t3d} ms` });
  expect(t2d).toBeLessThan(10_000);
});
