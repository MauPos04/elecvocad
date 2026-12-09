import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.10.0: advanced PCB (vias, pours, keep-outs, teardrops, holes, SMD and bottom parts, autorouter, 3D, fabrication files). */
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
const pcbScreen = (page: Page, x: number, y: number) => page.evaluate(([a, b]) => (window as any).__elecvocadCircuits.ws.pcb.toScreen(a, b), [x, y]) as Promise<{ x: number; y: number }>;
async function clickPcb(page: Page, x: number, y: number) { const p = await pcbScreen(page, x, y); await page.mouse.click(p.x, p.y); }
const svg = (page: Page) => page.getByTestId('pcb-svg');
const download = async (page: Page, testid: string) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testid).click()]);
  return { name: dl.suggestedFilename(), bytes: readFileSync((await dl.path())!) };
};

test('F2-US-45/47/49: the advanced example opens routed and DRC clean, with pour, keep-out, teardrops, holes, SMD and a bottom part; light', async ({ page }) => {
  await openCircuits(page);
  await page.getByTestId('example-pcbsmd').click();
  await expect(page.getByTestId('cx-pcb')).toBeVisible();
  await expect(svg(page)).toHaveAttribute('data-footprints', '8');
  await expect(svg(page)).toHaveAttribute('data-unrouted', '0');
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
  await expect(svg(page)).toHaveAttribute('data-pours', '1');
  await expect(svg(page)).toHaveAttribute('data-keepouts', '1');
  await expect(svg(page)).toHaveAttribute('data-holes', '4');
  await expect(svg(page)).toHaveAttribute('data-bottom', '1');
  await expect(svg(page)).toHaveAttribute('data-smd', '6');
  expect(Number(await svg(page).getAttribute('data-vias'))).toBeGreaterThan(0);
  expect(Number(await svg(page).getAttribute('data-teardrops'))).toBeGreaterThan(4);
  await expect(page.locator('[data-testid=pcb-pour]')).toHaveCount(1);
  await expect(page.getByTestId('pcb-drc-state')).toHaveText('DRC sin errores.');
  await expect(page.getByTestId('pcb-teardrops')).toBeChecked();
  await expect(page.getByTestId('pcb-holes')).toBeChecked();
  await shot(page, 'p10-01-pcb-avanzada-claro');
  // The bottom-side part: select it, its side is shown; flip it to the top and back (B), each one undo step.
  const r3 = await page.evaluate(() => (window as any).__elecvocadCircuits.ws.pcb.board.fps.find((f: any) => f.ref === 'R3'));
  // Click on its first pad (a via of the autorouter may sit between the pads).
  const c = await pcbScreen(page, r3.pads[0].X, r3.pads[0].Y);
  await page.mouse.click(c.x, c.y);
  await expect(page.getByTestId('pcb-side')).toContainText('Inferior');
  await page.keyboard.press('b');
  await expect(svg(page)).toHaveAttribute('data-bottom', '0');
  await page.keyboard.press('Control+z');
  await expect(svg(page)).toHaveAttribute('data-bottom', '1');
  // Teardrops off and on.
  await page.getByTestId('pcb-teardrops').uncheck();
  await expect(svg(page)).toHaveAttribute('data-teardrops', '0');
  await page.keyboard.press('Control+z');
  expect(Number(await svg(page).getAttribute('data-teardrops'))).toBeGreaterThan(4);
  // The bottom layer in front: the ground pour and the mirrored part.
  await page.getByTestId('pcb-layer-B').click();
  await expect(svg(page)).toHaveAttribute('data-layer', 'B');
  await shot(page, 'p10-04-pcb-capa-inferior');
});

test('F2-US-48: the autorouter routes what is left in one undo step', async ({ page }) => {
  await openCircuits(page);
  await page.getByTestId('example-pcb').click();
  await expect(svg(page)).toHaveAttribute('data-unrouted', '0');
  await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; c.store.run('clear', (d: any) => ({ ...d, pcb: { ...d.pcb, tracks: [] } })); });
  await expect(svg(page)).toHaveAttribute('data-unrouted', '3');
  await page.getByTestId('pcb-autoroute').click();
  await expect(page.getByTestId('cx-toast')).toContainText('3 conexiones trazadas, 0 sin trazar');
  await expect(svg(page)).toHaveAttribute('data-unrouted', '0');
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
  await expect(page.getByTestId('pcb-autoroute')).toBeDisabled();
  await page.keyboard.press('Control+z');
  await expect(svg(page)).toHaveAttribute('data-unrouted', '3');
});

test('F2-US-44/45/46: via tool, layer change with a via while routing, pour and keep-out tools; night', async ({ page }) => {
  await openCircuits(page, 'dark');
  await page.getByTestId('example-pcb').click();
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
  // Via tool: one click, one via (it dangles: DRC says so).
  await page.getByTestId('pcb-tool-via').click();
  await clickPcb(page, 5.08, 19.05);
  await expect(svg(page)).toHaveAttribute('data-vias', '1');
  await expect(page.locator('[data-testid=pcb-drc-list] li[data-kind=dangling]')).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(svg(page)).toHaveAttribute('data-vias', '0');
  // Route: top track from a free point, L in the middle drops a via and goes on on the bottom.
  await page.getByTestId('pcb-tool-route').click();
  await clickPcb(page, 3.81, 3.81);
  await clickPcb(page, 6.35, 3.81);
  await page.keyboard.press('l');
  await expect(svg(page)).toHaveAttribute('data-vias', '1');
  await clickPcb(page, 6.35, 1.27);
  await page.keyboard.press('Enter');
  const d = await doc(page);
  expect(d.pcb.tracks.slice(-2).map((t: any) => t.layer)).toEqual(['F', 'B']);
  expect(d.pcb.vias[0]).toMatchObject({ x: 6.35, y: 3.81 });
  // Pour: two corners on the bottom layer, net chosen from the list.
  await page.getByTestId('pcb-layer-B').click();
  await page.getByTestId('pcb-tool-pour').click();
  await expect(page.getByTestId('pcb-routing')).toContainText('dos esquinas');
  await clickPcb(page, 1.27, 12.7);
  await clickPcb(page, 32.385, 20.955);
  await expect(svg(page)).toHaveAttribute('data-pours', '1');
  await expect(page.getByTestId('pcb-pour-net')).toBeVisible();
  // Keep-out over the resistor's top track: the DRC reports it.
  await page.getByTestId('pcb-tool-keepout').click();
  await clickPcb(page, 13.97, 4.445);
  await clickPcb(page, 16.51, 8.255);
  await expect(svg(page)).toHaveAttribute('data-keepouts', '1');
  await expect(page.locator('[data-testid=pcb-drc-list] li[data-kind=keepout]').first()).toContainText('zona prohibida');
  await shot(page, 'p10-02-pcb-herramientas-noche');
  // Delete the selected keep-out with the key.
  await page.keyboard.press('Delete');
  await expect(svg(page)).toHaveAttribute('data-keepouts', '0');
});

test('F2-US-49: the mount choice turns a resistor and the 555 into SMD footprints; the BOM package follows', async ({ page }) => {
  await openCircuits(page);
  await page.getByTestId('example-timer555').click();
  await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; const p = c.store.doc.parts.find((x: any) => x.type === 'timer555'); c.store.select({ parts: [p.id], wires: [] }); });
  await expect(page.getByTestId('mount-select')).toBeVisible();
  await page.getByTestId('mount-select').selectOption('soic');
  await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; const p = c.store.doc.parts.find((x: any) => x.type === 'resistor'); c.store.select({ parts: [p.id], wires: [] }); });
  await page.getByTestId('mount-select').selectOption('1206');
  await page.getByTestId('circuit-view-pcb').click();
  const names = await page.evaluate(() => (window as any).__elecvocadCircuits.ws.pcb.board.fps.map((f: any) => f.fp.name));
  expect(names).toContain('SOIC-8');
  expect(names.some((n: string) => n.startsWith('1206'))).toBe(true);
  await expect(page.locator('[data-smd="1"]').first()).toBeAttached();
});

test('F2-US-51: 3D board view with one body per part; English', async ({ page }) => {
  await openCircuits(page);
  await page.getByTestId('cx-lang').selectOption('en');
  await page.getByTestId('example-pcbsmd').click();
  await expect(page.getByTestId('pcb-view-3d')).toHaveText('3D');
  await expect(page.getByTestId('pcb-autoroute')).toHaveText('Autoroute what is left');
  await page.getByTestId('pcb-view-3d').click();
  await expect(page.getByTestId('pcb-3d')).toBeVisible();
  await expect(page.getByTestId('pcb-3d')).toHaveAttribute('data-bodies', '8');
  await expect(page.getByTestId('pcb-3d')).toHaveAttribute('data-holes', /\d+/);
  await expect(svg(page)).toBeHidden();
  // The canvas shows the board: more than one colour in the middle of the view.
  const colours = await page.evaluate(() => {
    const c = document.querySelector('[data-testid=pcb-3d-canvas]') as HTMLCanvasElement;
    const x = document.createElement('canvas'); x.width = 64; x.height = 64;
    const g = x.getContext('2d')!; g.drawImage(c, c.width / 4, c.height / 4, c.width / 2, c.height / 2, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data; const s = new Set<string>();
    for (let i = 0; i < d.length; i += 4) s.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    return s.size;
  });
  expect(colours).toBeGreaterThan(20);
  const ms = await page.evaluate(() => (window as any).__elecvocadCircuits.ws.pcb['view3d'].lastBuildMs);
  console.log(`3D board build (example): ${ms.toFixed(1)} ms`);
  await shot(page, 'p10-03-pcb-3d-en');
  await page.getByTestId('pcb-view-2d').click();
  await expect(svg(page)).toBeVisible();
});

test('F2-US-50/51: pick-and-place, IPC-D-356 and the enclosure STL download; saved with the project', async ({ page }) => {
  await openCircuits(page);
  await page.getByTestId('example-pcbsmd').click();
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
  const pos = await download(page, 'pcb-export-pos');
  expect(pos.name).toMatch(/-pos\.csv$/);
  const lines = pos.bytes.toString('utf8').trim().split('\n');
  expect(lines[0]).toBe('Designator,Value,Package,Mid X (mm),Mid Y (mm),Rotation,Layer,Mount');
  expect(lines).toHaveLength(9);
  expect(lines.some((l) => l.startsWith('R3,') && l.includes(',Bottom,SMD'))).toBe(true);
  const ipc = await download(page, 'pcb-export-ipc');
  expect(ipc.name).toMatch(/\.ipc$/);
  const rec = ipc.bytes.toString('utf8').split('\n').filter((l) => /^3[12]7/.test(l));
  expect(rec.length).toBeGreaterThan(20);
  expect(rec.every((l) => l.length === 80)).toBe(true);
  const box = await download(page, 'pcb-export-box');
  expect(box.name).toMatch(/-caja\.stl$/);
  // Binary STL: 80-byte header, triangle count, 50 bytes per triangle.
  const n = box.bytes.readUInt32LE(80);
  expect(n).toBeGreaterThan(100);
  expect(box.bytes.length).toBe(84 + 50 * n);
  // The Gerber ZIP now carries paste, bottom silkscreen and the NPTH drill.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('pcb-export').click()]);
  const zip = readFileSync((await dl.path())!).toString('latin1');
  for (const f of ['F_Paste.gbr', 'B_Paste.gbr', 'B_Silkscreen.gbr', 'NPTH.drl']) expect(zip).toContain(f);
  // Saved and reopened.
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await expect.poll(async () => (await doc(page)).pcb?.pours?.length).toBe(1);
  await expect(page.getByTestId('cx-pcb')).toBeVisible();
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
});
