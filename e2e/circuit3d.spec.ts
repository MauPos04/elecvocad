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
