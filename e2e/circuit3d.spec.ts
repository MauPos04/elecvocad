import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

const RELEASE = process.env.RELEASE_B_DIR ?? resolve(process.cwd(), '../release-b');
const hook = 'window.__elecvocadCircuits';

async function openBlink(page: Page) {
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect(page.getByTestId('circuits')).toBeVisible();
  await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; c.store.load({ v: 1, parts: [], wires: [] }); c.ws.insertExample('blink'); c.ws.fit(); });
}
const stats = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.ws.view3d?.stats());
const visuals = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.ws.view3d.partVisuals()) as Promise<Record<string, any>>;
const doc = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc);

test.describe('circuitos 3D (C3D-US-01/02/04)', () => {
  test('el conmutador 2D/3D muestra el mismo documento, sigue los cambios del 2D y vuelve sin perder nada', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await openBlink(page);
    const before = await doc(page);
    expect(before.parts.length).toBeGreaterThan(2);

    const t0 = Date.now();
    await page.getByTestId('circuit-view-3d').click();
    await expect(page.getByTestId('cx-3d-canvas')).toBeVisible();
    const firstMs = Date.now() - t0;
    await expect(page.getByTestId('circuit-view-3d')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('cx-canvas')).toBeHidden();
    await expect.poll(async () => (await stats(page))?.frames ?? 0).toBeGreaterThan(0);
    const s = await stats(page);
    expect(s.parts).toBe(before.parts.length);
    expect(s.wires).toBe(before.wires.length);
    expect(s.meshes).toBeGreaterThan(20);

    // 2D edits are reflected without saving: move the EV-1 by 3 steps and change the resistor value.
    const ev = before.parts.find((p: any) => p.type === 'ev1');
    const pos0 = (await page.evaluate(() => (window as any).__elecvocadCircuits.ws.view3d.partPositions()))[ev.id];
    await page.evaluate((id) => {
      const c = (window as any).__elecvocadCircuits;
      c.store.run('move', (d: any) => ({ ...d, parts: d.parts.map((p: any) => (p.id === id ? { ...p, x: p.x + 3 } : p)) }));
    }, ev.id);
    const pos1 = (await page.evaluate(() => (window as any).__elecvocadCircuits.ws.view3d.partPositions()))[ev.id];
    expect(pos1[0] - pos0[0]).toBeCloseTo(3 * 2.54, 3);

    // Selection is kept and drawn in 3D.
    await page.evaluate((id) => (window as any).__elecvocadCircuits.store.select({ parts: [id], wires: [] }), ev.id);
    expect((await stats(page)).selected).toBe(1);

    // Camera presets and fit.
    for (const id of ['cx3d-top', 'cx3d-front', 'cx3d-iso', 'cx3d-fit']) await page.getByTestId(id).click();

    // Shortcut V back to 2D: same document, same selection; second switch to 3D is fast.
    await page.locator('[data-testid=cx-3d-canvas]').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('v');
    await expect(page.getByTestId('cx-canvas')).toBeVisible();
    await expect(page.getByTestId('circuit-view-2d')).toHaveAttribute('aria-checked', 'true');
    expect((await doc(page)).parts.length).toBe(before.parts.length);
    expect(await page.evaluate(() => (window as any).__elecvocadCircuits.store.sel.parts)).toEqual([ev.id]);
    const t1 = Date.now();
    await page.keyboard.press('v');
    await expect(page.getByTestId('cx-3d-canvas')).toBeVisible();
    const secondMs = Date.now() - t1;
    expect(secondMs).toBeLessThan(1000);
    test.info().annotations.push({ type: 'toggle-ms', description: `first ${firstMs} ms (chunk load), second ${secondMs} ms` });
    // Reopening a project (store.load of the ProjectFile «circuit» key) regenerates the 3D from the document.
    const saved = await doc(page);
    await page.evaluate(() => (window as any).__elecvocadCircuits.store.load({ v: 1, parts: [], wires: [] }));
    expect((await stats(page)).parts).toBe(0);
    await page.evaluate((d) => (window as any).__elecvocadCircuits.store.load(d), saved);
    expect((await stats(page)).parts).toBe(saved.parts.length);
    expect((await stats(page)).wires).toBe(saved.wires.length);
    expect(errors).toEqual([]);
  });

  test('con la simulación en marcha el LED L de la EV-1 parpadea en 3D; captura y comprobación visual', async ({ page }) => {
    await openBlink(page);
    await page.getByTestId('circuit-view-3d').click();
    await expect(page.getByTestId('cx-3d-canvas')).toBeVisible();
    await page.getByTestId('cx-start').click();
    await expect.poll(async () => (await stats(page)).l13, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await stats(page)).l13, { timeout: 15_000 }).toBe(0);
    await expect.poll(async () => (await stats(page)).l13, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(1500);
    const st = await stats(page);
    test.info().annotations.push({ type: 'sim-fps', description: `${st.fps} fps (swiftshader), ${st.calls} draw calls, ${st.triangles} triangles` });
    expect(st.fps).toBeGreaterThan(5);
    await page.getByTestId('cx-3d').screenshot({ path: resolve(RELEASE, 'B1-3d.png') });

    // Visual check: the 3D canvas is not blank and shows the PCB and the breadboard colours.
    const vis = await page.evaluate(() => {
      const src = document.querySelector<HTMLCanvasElement>('[data-testid=cx-3d-canvas]')!;
      const c = document.createElement('canvas');
      c.width = 320; c.height = Math.round((320 * src.height) / src.width);
      const g = c.getContext('2d')!;
      g.drawImage(src, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const css = getComputedStyle(document.documentElement);
      const rgb = (v: string) => { const x = document.createElement('div'); x.style.color = v; document.body.append(x); const m = getComputedStyle(x).color.match(/\d+/g)!.map(Number); x.remove(); return m; };
      const pcb = rgb(css.getPropertyValue('--cx-board-pcb').trim());
      const bb = rgb(css.getPropertyValue('--cx-breadboard-body').trim());
      const hue = (r: number, g2: number, b: number) => { const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b); if (mx === mn) return -1; const dd = mx - mn; const h = mx === r ? ((g2 - b) / dd) % 6 : mx === g2 ? (b - r) / dd + 2 : (r - g2) / dd + 4; return (h * 60 + 360) % 360; };
      const target = hue(pcb[0], pcb[1], pcb[2]);
      const colours = new Set<number>();
      let pcbLike = 0, bright = 0;
      for (let i = 0; i < d.length; i += 4) {
        colours.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4));
        const h = hue(d[i], d[i + 1], d[i + 2]);
        if (h >= 0 && Math.abs(h - target) < 25 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 8) pcbLike++;
        if (Math.abs(d[i] - bb[0]) + Math.abs(d[i + 1] - bb[1]) + Math.abs(d[i + 2] - bb[2]) < 90) bright++;
      }
      const n = d.length / 4;
      return { colours: colours.size, pcb: pcbLike / n, bb: bright / n };
    });
    test.info().annotations.push({ type: 'visual', description: JSON.stringify(vis) });
    expect(vis.colours).toBeGreaterThan(30);
    expect(vis.pcb).toBeGreaterThan(0.01);
    expect(vis.bb).toBeGreaterThan(0.01);
    await page.getByTestId('cx-start').click();
    await expect.poll(async () => (await stats(page)).l13).toBe(0);
  });
});
test.describe('circuitos 3D B2 (C3D-US-03.1/03.2, zoom)', () => {
  test('Parpadeo: el LED externo brilla en 3D con la simulación y se apaga al detener; la resistencia lleva sus bandas', async ({ page }) => {
    await openBlink(page);
    await page.getByTestId('circuit-view-3d').click();
    await expect(page.getByTestId('cx-3d-canvas')).toBeVisible();
    const d = await doc(page);
    const led = d.parts.find((p: any) => p.type === 'led');
    const res = d.parts.find((p: any) => p.type === 'resistor');
    let v = await visuals(page);
    expect(v[led.id].state).toBe('off');
    expect(v[res.id].bands).toEqual(['red', 'red', 'brown', 'gold']);
    await page.getByTestId('cx-start').click();
    await expect.poll(async () => (await visuals(page))[led.id].state, { timeout: 15_000 }).toBe('on');
    v = await visuals(page);
    expect(v[led.id].emissive).toBeGreaterThan(0.15);
    await expect.poll(async () => (await visuals(page))[led.id].state, { timeout: 15_000 }).toBe('off');
    await expect.poll(async () => (await visuals(page))[led.id].state, { timeout: 15_000 }).toBe('on');
    await page.getByTestId('cx3d-top').click();
    await page.getByTestId('cx-3d').screenshot({ path: resolve(RELEASE, 'B2-3d-led-encendido.png') });
    await page.getByTestId('cx3d-iso').click();
    for (let i = 0; i < 4; i++) await page.getByTestId('cx-zoom-in').click();
    await expect.poll(async () => (await visuals(page))[led.id].state, { timeout: 15_000 }).toBe('on');
    await page.getByTestId('cx-3d').screenshot({ path: resolve(RELEASE, 'B2-3d-detalle.png') });
    await page.getByTestId('cx-start').click();
    expect((await visuals(page))[led.id].state).toBe('off');
    // The resistor value follows the 2D editor: 10 kΩ = brown-black-orange-gold.
    await page.evaluate((id) => (window as any).__elecvocadCircuits.store.run('val', (dd: any) => ({ ...dd, parts: dd.parts.map((p: any) => (p.id === id ? { ...p, props: { ...p.props, ohms: 10000 } } : p)) })), res.id);
    expect((await visuals(page))[res.id].bands).toEqual(['brown', 'black', 'orange', 'gold']);
  });

  test('en 3D los botones −/+ y el porcentaje de la barra inferior actúan sobre la cámara 3D, no sobre el 2D', async ({ page }) => {
    await openBlink(page);
    const zoom2d = await page.getByTestId('cx-zoom').textContent();
    await page.getByTestId('circuit-view-3d').click();
    await expect(page.getByTestId('cx-3d-canvas')).toBeVisible();
    await page.getByTestId('cx3d-fit').click();
    await expect.poll(async () => (await stats(page)).zoomPct).toBeGreaterThan(80);
    const z0 = (await stats(page)).zoomPct;
    await page.getByTestId('cx-zoom-in').click();
    const z1 = (await stats(page)).zoomPct;
    expect(z1).toBeGreaterThan(z0);
    await expect(page.getByTestId('cx-zoom')).toContainText(`${z1} %`);
    await page.getByTestId('cx-zoom-out').click();
    await page.getByTestId('cx-zoom-out').click();
    const z2 = (await stats(page)).zoomPct;
    expect(z2).toBeLessThan(z0);
    await expect(page.getByTestId('cx-zoom')).toContainText(`${z2} %`);
    // wheel zoom also updates the percentage
    const box = (await page.getByTestId('cx-3d-canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => (await stats(page)).zoomPct).toBeGreaterThan(z2);
    const zw = (await stats(page)).zoomPct;
    await expect(page.getByTestId('cx-zoom')).toContainText(`${zw} %`);
    // back in 2D the 2D zoom is untouched
    await page.getByTestId('circuit-view-2d').click();
    await expect(page.getByTestId('cx-zoom')).toHaveText(zoom2d!);
  });
});
void hook;

async function openExample3d(page: Page, id: string) {
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await page.evaluate((e) => { const c = (window as any).__elecvocadCircuits; c.ws.stopSim(); c.store.load({ v: 1, parts: [], wires: [] }); c.ws.insertExample(e); c.ws.fit(); }, id);
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d-canvas')).toBeVisible();
  return doc(page);
}

test.describe('circuitos 3D B3 (C3D-US-03.3 a 03.6)', () => {
  test('Pulsador: el capuchón se hunde al pulsarlo con el ratón en 3D y el LED se enciende; al soltar vuelve', async ({ page }) => {
    const d = await openExample3d(page, 'button');
    const btn = d.parts.find((p: any) => p.type === 'button');
    const led = d.parts.find((p: any) => p.type === 'led');
    expect((await visuals(page))[btn.id].pressed).toBe(false);
    await page.getByTestId('cx-start').click();
    await expect.poll(async () => (await visuals(page))[led.id].state, { timeout: 15_000 }).toBe('off');
    await page.getByTestId('cx3d-top').click();
    await page.getByTestId('cx-zoom-in').click(); await page.getByTestId('cx-zoom-in').click();
    const pt = await page.evaluate((id) => (window as any).__elecvocadCircuits.ws.view3d.partScreen(id), btn.id);
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    await expect.poll(async () => (await visuals(page))[btn.id].pressed, { timeout: 10_000 }).toBe(true);
    await expect.poll(async () => (await visuals(page))[led.id].state, { timeout: 10_000 }).toBe('on');
    await page.mouse.up();
    await expect.poll(async () => (await visuals(page))[btn.id].pressed, { timeout: 10_000 }).toBe(false);
    await expect.poll(async () => (await visuals(page))[led.id].state, { timeout: 10_000 }).toBe('off');
    await page.getByTestId('cx-start').click();
  });

  test('Potenciómetro: el mando gira con el valor (0 % tope antihorario, 100 % tope horario)', async ({ page }) => {
    const d = await openExample3d(page, 'pot');
    const pot = d.parts.find((p: any) => p.type === 'pot');
    expect((await visuals(page))[pot.id].degrees).toBe(0);
    await page.getByTestId('cx-start').click();
    for (const [pos, deg] of [[0, -135], [1, 135], [0.25, -67.5]] as const) {
      await page.evaluate(([id, v]) => (window as any).__elecvocadCircuits.engine().setLive(id, 'pos', v), [pot.id, pos]);
      await expect.poll(async () => (await visuals(page))[pot.id].degrees, { timeout: 10_000 }).toBeCloseTo(deg, 5);
    }
    await page.getByTestId('cx-start').click();
    await expect.poll(async () => (await visuals(page))[pot.id].degrees).toBe(0);
  });

  test('Servo: el brazo sigue el ángulo de la simulación; captura', async ({ page }) => {
    const d = await openExample3d(page, 'servo');
    const sv = d.parts.find((p: any) => p.type === 'servo');
    await page.getByTestId('cx-start').click();
    const seen = new Set<number>();
    await expect.poll(async () => { const a = (await visuals(page))[sv.id].angle; seen.add(Math.round(a / 10)); return seen.size; }, { timeout: 40_000, intervals: [250] }).toBeGreaterThan(3);
    const sim = await page.evaluate((id) => (window as any).__elecvocadCircuits.ws.lastView?.parts.get(id)?.angle, sv.id);
    const vis = (await visuals(page))[sv.id].angle;
    expect(Math.abs(vis - sim)).toBeLessThan(30); // same frame source, sampled a moment apart
    await page.getByTestId('cx3d-iso').click();
    await page.getByTestId('cx-3d').screenshot({ path: resolve(RELEASE, 'B3-3d-servo.png') });
    await page.getByTestId('cx-start').click();
    await expect.poll(async () => (await visuals(page))[sv.id].angle).toBe(90);
  });

  test('todos los ejemplos se ven en 3D sin errores y con una malla por pieza; captura del panorama', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const ids = ['led', 'series', 'blink', 'traffic', 'button', 'pot', 'servo', 'melody'];
    for (const id of ids) {
      const d = await openExample3d(page, id);
      await expect.poll(async () => (await stats(page)).parts).toBe(d.parts.length);
      expect((await stats(page)).wires).toBe(d.wires.length);
      await page.getByTestId('circuit-view-2d').click();
    }
    const d = await openExample3d(page, 'button');
    await page.getByTestId('cx3d-iso').click();
    await page.getByTestId('cx-3d').screenshot({ path: resolve(RELEASE, 'B3-3d-pulsador.png') });
    expect(d.parts.length).toBeGreaterThan(2);
    expect(errors).toEqual([]);
  });
});

test('«Nuevo» del editor 3D vuelve a Circuito con el ejemplo Parpadeo listo (C3D-US-06.1/06.2)', async ({ page }) => {
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-3d').click();
  await expect(page.getByTestId('viewport-canvas')).toBeVisible();
  await page.getByTestId('btn-new').click();
  await expect(page.getByTestId('circuits')).toBeVisible();
  expect((await doc(page)).parts.some((p: any) => p.type === 'ev1')).toBe(true);
  await page.getByTestId('cx-start').click();
  await expect(page.getByTestId('cx-sim-state')).toContainText(/Simulando|Simulating/);
  await page.getByTestId('cx-start').click();
});

test.describe('Generar caja de la EV-1 (C3D-US-05)', () => {
  const topology = (p: number[]) => {
    const ids = new Map<string, number>(); const edges = new Map<string, number>(); let vol = 0;
    const id = (i: number) => { const k = `${Math.round(p[i * 3] * 1e4)},${Math.round(p[i * 3 + 1] * 1e4)},${Math.round(p[i * 3 + 2] * 1e4)}`; let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v; };
    for (let t = 0; t < p.length / 9; t++) {
      const v = [id(t * 3), id(t * 3 + 1), id(t * 3 + 2)];
      for (let e = 0; e < 3; e++) { const k = `${v[e]}>${v[(e + 1) % 3]}`; edges.set(k, (edges.get(k) ?? 0) + 1); }
      const [a, b, c] = [0, 1, 2].map((j) => p.slice(t * 9 + j * 3, t * 9 + j * 3 + 3));
      vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    let bad = 0;
    for (const [k, c] of edges) { const [a, b] = k.split('>'); if (c !== 1 || edges.get(`${b}>${a}`) !== 1) bad++; }
    return { bad, vol };
  };
  const stlTriangles = (buf: Buffer) => { const n = buf.readUInt32LE(80); const out: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) out.push(buf.readFloatLE(84 + i * 50 + 12 + j * 4)); return { n, out }; };

  test('el diálogo se abre desde Cajas / accesorios, la tapa viene sin marcar, los parámetros se reflejan rápido y el STL se descarga con su nombre y es estanco', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openBlink(page);
    await page.evaluate(() => { const i = document.querySelector<HTMLInputElement>('[data-testid=project-name]'); if (i) { i.value = 'Mi Caja Ñandú'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await expect(page.getByTestId('part-gencase')).toBeEnabled();
    await page.getByTestId('part-gencase').click();
    await expect(page.getByTestId('case-dialog')).toBeVisible();
    await expect(page.getByTestId('case-canvas')).toBeVisible();
    await expect(page.getByTestId('case-lid')).not.toBeChecked();
    const info = page.getByTestId('case-info');
    await expect(info).toHaveAttribute('data-outer', '73.58x22.00x58.34'.replace('22.00', '22.00'));
    await expect(info).toHaveAttribute('data-lid', 'false');
    // parameter change: wall 3 mm → outer 75.58 × 60.34, reflected in ≤ 300 ms
    const t0 = Date.now();
    await page.getByTestId('case-wall').fill('3');
    await expect(info).toHaveAttribute('data-outer', /^75\.58x/);
    const ms = Number(await info.getAttribute('data-ms'));
    test.info().annotations.push({ type: 'param-change', description: `${ms} ms generation, ${Date.now() - t0} ms round trip` });
    expect(ms).toBeLessThanOrEqual(300);
    await page.getByTestId('case-wall').fill('2');
    await expect(info).toHaveAttribute('data-outer', /^73\.58x/);
    await page.getByTestId('case-dialog').screenshot({ path: resolve(RELEASE, 'B4-caja-vista-previa.png') });

    // Export without lid: one file, binary STL, manifold.
    let dl = page.waitForEvent('download');
    await page.getByTestId('case-export').click();
    let file = await dl;
    expect(file.suggestedFilename()).toBe('elecvocad-mi-caja-nandu-ev1-caja.stl');
    const buf = readFileSync((await file.path())!);
    const { n, out } = stlTriangles(buf);
    expect(buf.length).toBe(84 + n * 50);
    const t = topology(out);
    expect(t.bad).toBe(0);
    expect(t.vol).toBeGreaterThan(5000);
    expect(buf.subarray(0, 80).toString('latin1').toLowerCase()).not.toContain('arduino');

    // With the lid: two files.
    await page.getByTestId('case-lid').check();
    await expect(info).toHaveAttribute('data-lid', 'true');
    const names: string[] = [];
    page.on('download', (d) => names.push(d.suggestedFilename()));
    await page.getByTestId('case-export').click();
    await expect.poll(() => names.length, { timeout: 5000 }).toBe(2);
    expect(names.sort()).toEqual(['elecvocad-mi-caja-nandu-ev1-caja.stl', 'elecvocad-mi-caja-nandu-ev1-tapa.stl']);
    await page.getByTestId('case-close').click();
    await expect(page.getByTestId('case-dialog')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('la holgura vale 0,5 mm por defecto, es editable entre 0,2 y 1,0 mm, y los valores fuera de rango se ajustan al límite', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await openBlink(page);
    await page.getByTestId('part-gencase').click();
    const clear = page.getByTestId('case-clearance');
    const info = page.getByTestId('case-info');
    await expect(clear).toHaveValue('0.5');
    await expect(clear).toHaveAttribute('min', '0.2');
    await expect(clear).toHaveAttribute('max', '1');
    await expect(info).toHaveAttribute('data-outer', /^73\.58x/);

    // Limits: 0.2 → outer 72.98 × 57.74; 1.0 → outer 74.58 × 59.34 (wall 2.0).
    await clear.fill('0.2');
    await expect(info).toHaveAttribute('data-outer', '72.98x22.00x57.74');
    await clear.fill('1');
    await expect(info).toHaveAttribute('data-outer', '74.58x22.00x59.34');
    await clear.press('Tab');
    await expect(clear).toHaveValue('1');

    // Out of range: 1.5 and 3 → 1.0; 0.05 and -1 → 0.2. The field shows the value actually used.
    for (const [typed, shown, outer] of [['1.5', '1', '74.58x22.00x59.34'], ['3', '1', '74.58x22.00x59.34'], ['0.05', '0.2', '72.98x22.00x57.74'], ['-1', '0.2', '72.98x22.00x57.74']] as const) {
      await clear.fill(typed);
      await clear.press('Tab');
      await expect(clear).toHaveValue(shown);
      await expect(info).toHaveAttribute('data-outer', outer);
    }

    // Export at 1.0 mm: binary STL, closed and correctly sized.
    await clear.fill('1');
    const dl = page.waitForEvent('download');
    await page.getByTestId('case-export').click();
    const buf = readFileSync((await (await dl).path())!);
    const { n, out } = stlTriangles(buf);
    expect(buf.length).toBe(84 + n * 50);
    const t = topology(out);
    expect(t.bad).toBe(0);
    expect(t.vol).toBeGreaterThan(5000);
    const xs = out.filter((_, i) => i % 3 === 0), ys = out.filter((_, i) => i % 3 === 1); // STL frame: Z up
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(74.58, 2);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(59.34, 2);
    await page.getByTestId('case-close').click();
    expect(errors).toEqual([]);
  });
});
