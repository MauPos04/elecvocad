import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.8.0: analyses, SPICE netlists, subcircuits and hierarchical sheets, bill of materials (F2-US-39 … F2-US-43). */
const OUT = process.env.SCREENSHOT_DIR_CIRCUITS ?? resolve(process.cwd(), '../screenshots-qa-circuits');
mkdirSync(OUT, { recursive: true });
async function shot(page: Page, name: string) {
  await page.waitForTimeout(300);
  const path = resolve(OUT, `${name}.png`);
  await page.screenshot({ path });
  expect(statSync(path).size, `${name} is not blank`).toBeGreaterThan(20_000);
}
async function openCircuits(page: Page) {
  await page.addInitScript(() => { try { localStorage.setItem('elecvocad:scheme', 'light'); } catch { /* */ } });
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
const download = async (page: Page, testid: string) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testid).click()]);
  return { name: dl.suggestedFilename(), text: readFileSync((await dl.path())!, 'utf8') };
};
const RC_FC = 1 / (2 * Math.PI * 1000 * 100e-9);

test('F2-US-39: Bode of the RC filter (corner at 1/(2πRC)), DC sweep of the LED, parameter family; CSV and SVG; light, night, English; timing', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'bode');
  await page.getByTestId('cx-analysis').click();
  await expect(page.getByTestId('analysis-dialog')).toBeVisible();
  await page.getByTestId('analysis-kind-ac').click();
  const t0 = Date.now();
  await page.getByTestId('analysis-run').click();
  await expect(page.getByTestId('analysis-plot-mag')).toBeVisible();
  const tAc = Date.now() - t0;
  await expect(page.getByTestId('analysis-plot-phase')).toBeVisible();
  const fc = Number(await page.getByTestId('analysis-fc').getAttribute('data-hz'));
  expect(Math.abs(fc / RC_FC - 1)).toBeLessThan(0.02);
  const csv = await download(page, 'analysis-csv');
  expect(csv.name).toMatch(/-ac\.csv$/);
  expect(csv.text.split('\n')[0]).toMatch(/^f \(Hz\),.+\(dB\),.+\(°\)$/);
  const svg = await download(page, 'analysis-svg');
  expect(svg.text.startsWith('<?xml')).toBe(true);
  const svgTag = /<svg[^>]*>/.exec(svg.text)![0];
  expect(svgTag.match(/\sxmlns="/g)).toHaveLength(1);
  expect(await page.evaluate((t) => new DOMParser().parseFromString(t, 'image/svg+xml').getElementsByTagName('parsererror').length, svg.text)).toBe(0);
  await shot(page, 'n01-bode-claro');
  await page.getByTestId('analysis-close').click();
  await page.getByTestId('cx-scheme-dark').click();
  await page.getByTestId('cx-analysis').click();
  await page.getByTestId('analysis-run').click();
  await expect(page.getByTestId('analysis-plot-mag')).toBeVisible();
  await shot(page, 'n02-bode-noche');
  await page.getByTestId('analysis-close').click();
  await page.getByTestId('cx-scheme-light').click();

  await example(page, 'ivsweep');
  await page.getByTestId('cx-analysis').click();
  await page.getByTestId('analysis-kind-dc').click();
  await page.getByTestId('an-target').selectOption({ index: (await page.getByTestId('an-target').locator('option').allTextContents()).findIndex((t) => /tensión|voltage/i.test(t)) });
  await page.getByTestId('an-from').fill('0');
  await page.getByTestId('an-to').fill('5');
  await page.getByTestId('an-steps').fill('26');
  const t1 = Date.now();
  await page.getByTestId('analysis-run').click();
  await expect(page.getByTestId('analysis-plot-a')).toBeVisible();
  const tDc = Date.now() - t1;
  await expect(page.getByTestId('analysis-plot-v')).toBeVisible();
  const rows = (await page.getByTestId('analysis-dialog').getAttribute('data-result'))!.trim().split('\n');
  expect(rows).toHaveLength(27);
  const lastI = Number(rows.at(-1)!.split(',')[1]);
  expect(lastI).toBeGreaterThan(0.010);
  expect(lastI).toBeLessThan(0.016);
  await shot(page, 'n03-barrido-dc-led');
  await page.getByTestId('analysis-kind-ac').click();
  await page.getByTestId('analysis-run').click();
  await expect(page.getByTestId('analysis-error')).toBeVisible();
  await page.getByTestId('analysis-close').click();

  await example(page, 'bode');
  await page.getByTestId('cx-analysis').click();
  await page.getByTestId('analysis-kind-param').click();
  await page.getByTestId('an-target').selectOption({ index: 0 });
  await page.getByTestId('an-from').fill('500');
  await page.getByTestId('an-to').fill('2000');
  await page.getByTestId('an-psteps').fill('3');
  await page.getByTestId('analysis-run').click();
  await expect(page.getByTestId('analysis-plot-mag')).toHaveAttribute('data-series', '3');
  await shot(page, 'n04-familia-parametro');
  await page.getByTestId('analysis-close').click();

  await page.getByTestId('cx-lang').selectOption('en');
  await page.getByTestId('cx-analysis').click();
  await expect(page.getByTestId('analysis-dialog')).toContainText('Bode (AC)');
  await expect(page.getByTestId('analysis-dialog')).toContainText('Parameter');
  await page.getByTestId('analysis-close').click();
  await page.getByTestId('cx-lang').selectOption('es');
  await expect(page.getByTestId('console-error')).toHaveCount(0);
  console.log(`analysis timing: Bode ${tAc} ms, DC sweep ${tDc} ms`);
});

test('F2-US-40: SPICE export downloads a netlist; import adds the parts, lists what it skipped and undoes in one step', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'ivsweep');
  await page.getByTestId('cx-export').click();
  const net = await download(page, 'cx-export-spice');
  expect(net.name).toMatch(/\.cir$/);
  expect(net.text).toMatch(/^V1 N\d+ 0 DC 5$/m);
  expect(net.text).toContain('.model DLED_RED');
  expect(net.text.trim().endsWith('.end')).toBe(true);

  await page.evaluate(() => { (window as any).__elecvocadCircuits.store.load({ v: 1, parts: [], wires: [] }); });
  await page.getByTestId('cx-export').click();
  await page.getByTestId('spice-input').setInputFiles({ name: 'filtro.cir', mimeType: 'text/plain', buffer: Buffer.from([
    'filtro paso bajo', 'V1 in 0 DC 0 AC 1 SIN(0 1 1k)', 'R1 in out 1k', 'C1 out 0 100n', 'R2 out 0 10meg ; voltmeter', 'K1 L1 L2 0.5', '.end',
  ].join('\n')) });
  const dlg = page.getByTestId('spice-dialog');
  await expect(dlg).toBeVisible();
  await expect(dlg).toHaveAttribute('data-parts', '4');
  await expect(dlg).toHaveAttribute('data-skipped', '1');
  await expect(page.getByTestId('spice-skipped')).toContainText('6: K1');
  await shot(page, 'n05-importar-spice');
  await page.getByTestId('spice-ok').click();
  const types = await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.map((p: any) => p.type).sort());
  expect(types).toEqual(['capacitor', 'funcgen', 'resistor', 'voltmeter']);
  await page.getByTestId('cx-analysis').click();
  await page.getByTestId('analysis-kind-ac').click();
  await page.getByTestId('analysis-run').click();
  expect(Math.abs(Number(await page.getByTestId('analysis-fc').getAttribute('data-hz')) / RC_FC - 1)).toBeLessThan(0.02);
  await page.getByTestId('analysis-close').click();
  await page.getByTestId('cx-undo').click();
  await expect.poll(() => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.length)).toBe(0);
});

test('F2-US-41: enter and leave a block sheet, every copy follows; simulation, schematic, 3D and PCB', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'subckt');
  await expect(page.locator('[data-type=subckt]')).toHaveCount(2);
  await shot(page, 'n06-subcircuitos-claro');
  await page.getByTestId('cx-scheme-dark').click();
  await shot(page, 'n07-subcircuitos-noche');
  await page.getByTestId('cx-scheme-light').click();

  // Simulate: the voltmeter on the second stage reads a voltage (the sine is averaged to about 0).
  await page.getByTestId('cx-start').click();
  await expect.poll(async () => (await page.locator('[data-type=voltmeter]').first().getAttribute('data-reading')) ?? '', { timeout: 10_000 }).not.toBe('');
  await page.getByTestId('cx-start').click();

  // Enter the sheet of the first copy, rename OUT to Y and change the resistor: both copies follow; one undo step outside.
  await select(page, 'subckt');
  await page.getByTestId('sub-enter').click();
  await expect(page.getByTestId('sheet-bar')).toBeVisible();
  await expect(page.getByTestId('sheet-crumb-0')).toHaveText('RC');
  await expect(page.locator('[data-type=port]')).toHaveCount(3);
  await shot(page, 'n08-hoja-rc');
  await page.evaluate(() => { const c = (window as any).__elecvocadCircuits; c.store.select({ parts: [c.store.doc.parts.find((p: any) => p.type === 'port' && p.props.name === 'OUT').id], wires: [] }); });
  await page.getByTestId('port-name').fill('Y');
  await page.getByTestId('port-name').press('Enter');
  await page.getByTestId('sheet-exit').click();
  await expect(page.getByTestId('sheet-bar')).toBeHidden();
  const ports = await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.filter((p: any) => p.type === 'subckt').map((p: any) => p.props.ports));
  expect(ports).toEqual(['IN,Y,GND', 'IN,Y,GND']);
  await page.getByTestId('cx-undo').click();
  await expect.poll(() => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.filter((p: any) => p.type === 'subckt').map((p: any) => p.props.ports))).toEqual(['IN,OUT,GND', 'IN,OUT,GND']);

  // Schematic, 3D and PCB views: blocks drawn, parts inside blocks on the board.
  await page.getByTestId('circuit-view-sch').click();
  await expect(page.getByTestId('cx-sch-svg')).toBeVisible();
  await expect(page.locator('.cx-sym[data-type=subckt]')).toHaveCount(2);
  await shot(page, 'n09-subcircuitos-esquema');
  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.waitForTimeout(800);
  await shot(page, 'n10-subcircuitos-3d');
  await page.getByTestId('circuit-view-pcb').click();
  await expect(page.getByTestId('pcb-svg')).toHaveAttribute('data-footprints', '4');
  await page.getByTestId('circuit-view-2d').click();

  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-41: blocks saved with the project and in the library; a block made from a selection behaves like its parts', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'subckt');
  // Save to the library, reload: the project keeps its blocks and the library offers the block.
  await select(page, 'subckt');
  await page.getByTestId('sub-lib-save').click();
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true && !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect.poll(() => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.subckts?.length ?? 0)).toBe(1);
  await page.evaluate(() => { (window as any).__elecvocadCircuits.store.load({ v: 1, parts: [], wires: [] }); });
  await page.getByTestId('cx-library').click();
  await expect(page.getByTestId('lib-dialog')).toBeVisible();
  await page.locator('[data-testid^=lib-insert-]').first().click();
  await expect(page.locator('[data-type=subckt]')).toHaveCount(1);

  // A block made from a selection: the bode filter's R and C with three ports.
  await example(page, 'bode');
  await page.evaluate(() => {
    const c = (window as any).__elecvocadCircuits, d = c.store.doc;
    const r = d.parts.find((p: any) => p.type === 'resistor'), cap = d.parts.find((p: any) => p.type === 'capacitor');
    const port = (id: string, name: string, x: number, y: number) => ({ id, type: 'port', x, y, rot: 0, props: { name } });
    const ports = [port('pa', 'IN', r.x, r.y), port('pb', 'OUT', cap.x, cap.y), port('pc', 'GND', cap.x, cap.y + 2)];
    c.store.run('ports', (x: any) => ({ ...x, parts: [...x.parts, ...ports] }));
    c.store.select({ parts: [r.id, cap.id, 'pa', 'pb', 'pc'], wires: [] });
  });
  await page.getByTestId('sel-make-subckt').click();
  await expect(page.locator('[data-type=subckt]')).toHaveCount(1);
  await expect(page.locator('[data-type=resistor]')).toHaveCount(0);
  await page.getByTestId('cx-analysis').click();
  await page.getByTestId('analysis-kind-ac').click();
  await page.getByTestId('analysis-run').click();
  expect(Math.abs(Number(await page.getByTestId('analysis-fc').getAttribute('data-hz')) / RC_FC - 1)).toBeLessThan(0.02);
  await page.getByTestId('analysis-close').click();
  await expect(page.getByTestId('console-error')).toHaveCount(0);
});

test('F2-US-42: configurable bill of materials: references and packages, grouping, CSV with the chosen columns', async ({ page }) => {
  await openCircuits(page);
  await example(page, 'subckt');
  await page.getByTestId('cx-export').click();
  await page.getByTestId('cx-bom').click();
  const dlg = page.getByTestId('bom-dialog');
  await expect(dlg).toBeVisible();
  await expect(page.getByTestId('bom-row')).toHaveCount(2);
  await page.getByTestId('bom-col-ref').check();
  await page.getByTestId('bom-col-package').check();
  await expect(page.locator('[data-testid=bom-row] td[data-col=ref]').first()).toHaveText(/^[CR]1 [CR]2$/);
  await page.getByTestId('bom-instruments').check();
  await expect(page.getByTestId('bom-row')).toHaveCount(4);
  await page.getByTestId('bom-group').uncheck();
  await expect(page.getByTestId('bom-row')).toHaveCount(6);
  await shot(page, 'n11-lista-materiales');
  const csv = await download(page, 'bom-csv');
  expect(csv.text.split('\n')[0]).toBe('Referencia,Nombre,Cantidad,Componente,Valor,Encapsulado');
  await page.keyboard.press('Escape');
  await page.getByTestId('cx-export').click();
  const again = await download(page, 'cx-export-csv');
  expect(again.text.split('\n')[0]).toBe('Referencia,Nombre,Cantidad,Componente,Valor,Encapsulado');
});
