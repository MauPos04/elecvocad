#!/usr/bin/env node
/**
 * README screenshots, Chromium headless, light scheme.
 * Default: the five README scenes in English and Spanish at 1440x900 and scale 2, saved as WebP (quality 0.85, encoded
 * by the browser itself, no extra dependency) in docs/img/readme/{en,es}/: oscilloscope (RLC ringing running beside
 * Blink on the EV-1 and the breadboard), circuit-3d (isometric 3D circuit view with the 555 blinker added), pcb-2d and
 * pcb-3d (the advanced SMD 555 example, routed, DRC clean), editor-3d (the shapes panel and the workbench example).
 * `--legacy`: the earlier Spanish set at 1280x800 in docs/img/ (circuits.png, multimeter.png, blocks.png, editor.png).
 * Run: node scripts/capture-readme.mjs [--legacy]. CHROMIUM_PATH picks a browser binary when Playwright's own is absent.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { resolve } from 'node:path';

const LEGACY = process.argv.includes('--legacy');

const ROOT = resolve(import.meta.dirname, '..');
const PORT = Number(process.env.SHOT_PORT ?? 5195);
const IMG = (n) => resolve(ROOT, `docs/img/${n}.png`);

// Run Vite's own entry point (not npx) so killing the child really stops the server.
const vite = spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort', '--bypass-lock'], {
  cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
});
vite.stdout.on('data', (b) => process.stdout.write(b));
vite.stderr.on('data', (b) => process.stderr.write(b));
const ready = new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('vite timeout')), 60_000);
  const tryOnce = async () => {
    try {
      const r = await fetch(`http://localhost:${PORT}/`);
      if (r.ok) { clearTimeout(t); res(); return; }
    } catch {}
    setTimeout(tryOnce, 200);
  };
  tryOnce();
  vite.on('exit', (c) => { clearTimeout(t); rej(new Error(`vite exited ${c}`)); });
});
await ready;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
if (!LEGACY) {
  for (const lang of ['en', 'es']) await readmeScenes(lang);
  await browser.close();
  vite.kill('SIGTERM');
  process.exit(0);
}
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__elecvocad?.ready === true);

// 1. First-run experience: the app opens in Circuit mode with Blink on the EV-1, already running. Shoot while the LED is on.
await page.waitForSelector('[data-testid=circuits]', { state: 'visible' });
const led = page.locator('[data-type=led]').first();
for (let i = 0; i < 40; i++) {
  if ((await led.getAttribute('data-state')) === 'on') {
    await page.screenshot({ path: IMG('circuits') });
    if ((await led.getAttribute('data-state')) === 'on') break;
  }
  await page.waitForTimeout(150);
}
console.log('wrote', IMG('circuits'));

// 2. Multimeter on the series example.
await page.getByTestId('cx-start').click(); // stop Blink
await page.getByTestId('example-series').click();
await page.getByTestId('cx-start').click();
await page.waitForFunction(() => { const m = document.querySelector('[data-type=multimeter]'); return m && Math.abs(Number(m.getAttribute('data-reading')) - 6) < 0.5; }, null, { timeout: 30000 });
await page.screenshot({ path: IMG('multimeter') });
console.log('wrote', IMG('multimeter'));
await page.getByTestId('cx-start').click();

// 3. Blocks editor.
page.on('dialog', (d) => void d.accept());
await page.getByTestId('example-blink').click();
await page.getByTestId('cx-code-toggle').click();
await page.getByTestId('code-mode-blocksText').click();
await page.waitForSelector('.cx-blocks .blocklyMainBackground', { state: 'visible' });
await page.waitForTimeout(800);
await page.screenshot({ path: IMG('blocks') });
console.log('wrote', IMG('blocks'));
await page.getByTestId('cx-code-toggle').click();

// 4. 3D view: an enclosure for the board (box with cylinder holes), no loose primitives.
await page.getByTestId('mode-3d').click();
await page.evaluate(() => {
  const { store, ops } = window.__elecvocad;
  store.run('readme-scene', (doc) => {
    let r = ops.addPrimitive(doc, 'box', { position: [0, 0, 0] });
    doc = ops.setTransform(r.doc, r.id, { scale: [70, 54, 22] });
    for (const x of [-22, 22]) {
      r = ops.addPrimitive(doc, 'cylinder', { position: [x, 0, 0], hole: true });
      doc = ops.setTransform(r.doc, r.id, { scale: [10, 10, 30] });
    }
    return doc;
  });
  store.select([]);
});
await page.waitForTimeout(2500);
await page.getByTestId('view-fit').click();
await page.waitForTimeout(400);
await page.screenshot({ path: IMG('editor') });
console.log('wrote', IMG('editor'));

await browser.close();
vite.kill('SIGTERM');
process.exit(0);

/** Encode a PNG screenshot as WebP in a blank page (Chromium's own encoder). */
async function saveWebp(png, path) {
  const p = await browser.newPage();
  const b64 = await p.evaluate(async (src) => {
    const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.85).split(',')[1];
  }, png.toString('base64'));
  writeFileSync(path, Buffer.from(b64, 'base64'));
  await p.close();
  console.log('wrote', path);
}

async function readmeScenes(lang) {
  const dir = resolve(ROOT, `docs/img/readme/${lang}`);
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((l) => { try { localStorage.setItem('elecvocad:scheme', 'light'); localStorage.setItem('elecvocad:lang', l); } catch {} }, lang);
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__elecvocad?.ready === true && !!window.__elecvocadCircuits?.ws);
  const shot = async (name) => {
    await page.mouse.move(1435, 895);
    await page.evaluate(() => document.querySelectorAll('.toast, .cx-toast').forEach((e) => e.remove()));
    await page.waitForTimeout(300);
    await saveWebp(await page.screenshot(), resolve(dir, `${name}.webp`));
  };
  const setRun = async (on) => {
    if ((await page.evaluate(() => window.__elecvocadCircuits.ws.running)) !== on) await page.getByTestId('cx-start').click();
    await page.waitForFunction((v) => window.__elecvocadCircuits.ws.running === v, on);
  };
  // 1. Oscilloscope: RLC ringing beside Blink on the EV-1 and the breadboard, running.
  await setRun(false);
  await page.evaluate(() => window.__elecvocadCircuits.store.load({ v: 1, parts: [], wires: [] }));
  await page.getByTestId('example-blink').click();
  await page.getByTestId('example-rlc').click();
  await page.getByTestId('cx-fit').click();
  await setRun(true);
  await page.waitForFunction(() => document.querySelector('[data-type=scope]')?.dataset.triggered === 'true', null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await shot('oscilloscope');
  await setRun(false);
  // 2. The same bench with the 555 blinker, in the isometric 3D circuit view.
  await page.getByTestId('example-timer555').click();
  await page.getByTestId('circuit-view-3d').click();
  await page.waitForTimeout(2500);
  await page.getByTestId('cx3d-iso').click();
  await page.getByTestId('cx3d-fit').click();
  await page.waitForTimeout(1000);
  await page.mouse.move(700, 500);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(150); }
  await page.waitForTimeout(2000);
  await shot('circuit-3d');
  await page.getByTestId('circuit-view-2d').click();
  // 3–4. The advanced SMD 555 board, routed and DRC clean, in 2D and 3D.
  await page.evaluate(() => window.__elecvocadCircuits.store.load({ v: 1, parts: [], wires: [] }));
  await page.getByTestId('example-pcbsmd').click();
  await page.getByTestId('circuit-view-pcb').click();
  await page.waitForTimeout(1500);
  const svg = page.getByTestId('pcb-svg');
  const [drc, unrouted] = [await svg.getAttribute('data-drc'), await svg.getAttribute('data-unrouted')];
  if (drc !== '0' || unrouted !== '0') throw new Error(`PCB example not clean: DRC ${drc}, unrouted ${unrouted}`);
  await shot('pcb-2d');
  await page.getByTestId('pcb-view-3d').click();
  await page.waitForTimeout(3000);
  await shot('pcb-3d');
  await page.getByTestId('circuit-view-2d').click();
  // 5. 3D editor: the shapes panel from the top and the workbench example, nothing selected.
  await page.getByTestId('mode-3d').click();
  await page.waitForTimeout(800);
  await page.getByTestId('example3d-workbench').click();
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.__elecvocad.store.select([]));
  await page.getByTestId('view-fit').click();
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollTop > 0 && e.closest('aside, .catalog, [data-testid*=catalog]')) e.scrollTop = 0; }));
  await page.waitForTimeout(1500);
  await shot('editor-3d');
  await ctx.close();
}
