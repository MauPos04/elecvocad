import { mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.6.0: sensors, controls, semiconductors, logic, addressable LEDs, outputs and power (F2-US-33.x). */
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
/** Press and hold `sel` until `held()` resolves (for example until the program has read the key), then release. */
async function press(page: Page, sel: string, held: () => Promise<unknown>) {
  const b = (await page.locator(sel).first().boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await held();
  await page.mouse.up();
  await page.waitForTimeout(120);
}

const NEW_TYPES = ['photodiode', 'light_sensor', 'flex', 'fsr', 'pir', 'soil', 'tilt', 'gas', 'ir_receiver', 'zener', 'dip_switch', 'keypad', 'header',
  'pmos', 'darlington', 'comparator', 'optocoupler', 'hbridge', 'regulator', 'relay_dpdt', 'timer556', 'schmitt', 'dff', 'jkff', 'latch573', 'counter393', 'johnson4017',
  'adder283', 'bcd7seg', 'ledstrip', 'bulb', 'vibration', 'gearmotor', 'seg7x4', 'psu', 'solar', 'fruit'];

test('F2-US-33.1/33.6: IR remote decoded on the serial monitor; LED ring rainbow in 2D and 3D, light and night', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'ir');
  await page.getByTestId('cx-start').click();
  await select(page, 'ir_receiver');
  await expect(page.getByTestId('ic-ref')).toContainText('NEC');
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Pulsa una tecla');
  for (const [key, code] of [['OK', 10], ['7', 7]] as const) {
    await page.getByTestId('ir-remote').locator(`[data-key="${key}"]`).click();
    await expect.poll(() => serial(page), { timeout: 20_000 }).toContain(`Codigo de la tecla: ${code}`);
  }
  await shot(page, 'k01-receptor-ir-claro');
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('ir-remote').locator('button').first()).toBeDisabled();

  await example(page, 'ring');
  await page.getByTestId('cx-start').click();
  const ring = page.locator('[data-type=ledstrip]').first();
  await expect.poll(async () => ((await ring.getAttribute('data-pixels')) ?? '').split(',').filter((x) => x && x !== '000000').length, { timeout: 20_000 }).toBe(12);
  const a = await ring.getAttribute('data-pixels');
  await expect.poll(() => ring.getAttribute('data-pixels'), { timeout: 20_000 }).not.toBe(a);
  await shot(page, 'k02-anillo-led-claro');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'k03-anillo-led-noche');
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.waitForTimeout(800);
  await shot(page, 'k04-anillo-led-3d');
  await page.getByTestId('circuit-view-2d').click();
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-33.2/33.5: keypad lock opens with 1234; BCD decoder counts; PIR alarm follows the motion control', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'keypad');
  await page.getByTestId('cx-start').click();
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Clave: 1234');
  // Hold each key until the program has read it: a fixed hold in wall-clock time can cover almost no simulated time on a busy CI runner.
  for (const [i, k] of ['r1c1', 'r1c2', 'r1c3', 'r2c1'].entries()) {
    await press(page, `[data-type=keypad] [data-key=${k}]`, () => expect.poll(() => serial(page), { timeout: 20_000 }).toContain(`Tecla ${i + 1}`));
  }
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Abierto');
  expect(await serial(page)).toMatch(/Tecla 1\r?\nTecla 2\r?\nTecla 3\r?\nTecla 4/);
  await shot(page, 'k05-cerradura-teclado-claro');
  await page.getByTestId('cx-start').click();

  await example(page, 'bcd');
  await page.getByTestId('cx-start').click();
  const d = page.locator('[data-type=seg7]').first();
  // Digits 0–3 on segments a…g (bit order of data-segs: a b c d e f g dp).
  for (const segs of ['11111100', '01100000', '11011010', '11110010']) await expect(d).toHaveAttribute('data-segs', segs, { timeout: 20_000 });
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'k06-decodificador-bcd-noche');
  await page.getByTestId('cx-scheme-light').click();
  await page.getByTestId('cx-start').click();

  await example(page, 'pir');
  await page.getByTestId('cx-start').click();
  await select(page, 'pir');
  await page.getByTestId('motion-toggle').check();
  await expect.poll(() => serial(page), { timeout: 20_000 }).toContain('Movimiento detectado');
  await shot(page, 'k07-alarma-pir-claro');
  await page.getByTestId('motion-toggle').uncheck();
  await page.getByTestId('cx-start').click();
});

// Split in three (regulator, counter, chaser): together they went past the 60 s budget on a slow CI runner.
test('F2-US-33.4: regulator holds 5 V from the 9 V battery', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'regulator');
  await page.getByTestId('cx-start').click();
  await expect.poll(async () => (await page.locator('[data-type=multimeter]').first().textContent()) ?? '', { timeout: 20_000 }).toMatch(/5[,.]0\d? ?V/);
  await expect(page.locator('[data-type=led]').first()).toHaveAttribute('data-state', 'on');
  await shot(page, 'k08-regulador-claro');
  await page.getByTestId('cx-start').click();
});

test('F2-US-33.7: four-digit counter shows 0000 then counts, at night', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'seg4');
  await page.getByTestId('cx-start').click();
  const disp = page.locator('[data-type=seg7x4]').first();
  await expect(disp).toHaveAttribute('data-segs', /^11111100\|11111100\|11111100\|(11111100|01100000)$/, { timeout: 20_000 });
  await expect(disp).toHaveAttribute('data-segs', /\|01100000$|\|11011010$/, { timeout: 20_000 });
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'k09-contador-4-digitos-noche');
  await page.getByTestId('cx-scheme-light').click();
  await page.getByTestId('cx-start').click();
});

test('F2-US-33.8: 4017 chaser lights every LED in turn; English names', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'chaser4017');
  await page.getByTestId('cx-start').click();
  const leds = page.locator('[data-type=led]');
  await expect(leds).toHaveCount(5);
  const lit = new Set<number>();
  await expect.poll(async () => {
    const st = await leds.evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
    st.forEach((s, i) => { if (s === 'on') lit.add(i); });
    return lit.size;
  }, { timeout: 30_000, intervals: [100] }).toBe(5);
  await shot(page, 'k10-secuenciador-4017-claro');
  await page.getByTestId('cx-start').click();

  await page.getByTestId('cx-lang').selectOption('en');
  await expect(page.getByTestId('example-seg4')).toHaveText('Four-digit counter');
  await expect(page.getByTestId('part-ledstrip')).toContainText(/addressable/i);
  await page.getByTestId('cx-lang').selectOption('es');
});

test('F2-US-33.9: all 37 new parts on one sheet: 2D, schematic, 3D and PCB footprints; saved and reopened; light and night; timing', async ({ page }) => {
  await openCircuits(page);
  const t0 = Date.now();
  await page.evaluate((types) => {
    const c = (window as any).__elecvocadCircuits;
    const parts = types.map((type: string, i: number) => ({ id: `n${i}`, type, x: (i % 8) * 16, y: Math.floor(i / 8) * 22 + 12, rot: 0, props: {} }));
    c.store.load({ v: 1, parts, wires: [] });
  }, NEW_TYPES);
  await page.getByTestId('cx-fit').click();
  for (const t of NEW_TYPES) await expect(page.locator(`[data-type=${t}]`), t).toHaveCount(1);
  const t2d = Date.now() - t0;
  await shot(page, 'k11-catalogo-1-6-claro');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'k12-catalogo-1-6-noche');
  await page.getByTestId('cx-scheme-light').click();

  await page.getByTestId('circuit-view-sch').click();
  await expect(page.getByTestId('cx-sch-svg')).toBeVisible();
  await shot(page, 'k13-catalogo-1-6-esquema');

  const t1 = Date.now();
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.waitForTimeout(800);
  const t3d = Date.now() - t1;
  await shot(page, 'k14-catalogo-1-6-3d');

  await page.getByTestId('circuit-view-pcb').click();
  await expect(page.getByTestId('cx-pcb')).toBeVisible();
  // Every new part except the bench supply has a footprint.
  await expect(page.getByTestId('pcb-svg')).toHaveAttribute('data-footprints', String(NEW_TYPES.length - 1));
  await shot(page, 'k15-catalogo-1-6-pcb');
  await page.getByTestId('circuit-view-2d').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);

  // Variants survive a reload: 10 mm LED, 8-way DIP switch, 16-LED ring, 3.3 V regulator.
  await page.evaluate(() => {
    const c = (window as any).__elecvocadCircuits;
    c.store.load({ v: 1, wires: [], parts: [
      { id: 'a', type: 'led', x: 0, y: 4, rot: 0, props: { color: 'blue', size: '10' } }, { id: 'b', type: 'dip_switch', x: 6, y: 4, rot: 0, props: { n: 8, sw: 3 } },
      { id: 'c', type: 'ledstrip', x: 20, y: 14, rot: 0, props: { n: 16 } }, { id: 'd', type: 'regulator', x: 30, y: 4, rot: 0, props: { vout: 3.3 } }] });
  });
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.map((p: any) => JSON.stringify(p.props))))).toEqual(
    [JSON.stringify({ color: 'blue', size: '10' }), JSON.stringify({ n: 8, sw: 3 }), JSON.stringify({ n: 16 }), JSON.stringify({ vout: 3.3 })]);
  await select(page, 'led');
  await expect(page.getByTestId('led-size')).toHaveValue('10');
  test.info().annotations.push({ type: 'timing', description: `37 parts: 2D ${t2d} ms, 3D ${t3d} ms` });
  expect(t2d).toBeLessThan(10_000);
});
