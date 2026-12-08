import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { createParser } from '@tracespace/parser';
import { openApp } from './helpers';

/** v1.5.0: basic PCB editor (footprints, placement, tracks on two layers, DRC, Gerber and Excellon export). */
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
type Pad = { ref: string; num: number; X: number; Y: number; net: number };
const doc = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc);
const pads = (page: Page) => page.evaluate(() => (window as any).__elecvocadCircuits.ws.pcb.board.pads.map((p: any) => ({ ref: p.ref, num: p.num, X: p.X, Y: p.Y, net: p.net }))) as Promise<Pad[]>;
const pcbScreen = (page: Page, x: number, y: number) => page.evaluate(([a, b]) => (window as any).__elecvocadCircuits.ws.pcb.toScreen(a, b), [x, y]) as Promise<{ x: number; y: number }>;
async function clickPcb(page: Page, x: number, y: number) { const p = await pcbScreen(page, x, y); await page.mouse.click(p.x, p.y); }
const svg = (page: Page) => page.getByTestId('pcb-svg');

/** Files of a store-only ZIP (read here from the local headers, independently of the app's writer). */
function unzip(buf: Buffer): Map<string, string> {
  const out = new Map<string, string>();
  let o = 0;
  while (buf.readUInt32LE(o) === 0x04034b50) {
    expect(buf.readUInt16LE(o + 8), 'stored, not compressed').toBe(0);
    const size = buf.readUInt32LE(o + 18), nl = buf.readUInt16LE(o + 26), xl = buf.readUInt16LE(o + 28);
    const name = buf.toString('utf8', o + 30, o + 30 + nl);
    out.set(name, buf.toString('utf8', o + 30 + nl + xl, o + 30 + nl + xl + size));
    o += 30 + nl + xl + size;
  }
  return out;
}
function parse(text: string) { const p = createParser(); p.feed(text); return p.results(); }

test('F2-US-32.1/32.5/32.6: PCB example opens in the PCB view, DRC clean, Gerber ZIP reads back; light and night', async ({ page }) => {
  await openCircuits(page);
  await page.getByTestId('example-pcb').click();
  await expect(page.getByTestId('circuit-view-pcb')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('cx-pcb')).toBeVisible();
  await expect(svg(page)).toHaveAttribute('data-footprints', '3');
  await expect(svg(page)).toHaveAttribute('data-unrouted', '0');
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
  await expect(page.getByTestId('pcb-drc-state')).toHaveText('DRC sin errores.');
  await expect(page.getByTestId('pcb-note')).toContainText('ningún fabricante');
  await expect(page.locator('[data-testid=pcb-fp]')).toHaveCount(3);
  await expect(page.locator('[data-testid=pcb-track]')).toHaveCount(3);
  await shot(page, 'p01-pcb-ejemplo-claro');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('pcb-export').click()]);
  expect(dl.suggestedFilename()).toMatch(/-gerber\.zip$/);
  const files = unzip(readFileSync((await dl.path())!));
  expect([...files.keys()].map((n) => n.replace(/^.*?-(?=[A-Z][a-z]*_|PTH)/, ''))).toEqual(['F_Cu.gbr', 'B_Cu.gbr', 'F_Mask.gbr', 'B_Mask.gbr', 'F_Silkscreen.gbr', 'Edge_Cuts.gbr', 'PTH.drl']);
  const get = (suffix: string) => [...files].find(([n]) => n.endsWith(suffix))![1];
  for (const layer of ['F_Cu.gbr', 'B_Cu.gbr', 'F_Mask.gbr', 'B_Mask.gbr']) {
    const t = parse(get(layer));
    expect(t.filetype).toBe('gerber');
    expect(t.done).toBe(true);
    expect(t.children.filter((n: any) => n.type === 'graphic' && n.graphic === 'shape'), layer).toHaveLength(6);
  }
  const fcu = parse(get('F_Cu.gbr'));
  expect(fcu.children.filter((n: any) => n.type === 'graphic' && n.graphic === 'segment')).toHaveLength(2);
  const drill = parse(get('PTH.drl'));
  expect(drill.filetype).toBe('drill');
  expect(drill.children.filter((n: any) => n.type === 'graphic')).toHaveLength(6);
  expect(get('F_Cu.gbr')).toContain('not verified by a board maker');

  await page.getByTestId('cx-scheme-dark').click();
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
  await shot(page, 'p02-pcb-ejemplo-noche');
});

test('F2-US-32.3/32.4: place, rotate, route on two layers, undo, delete; saved with the project', async ({ page }) => {
  await openCircuits(page);
  await page.getByTestId('example-blink').click();
  await page.getByTestId('circuit-view-pcb').click();
  await expect(page.getByTestId('cx-pcb')).toBeVisible();
  // LED, resistor and the J1 header for the two EV-1 nets (D13 and GND).
  await expect(svg(page)).toHaveAttribute('data-footprints', '3');
  await expect(svg(page)).toHaveAttribute('data-unrouted', '3');
  await expect(page.getByTestId('pcb-summary')).toContainText('3 huellas');
  expect((await doc(page)).pcb).toBeUndefined();

  // Drag R1 by 5 mm: the position snaps to the 1.27 mm grid and is stored (undoable).
  const r1 = (await pads(page)).find((p) => p.ref === 'R1' && p.num === 1)!;
  const from = await pcbScreen(page, r1.X + 2, r1.Y);
  const to = await pcbScreen(page, r1.X + 7, r1.Y + 5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  const key = (await doc(page)).parts.find((p: any) => p.type === 'resistor').id;
  const placed = (await doc(page)).pcb.place[key];
  for (const v of [placed.x, placed.y]) expect(Math.abs(v / 1.27 - Math.round(v / 1.27))).toBeLessThan(1e-6);
  const r1b = (await pads(page)).find((p) => p.ref === 'R1' && p.num === 1)!;
  expect(r1b.X).toBeCloseTo(r1.X + 5.08, 3);
  expect(r1b.Y).toBeCloseTo(r1.Y + 5.08, 3);
  await page.keyboard.press('r');
  await expect.poll(async () => (await doc(page)).pcb.place[key].rot).toBe(90);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await doc(page)).pcb.place[key].rot).toBe(0);

  // Route J1.1 → its partner pad on the top layer: one ratsnest line fewer.
  const ps = await pads(page);
  const j1 = ps.find((p) => p.ref === 'J1' && p.num === 1)!;
  const mate = ps.find((p) => p.net === j1.net && p.ref !== 'J1')!;
  await page.keyboard.press('t');
  await expect(svg(page)).toHaveAttribute('data-tool', 'route');
  await clickPcb(page, j1.X, j1.Y);
  await clickPcb(page, mate.X, mate.Y);
  await expect(svg(page)).toHaveAttribute('data-unrouted', '2');
  let tracks = (await doc(page)).pcb.tracks;
  expect(tracks).toHaveLength(1);
  expect(tracks[0].layer).toBe('F');
  expect(tracks[0].w).toBe(0.5);
  expect(tracks[0].pts[0]).toEqual([j1.X, j1.Y]);
  expect(tracks[0].pts.at(-1)).toEqual([mate.X, mate.Y]);

  // A second track on the bottom layer, 1 mm wide, ended with a double-click on the grid: a dangling end for the DRC.
  await page.keyboard.press('l');
  await expect(svg(page)).toHaveAttribute('data-layer', 'B');
  await page.getByTestId('pcb-width').selectOption('1');
  const j2 = ps.find((p) => p.ref === 'J1' && p.num === 2)!;
  await clickPcb(page, j2.X, j2.Y);
  const end = await pcbScreen(page, j2.X, j2.Y + 6.35);
  await page.mouse.dblclick(end.x, end.y);
  tracks = (await doc(page)).pcb.tracks;
  expect(tracks).toHaveLength(2);
  expect(tracks[1]).toMatchObject({ layer: 'B', w: 1 });
  await expect(page.locator('[data-testid=pcb-drc-list] li[data-kind=dangling]')).toHaveCount(1);
  await shot(page, 'p03-pcb-ruteo');

  // Select it and delete it; the dangling error goes.
  await page.keyboard.press('s');
  await clickPcb(page, j2.X, j2.Y + 4);
  await expect(page.getByTestId('pcb-delete')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await doc(page)).pcb.tracks.length).toBe(1);
  await expect(page.locator('[data-testid=pcb-drc-list] li[data-kind=dangling]')).toHaveCount(0);

  // Board size from the side panel; out-of-range sizes are refused.
  await page.getByTestId('pcb-board-w').fill('70');
  await page.getByTestId('pcb-board-w').press('Enter');
  await expect.poll(async () => (await doc(page)).pcb.w).toBe(70);
  await page.getByTestId('pcb-board-h').fill('5');
  await page.getByTestId('pcb-board-h').press('Enter');
  await expect(page.getByTestId('cx-toast')).toContainText('entre 10 y 300');
  expect((await doc(page)).pcb.h).toBe(40);

  // Saved with the project and reopened in the PCB view.
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await expect.poll(async () => (await doc(page)).pcb?.tracks.length).toBe(1);
  expect((await doc(page)).pcb.w).toBe(70);
  await expect(page.getByTestId('cx-pcb')).toBeVisible();
  await expect(svg(page)).toHaveAttribute('data-unrouted', '2');
});

test('F2-US-32.7: PCB view in English and at night; a short is reported; the view redraws within a frame', async ({ page }) => {
  await openCircuits(page, 'dark');
  await page.getByTestId('cx-lang').selectOption('en');
  await page.getByTestId('example-pcb').click();
  await expect(page.getByTestId('circuit-view-pcb')).toHaveText('PCB');
  await expect(page.getByTestId('pcb-drc')).toHaveText('Check rules (DRC)');
  await expect(page.getByTestId('pcb-drc-state')).toHaveText('DRC: no errors.');
  await expect(page.getByTestId('pcb-export')).toHaveText('Export Gerber and drill files (.zip)');
  await expect(page.getByTestId('pcb-note')).toContainText('no board maker');
  // Redraw time of the example (board, connectivity, DRC and SVG).
  const ms = await page.evaluate(() => { const v = (window as any).__elecvocadCircuits.ws.pcb; const t: number[] = []; for (let i = 0; i < 20; i++) { v.render(); t.push(v.lastRenderMs); } return t.sort((a, b) => a - b)[10]; });
  console.log(`PCB example redraw (median of 20): ${ms.toFixed(2)} ms`);
  expect(ms).toBeLessThan(16);
  // A top track from D1.1 to R1.2 joins two nets: short.
  const ps = await pads(page);
  const d1 = ps.find((p) => p.ref === 'D1' && p.num === 1)!, r12 = ps.find((p) => p.ref === 'R1' && p.num === 2)!;
  await page.getByTestId('pcb-tool-route').click();
  await clickPcb(page, d1.X, d1.Y);
  await clickPcb(page, d1.X, d1.Y - 3.81);
  await clickPcb(page, r12.X, d1.Y - 3.81);
  await clickPcb(page, r12.X, r12.Y);
  await expect(page.locator('[data-testid=pcb-drc-list] li[data-kind=short]').first()).toContainText('Short circuit');
  await shot(page, 'p04-pcb-noche-en-corto');
  await page.keyboard.press('Control+z');
  await expect(svg(page)).toHaveAttribute('data-drc', '0');
});
