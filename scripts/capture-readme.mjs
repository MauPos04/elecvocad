#!/usr/bin/env node
/** README screenshots (docs/img/editor.png, docs/img/circuits.png) at 1280x800, Chromium headless, default theme. Run: node scripts/capture-readme.mjs */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const PORT = Number(process.env.SHOT_PORT ?? 5195);
const OUT_3D = resolve(ROOT, 'docs/img/editor.png');
const OUT_CX = resolve(ROOT, 'docs/img/circuits.png');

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

await page.evaluate(() => {
  const { store, ops } = window.__elecvocad;
  const scene = [
    ['box', [-60, -40, 0]],
    ['cylinder', [-30, -40, 0]],
    ['sphere', [0, -40, 0]],
    ['cone', [30, -40, 0]],
    ['pyramid', [60, -40, 0]],
    ['wedge', [-60, 0, 0]],
    ['roof', [-30, 0, 0]],
    ['torus', [5, 0, 0]],
    ['tube', [40, 0, 0]],
    ['star', [-50, 45, 0]],
    ['heart', [-20, 45, 0]],
    ['gear', [15, 45, 0]],
    ['text', [50, 45, 0]],
    ['halfsphere', [80, -10, 0]],
  ];
  store.run('readme-scene', (doc) => {
    for (const [type, position] of scene) {
      const r = ops.addPrimitive(doc, type, { position });
      doc = r.doc;
    }
    return doc;
  });
  store.select([]);
});
await page.waitForTimeout(3000); // let catalogue thumbnails render
await page.keyboard.press('f');
await page.waitForTimeout(400);
await page.screenshot({ path: OUT_3D });
console.log('wrote', OUT_3D);

await page.getByTestId('mode-circuit').click();
await page.waitForSelector('[data-testid=circuits]', { state: 'visible' });
await page.getByTestId('example-blink').click();
await page.waitForTimeout(200);
await page.evaluate(() => window.__elecvocadCircuits?.ws?.fit?.());
await page.waitForTimeout(200);
const start = page.getByTestId('cx-start');
if (await start.count()) await start.click();
await page.waitForTimeout(800);
await page.screenshot({ path: OUT_CX });
console.log('wrote', OUT_CX);

await browser.close();
vite.kill('SIGTERM');
process.exit(0);
