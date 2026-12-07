import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** Phase-2 shots stay in screenshots-qa-circuits/, never in the phase-1 folder. */
const CIRCUIT_SHOTS = process.env.SCREENSHOT_DIR_CIRCUITS ?? resolve(process.cwd(), '../screenshots-qa-circuits');
mkdirSync(CIRCUIT_SHOTS, { recursive: true });
async function shot(page: Page, name: string) {
  await page.waitForTimeout(150);
  await page.screenshot({ path: resolve(CIRCUIT_SHOTS, `${name}.png`) });
}


async function openCircuits(page: Page) {
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect(page.getByTestId('circuits')).toBeVisible();
}
const doc = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc);
const scr = (page: Page, x: number, y: number) => page.evaluate(([a, b]) => (window as any).__elecvocadCircuits.toScreen(a, b), [x, y]);
async function clickWorld(page: Page, x: number, y: number) { const p = await scr(page, x, y); await page.mouse.click(p.x, p.y); }
async function place(page: Page, type: string, x: number, y: number) {
  await page.getByTestId(`part-${type}`).click();
  await clickWorld(page, x, y);
  await page.keyboard.press('Escape');
}
async function wire(page: Page, a: [number, number], b: [number, number]) {
  await clickWorld(page, a[0], a[1]);
  await clickWorld(page, b[0], b[1]);
}
const simUs = async (page: Page) => Number(await page.getByTestId('cx-time').getAttribute('data-us'));
async function waitSimUs(page: Page, us: number) { await expect.poll(() => simUs(page), { timeout: 30_000 }).toBeGreaterThan(us); }
const ledSel = '[data-type=led]';

test.describe('circuitos', () => {
  test('LED + resistencia + pila 9 V construido a mano se enciende; al invertir el LED no', async ({ page }) => {
    await openCircuits(page);
    await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; c.store.load({ v: 1, parts: [], wires: [] }); c.ws.fit(); });
    await place(page, 'led', 10, 10);
    await place(page, 'resistor', 14, 10);
    await place(page, 'battery9v', 10, 20);
    expect((await doc(page)).parts.length).toBe(3);
    await wire(page, [11, 10], [14, 10]); // cátodo → R
    await wire(page, [18, 10], [12, 20]); // R → −
    await wire(page, [10, 20], [10, 10]); // + → ánodo
    expect((await doc(page)).wires.length).toBe(3);
    await page.getByTestId('cx-start').click();
    await expect(page.locator(ledSel)).toHaveAttribute('data-state', 'on');
    const b = Number(await page.locator(ledSel).getAttribute('data-brightness'));
    expect(b).toBeGreaterThan(0.3);
    await shot(page, 'c01-led-resistencia-pila');
    await page.getByTestId('cx-start').click();
    // Rotate the LED twice (180°) → reversed polarity → off.
    await page.locator(ledSel).click();
    await page.keyboard.press('r'); await page.keyboard.press('r');
    await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; const led = c.store.doc.parts.find((p: any) => p.type === 'led');
      c.store.run('mover', (d: any) => ({ ...d, parts: d.parts.map((p: any) => p.id === led.id ? { ...p, x: 11 } : p) })); });
    await page.getByTestId('cx-start').click();
    await page.waitForTimeout(300);
    await expect(page.locator(ledSel)).toHaveAttribute('data-state', 'off');
    await page.getByTestId('cx-start').click();
  });

  test('sin resistencia el LED se daña (≥ 100 mA) y lo avisa', async ({ page }) => {
    await openCircuits(page);
    await page.evaluate(() => (window as any).__elecvocadCircuits.store.load({ v: 1, parts: [
      { id: 'L', type: 'led', x: 10, y: 10, rot: 0, props: { color: 'red' } }, { id: 'B', type: 'battery9v', x: 10, y: 20, rot: 0, props: {} }],
      wires: [{ id: 'w1', a: [10, 20], b: [10, 10], bends: [], color: 1 }, { id: 'w2', a: [12, 20], b: [11, 10], bends: [], color: 0 }] }));
    await page.evaluate(() => (window as any).__elecvocadCircuits.ws.fit());
    await page.getByTestId('cx-start').click();
    await expect(page.locator(ledSel)).toHaveAttribute('data-state', 'damaged');
    await expect(page.locator('.cx-alert[data-alert*=ledDamaged]')).toHaveCount(1);
    await shot(page, 'c02-led-danado');
  });

  test('Blink: el LED del pin 13 parpadea a 0,5 Hz (1 s encendido / 1 s apagado)', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-blink').click();
    await page.getByTestId('cx-start').click();
    const samples: { t: number; on: boolean }[] = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 25_000) {
      const r = await page.evaluate(() => ({ t: Number(document.querySelector('[data-testid=cx-time]')!.getAttribute('data-us')), s: document.querySelector('[data-type=led]')!.getAttribute('data-state') }));
      samples.push({ t: r.t, on: r.s === 'on' });
      if (r.t > 5.2e6) break;
      await page.waitForTimeout(40);
    }
    if (samples.length > 10) await shot(page, 'c03-blink');
    const edges: number[] = [];
    for (let i = 1; i < samples.length; i++) if (samples[i].on !== samples[i - 1].on) edges.push((samples[i].t + samples[i - 1].t) / 2);
    expect(edges.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < edges.length; i++) expect(Math.abs(edges[i] - edges[i - 1] - 1e6)).toBeLessThan(150_000);
  });

  test('pulsador: con INPUT_PULLUP el LED se enciende solo mientras está pulsado', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-button').click();
    await page.getByTestId('cx-start').click();
    await waitSimUs(page, 200_000);
    await expect(page.locator(ledSel)).toHaveAttribute('data-state', 'off');
    const btn = page.locator('[data-type=button]');
    const box = (await btn.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.locator(ledSel)).toHaveAttribute('data-state', 'on');
    await expect(btn).toHaveAttribute('data-pressed', 'true');
    await shot(page, 'c04-pulsador');
    await page.mouse.up();
    await expect(page.locator(ledSel)).toHaveAttribute('data-state', 'off');
  });

  test('potenciómetro: el valor en el monitor serie cambia al moverlo', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-pot').click();
    const potId = await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.find((p: any) => p.type === 'pot').id);
    await page.evaluate((id) => (window as any).__elecvocadCircuits.store.select({ parts: [id], wires: [] }), potId);
    await page.getByTestId('cx-start').click();
    await page.keyboard.press('Control+Shift+M');
    await expect(page.locator('section[data-testid=cx-code]')).toBeVisible();
    const last = async () => { const t = (await page.getByTestId('serial-out').textContent()) ?? ''; const l = t.trim().split('\n').filter(Boolean); return Number(l.at(-1)); };
    await expect.poll(last, { timeout: 20_000 }).toBeGreaterThan(400);
    const mid = await last();
    expect(mid).toBeLessThan(620);
    await page.getByTestId('pos-slider').fill('100');
    await expect.poll(last, { timeout: 20_000 }).toBeGreaterThan(1000);
    await page.getByTestId('pos-slider').fill('0');
    await expect.poll(last, { timeout: 20_000 }).toBeLessThan(10);
    await shot(page, 'c05-potenciometro-serie');
  });

  test('error de compilación con línea y sin ejecutar', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-blink').click();
    await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; const u = c.store.doc.parts.find((p: any) => p.type === 'ev1');
      c.store.run('code', (d: any) => ({ ...d, parts: d.parts.map((p: any) => p.id === u.id ? { ...p, props: { ...p.props, code: 'void setup() {\n  pinMode(13, OUTPUT)\n}\nvoid loop() {}\n' } } : p) })); });
    await page.getByTestId('cx-start').click();
    await expect(page.getByTestId('console-error').first()).toHaveAttribute('data-line', '2');
    await expect(page.getByTestId('cx-sim-state')).not.toHaveClass(/on/);
    await shot(page, 'c06-error-compilacion');
  });

  test('guardar y reabrir: el circuito se guarda dentro del proyecto', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-traffic').click();
    const n = (await doc(page)).parts.length;
    expect(n).toBeGreaterThan(3);
    await page.waitForTimeout(800);
    await page.reload();
    await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
    await expect(page.getByTestId('circuits')).toBeVisible();
    expect((await doc(page)).parts.length).toBe(n);
    // Undo / redo
    await page.getByTestId('example-led').click();
    expect((await doc(page)).parts.length).toBeGreaterThan(n);
    await page.getByTestId('cx-undo').click();
    expect((await doc(page)).parts.length).toBe(n);
    await page.getByTestId('cx-redo').click();
    expect((await doc(page)).parts.length).toBeGreaterThan(n);
    await shot(page, 'c07-guardado-semaforo');
    // Switch back to 3D
    await page.getByTestId('mode-3d').click();
    await expect(page.getByTestId('circuits')).toBeHidden();
  });

  test('servo, LDR/TMP36 y multímetro en V', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-series').click();
    await page.getByTestId('cx-start').click();
    await expect.poll(async () => Number(await page.locator('[data-type=multimeter]').getAttribute('data-reading')), { timeout: 10_000 }).toBeCloseTo(6, 1);
    await shot(page, 'c08-multimetro');
    await page.getByTestId('cx-start').click();
    await page.getByTestId('example-servo').click();
    await page.getByTestId('cx-start').click();
    await waitSimUs(page, 1_500_000);
    const a = Number(await page.locator('[data-type=servo]').getAttribute('data-angle'));
    expect(a).toBeGreaterThan(5);
    await shot(page, 'c09-servo');
  });
});

test.describe('bloques', () => {
  test('programa de bloques por defecto: pin 13 a 1 Hz, C++ generado compila y modo de una vía', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-blink').click();
    await page.getByTestId('cx-code-toggle').click();
    page.on('dialog', (d) => void d.accept());
    await page.getByTestId('code-mode-blocksText').click();
    await expect(page.locator('.cx-blocks .blocklyMainBackground')).toBeVisible();
    const code = async () => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.find((p: any) => p.type === 'ev1').props.code as string);
    await expect.poll(code).toContain('digitalWrite(13, HIGH);');
    const c = await code();
    expect(c).toContain('pinMode(13, OUTPUT);');
    expect(c).toContain('delay(500);');
    await expect(page.locator('.cx-editor .cm-content')).toContainText('delay(500);');
    await shot(page, 'c10-bloques-texto');
    await page.getByTestId('cx-start').click();
    const samples: { t: number; on: boolean }[] = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 25_000) {
      const r = await page.evaluate(() => ({ t: Number(document.querySelector('[data-testid=cx-time]')!.getAttribute('data-us')), s: document.querySelector('[data-type=led]')!.getAttribute('data-state') }));
      samples.push({ t: r.t, on: r.s === 'on' });
      if (r.t > 3.2e6) break;
      await page.waitForTimeout(30);
    }
    const edges: number[] = [];
    for (let i = 1; i < samples.length; i++) if (samples[i].on !== samples[i - 1].on) edges.push((samples[i].t + samples[i - 1].t) / 2);
    expect(edges.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < edges.length; i++) expect(Math.abs(edges[i] - edges[i - 1] - 5e5)).toBeLessThan(80_000);
    await page.getByTestId('cx-start').click();
    // One-way switch to text: the generated code stays, now editable.
    await page.getByTestId('code-mode-text').click();
    await expect(page.locator('.cx-blocks')).toBeHidden();
    expect(await code()).toBe(c);
    // Persisted with the project
    await page.waitForTimeout(800);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws && (window as any).__elecvocad?.ready === true);
    const after = await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.find((p: any) => p.type === 'ev1').props);
    expect(after.editMode).toBe('text');
    expect(after.blocks).toContain('ev_program');
  });
});

test.describe('marca, rendimiento y robustez', () => {
  test('F2-US-25: la UI, la lista de componentes y el CSV no muestran la marca de terceros', async ({ page }) => {
    await openCircuits(page);
    for (const ex of ['blink', 'servo', 'pot']) await page.getByTestId(`example-${ex}`).click();
    const ev1 = await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.find((p: any) => p.type === 'ev1').id);
    await page.evaluate((id) => (window as any).__elecvocadCircuits.store.select({ parts: [id], wires: [] }), ev1);
    await expect(page.getByTestId('inspector-name')).toHaveText('Placa EV-1 (ATmega328P)');
    await page.getByTestId('cx-code-toggle').click();
    await page.getByTestId('cx-export').click();
    await page.getByTestId('cx-bom').click();
    await expect(page.getByTestId('bom-dialog')).toContainText('Placa EV-1');
    const word = ['ardu', 'ino'].join('');
    const html = await page.evaluate(() => document.documentElement.outerHTML.toLowerCase());
    expect(html.includes(word)).toBe(false);
    await shot(page, 'c11-ev1-lista-componentes');
    await page.keyboard.press('Escape');
    await page.getByTestId('cx-export').click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('cx-export-csv').click()]);
    const csv = (await import('node:fs')).readFileSync((await dl.path())!, 'utf8');
    expect(csv.split('\n')[0]).toBe('Nombre,Cantidad,Componente,Valor');
    expect(csv).toContain('Placa EV-1');
    expect(csv.toLowerCase().includes(word)).toBe(false);
  });

  test('F2-US-23.2 / 15.4: tiempo real ≥ 0,9×, pulsador responde ≤ 100 ms y bucle infinito no congela', async ({ page }) => {
    await openCircuits(page);
    await page.getByTestId('example-button').click();
    await page.getByTestId('cx-start').click();
    await page.waitForTimeout(3000);
    const t1 = await simUs(page); const r1 = Date.now();
    await page.waitForTimeout(4000);
    const factor = (await simUs(page) - t1) / ((Date.now() - r1) * 1000);
    expect(factor).toBeGreaterThan(0.9);
    const btn = page.locator('[data-type=button]');
    const box = (await btn.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const lat = await page.evaluate(() => new Promise<number>((res) => {
      const led = document.querySelector('[data-type=led]')!;
      const t0 = performance.now();
      const obs = new MutationObserver(() => { if (led.getAttribute('data-state') === 'on') { obs.disconnect(); res(performance.now() - t0); } });
      obs.observe(led, { attributes: true });
      const svg = document.querySelector('[data-type=button] .cx-body') ?? document.querySelector('[data-type=button]')!;
      svg.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    }));
    expect(lat).toBeLessThan(100);
    await page.mouse.up();
    await page.getByTestId('cx-start').click();
    // Infinite loop without delay
    await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; const u = c.store.doc.parts.find((p: any) => p.type === 'ev1');
      c.store.run('code', (d: any) => ({ ...d, parts: d.parts.map((p: any) => p.id === u.id ? { ...p, props: { ...p.props, code: 'int n = 0;\nvoid setup() {}\nvoid loop() {\n  n++;\n}\n' } } : p) })); });
    await page.getByTestId('cx-start').click();
    await page.waitForTimeout(1500);
    const t0 = Date.now();
    await page.getByTestId('cx-start').click();
    await expect(page.getByTestId('cx-sim-state')).not.toHaveClass(/on/);
    expect(Date.now() - t0).toBeLessThan(1000);
    console.log(`realtime factor ${factor.toFixed(2)}, button latency ${lat.toFixed(0)} ms`);
  });
});
