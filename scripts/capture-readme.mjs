#!/usr/bin/env node
/** README screenshots at 1280x800, Chromium headless, default theme: docs/img/circuits.png (Blink running, first-run experience), multimeter.png, blocks.png, editor.png (3D enclosure view). Run: node scripts/capture-readme.mjs */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { resolve } from 'node:path';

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
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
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
