#!/usr/bin/env node
/**
 * Smoke test of a *production* build served by `vite preview` (optionally under a sub-path, as on GitHub Pages).
 * Usage: SMOKE_URL=http://localhost:4173/elecvocad/ node scripts/smoke-preview.mjs
 * Checks: no failed same-origin requests, no CSP violations or page errors, CSG WebAssembly, UI fonts,
 * Blockly media and the circuit simulator load; test hooks are not exposed.
 */
import { chromium } from 'playwright';

const url = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const origin = new URL(url).origin;
const failures = [];
const seen = [];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') failures.push(`console: ${m.text()}`); });
page.on('response', (r) => {
  if (!r.url().startsWith(origin)) return;
  seen.push(r.url());
  if (r.status() >= 400) failures.push(`HTTP ${r.status()} ${r.url()}`);
});
page.on('requestfailed', (r) => failures.push(`request failed: ${r.url()} ${r.failure()?.errorText ?? ''}`));
await page.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', (e) => {
    (window).__cspViolations = [...((window).__cspViolations ?? []), `${e.violatedDirective} ${e.blockedURI}`];
  });
});

await page.goto(url, { waitUntil: 'networkidle' });
// The app opens in Circuit mode, so the 3D canvas is attached but hidden until the mode switch.
await page.getByTestId('viewport-canvas').waitFor({ state: 'attached', timeout: 30_000 });
const hooks = await page.evaluate(() => ({ app: '__elecvocad' in window, cx: '__elecvocadCircuits' in window }));
if (hooks.app || hooks.cx) failures.push(`test hooks exposed in production: ${JSON.stringify(hooks)}`);

// CSG WebAssembly is fetched at start-up.
await page.waitForTimeout(1500);
if (!seen.some((u) => /\.wasm$/.test(u))) failures.push('manifold .wasm was not fetched');

// UI fonts.
const fonts = await page.evaluate(async () => { await document.fonts.ready; return { inter: document.fonts.check('600 14px Inter'), mono: document.fonts.check('14px "IBM Plex Mono"') }; });
if (!fonts.inter) failures.push('Inter font not loaded');
if (!seen.some((u) => /\.woff2$/.test(u))) failures.push('no woff2 font fetched');

// Circuits: example, blocks editor (lazy chunk + media) and the simulator.
await page.getByTestId('mode-circuit').click();
await page.getByTestId('circuits').waitFor();
// The first run starts Blink by itself; stop it so the code mode can be changed, then start again below.
if ((await page.getByTestId('cx-start').textContent())?.includes('■')) await page.getByTestId('cx-start').click();
await page.getByTestId('example-blink').click();
await page.getByTestId('cx-code-toggle').click();
page.on('dialog', (d) => void d.accept());
await page.getByTestId('code-mode-blocksText').click();
await page.locator('.cx-blocks .blocklyMainBackground').waitFor({ timeout: 30_000 });
await page.waitForTimeout(800);
if (!seen.some((u) => u.includes('/vendor/blockly-media/'))) failures.push('Blockly media not fetched from vendor/blockly-media/');
await page.getByTestId('cx-start').click();
await page.waitForTimeout(1500);
const simState = await page.getByTestId('cx-sim-state').textContent().catch(() => '');
const csp = await page.evaluate(() => (window).__cspViolations ?? []);
for (const v of csp) failures.push(`CSP violation: ${v}`);
const meta = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
if (/unsafe-eval'/.test(meta.replace("'wasm-unsafe-eval'", ''))) failures.push('production CSP still allows unsafe-eval');

await browser.close();
console.log(JSON.stringify({ url, requests: seen.length, wasm: seen.filter((u) => u.endsWith('.wasm')).map((u) => new URL(u).pathname), fonts, simState, csp: meta }, null, 2));
if (failures.length) { console.error('SMOKE FAILED:\n' + failures.join('\n')); process.exit(1); }
console.log('SMOKE OK');
