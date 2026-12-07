import { test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openApp, SHOTS } from './helpers';

/**
 * Contact-shadow performance (design v2, P0). Opt-in: PERF=1 npx playwright test perf.
 * Results are written to SHOTS/perf-shadows.json and copied into docs/PERFORMANCE.md by hand.
 */
test.skip(!process.env.PERF, 'set PERF=1 to run the performance measurement');
test.setTimeout(600_000);

test('contact shadows: frame time with N shapes, shadows on vs off', async ({ page }) => {
  const w = Number(process.env.PERF_W ?? 1440);
  const hgt = Number(process.env.PERF_H ?? 900);
  await page.setViewportSize({ width: w, height: hgt });
  await openApp(page);
  const canvas = await page.evaluate(() => { const c = (window as any).__elecvocad.viewport.renderer.domElement as HTMLCanvasElement; return [c.width, c.height]; });
  const rows: unknown[] = [];
  const sizes = (process.env.PERF_SIZES ?? '0,25,50,75,100,150,200').split(',').map(Number);
  for (const n of sizes) {
    const r = await page.evaluate(async (count) => {
      const E = (window as any).__elecvocad;
      const types = ['box', 'cylinder', 'sphere', 'cone', 'torus', 'pyramid', 'tube', 'star'];
      E.store.run('perf', (d: any) => {
        let doc = { ...d, objects: [], settings: { ...d.settings, planeSize: 300 } };
        for (let i = 0; i < count; i++) {
          const x = (i % 15) * 18 - 126; const y = Math.floor(i / 15) * 18 - 126;
          doc = E.ops.addPrimitive(doc, types[i % types.length], { position: [x, y, 0] }).doc;
          const id = doc.objects[doc.objects.length - 1].id;
          doc = E.ops.setTransform(doc, id, { scale: [12, 12, 12] });
        }
        return doc;
      });
      E.store.select([]);
      E.viewport.viewHome();
      await new Promise((res) => setTimeout(res, 300));
      E.viewport.setShadowPref('on');
      const onOrbit = E.viewport.benchmark(60, false);
      const onEdit = E.viewport.benchmark(60, true);
      E.viewport.setShadowPref('off');
      const off = E.viewport.benchmark(60);
      E.viewport.setShadowPref('auto');
      // rAF loop FPS while orbiting continuously (shadows forced on), capped by vsync at ~60.
      E.viewport.setShadowPref('on');
      const fps = await new Promise<number>((res) => {
        let frames = 0; const t0 = performance.now();
        const step = () => { E.viewport.orbitBy(3, 0); frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(step); else res(frames / ((performance.now() - t0) / 1000)); };
        requestAnimationFrame(step);
      });
      E.viewport.setShadowPref('auto');
      return { shapes: count, onOrbit, onEdit, off, rafFpsShadowsOn: Math.round(fps * 10) / 10 };
    }, n);
    rows.push(r);
    console.log(JSON.stringify(r));
  }
  writeFileSync(resolve(SHOTS, `perf-shadows-${w}x${hgt}.json`), JSON.stringify({ when: new Date().toISOString(), viewport: [w, hgt], canvas, ua: await page.evaluate(() => navigator.userAgent), renderer: await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2') as WebGL2RenderingContext; const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }), rows }, null, 2));
});
