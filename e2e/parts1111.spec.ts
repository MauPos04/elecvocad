import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

/** v1.11.1: breadboard drawings with volume and real-part detail (own procedural designs, theme colours). */
const OUT = process.env.SCREENSHOT_DIR_CIRCUITS ?? resolve(process.cwd(), '../screenshots-qa-circuits');
mkdirSync(OUT, { recursive: true });

async function openCircuits(page: Page, scheme: 'light' | 'dark' = 'light') {
  await page.addInitScript((s) => { try { localStorage.setItem('elecvocad:scheme', s); } catch { /* */ } }, scheme);
  await openApp(page);
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.getByTestId('mode-circuit').click();
  await expect(page.getByTestId('circuits')).toBeVisible();
}
/** Every catalogue part except the boards and the subcircuit block, laid out in rows without overlap. */
async function loadGallery(page: Page) {
  return page.evaluate(async () => {
    const url = '/src/circuits/catalog.ts'; // served by the dev server
    const cat: any = await import(/* @vite-ignore */ url);
    const skip = new Set(['breadboard_full', 'breadboard_half', 'ev1', 'subckt']);
    const parts: any[] = [];
    let x = 0, y = 0, rowH = 0, i = 0;
    for (const t of Object.keys(cat.CATALOG).filter((k) => !skip.has(k))) {
      const part: any = { id: `q${i++}`, type: t, x: 0, y: 0, rot: 0, props: { ...cat.CATALOG[t].defaults } };
      const [x0, y0, x1, y1] = cat.bodyOf(part);
      if (x + (x1 - x0) > 70) { x = 0; y += rowH + 3; rowH = 0; }
      part.x = Math.round(x - x0 + 1); part.y = Math.round(y - y0 + 1);
      x += x1 - x0 + 3; rowH = Math.max(rowH, y1 - y0 + 1);
      parts.push(part);
    }
    parts.push({ id: 'cer', type: 'capacitor', x: 0, y: y + rowH + 6, rot: 0, props: { farads: 100e-9, vmax: 50 } });
    (window as any).__elecvocadCircuits.store.load({ v: 1, parts, wires: [] });
    return parts.length;
  });
}

test('F2-US-PARTS-1111 every part has volume shading that never blocks the pointer; the shared gradients follow the theme', async ({ page }) => {
  await openCircuits(page);
  const n = await loadGallery(page);
  await page.getByTestId('cx-fit').click();
  const r = await page.evaluate(() => {
    const defs = ['x', 'y', 'dome', 'flat'].map((k) => document.querySelectorAll(`[data-testid=cx-canvas] defs #cx-sh-${k} stop`).length);
    const parts = [...document.querySelectorAll<SVGGElement>('[data-testid=cx-canvas] .cx-part')];
    const unshaded = parts.filter((g) => !g.querySelector('[data-shade]')).map((g) => g.dataset.type);
    const blocking = parts.flatMap((g) => [...g.querySelectorAll('[data-shade]')].filter((o) => o.getAttribute('pointer-events') !== 'none' || o.classList.contains('cx-body')).map(() => g.dataset.type));
    // The centre of every body still hits its own part (the overlays let the pointer through).
    const missed = parts.filter((g) => {
      const b = g.querySelector('.cx-body:not([pointer-events=none])')!.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return !hit || !g.contains(hit) || !!hit.closest('[data-shade]');
    }).map((g) => g.dataset.type);
    return { defs, count: parts.length, unshaded, blocking, missed };
  });
  expect(r.count).toBe(n);
  expect(r.defs.every((k) => k >= 3), JSON.stringify(r.defs)).toBe(true);
  expect(r.unshaded).toEqual([]);
  expect(r.blocking).toEqual([]);
  expect(r.missed).toEqual([]);
  await page.screenshot({ path: resolve(OUT, 'parts1111-gallery-light.png') });
  // Night scheme: the canvas is redrawn and the gradients rebuilt, once each.
  await page.getByTestId('cx-scheme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  const again = await page.evaluate(() => ['x', 'y', 'dome', 'flat'].map((k) => document.querySelectorAll(`[data-testid=cx-canvas] defs #cx-sh-${k}`).length));
  expect(again).toEqual([1, 1, 1, 1]);
  await page.screenshot({ path: resolve(OUT, 'parts1111-gallery-night.png') });
});

test('F2-US-PARTS-1111 real-part detail: ceramic code, electrolytic stripe on the − lead, carbon-film bands, LED flange flat, DIP legs', async ({ page }) => {
  await openCircuits(page);
  await page.evaluate(() => (window as any).__elecvocadCircuits.store.load({ v: 1, wires: [], parts: [
    { id: 'c1', type: 'capacitor', x: 0, y: 0, rot: 0, props: { farads: 100e-9, vmax: 50 } },
    { id: 'c2', type: 'capacitor', x: 6, y: 0, rot: 0, props: { farads: 470e-6, vmax: 16 } },
    { id: 'r1', type: 'resistor', x: 14, y: 0, rot: 0, props: { ohms: 4700 } },
    { id: 'l1', type: 'led', x: 20, y: 0, rot: 0, props: { color: 'red' } },
    { id: 'u1', type: 'timer555', x: 0, y: 8, rot: 0, props: {} },
  ] }));
  await page.getByTestId('cx-fit').click();
  const r = await page.evaluate(() => {
    const part = (id: string) => document.querySelector<SVGGElement>(`[data-part=${id}]`)!;
    const texts = (id: string) => [...part(id).querySelectorAll('text')].map((t) => t.textContent);
    const c2 = part('c2'), body = c2.querySelector<SVGRectElement>('rect.cx-body')!;
    const bx = Number(body.getAttribute('x')), bw = Number(body.getAttribute('width'));
    const stripe = [...c2.querySelectorAll('rect')].find((e) => e !== body && Number(e.getAttribute('height')) === Number(body.getAttribute('height')) && !e.hasAttribute('data-shade'))!;
    const minus = c2.querySelectorAll('rect[height="0.07"]').length;
    const r1Bands = [...part('r1').querySelectorAll('rect')].filter((e) => !e.hasAttribute('data-shade')).length;
    const legs = part('u1').querySelectorAll('rect[height="0.26"]').length;
    const pins555 = part('u1').querySelectorAll('.cx-pin').length;
    const dome = part('l1').querySelector('path.cx-body')!.getAttribute('d')!;
    return { cer: texts('c1'), elec: texts('c2'), stripeX: Number(stripe.getAttribute('x')), mid: bx + bw / 2, minus, r1Bands, legs, pins555, dome };
  });
  expect(r.cer).toContain('104');
  expect(r.elec.some((t) => /470/.test(t ?? '') && /16/.test(t ?? ''))).toBe(true);
  expect(r.stripeX, 'the stripe marks the − lead (right)').toBeGreaterThan(r.mid);
  expect(r.minus).toBeGreaterThanOrEqual(3);
  expect(r.r1Bands, '4-band code').toBe(4);
  expect(r.legs).toBe(r.pins555);
  // Base flange wider on the anode side than on the flat (cathode) side.
  const xs = [...r.dome.matchAll(/-?\d+(?:\.\d+)?(?=,)/g)].map((m) => Number(m[0]));
  expect(0.5 - Math.min(...xs)).toBeGreaterThan(Math.max(...xs) - 0.5);
  await page.screenshot({ path: resolve(OUT, 'parts1111-detail.png') });
});
