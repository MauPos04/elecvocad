import { describe, expect, it } from 'vitest';
import { exportGeometry, objectGeometry } from '../../src/core/geometry';
import { meshVolume } from '../../src/core/geometry-utils';
import { csgEngine } from '../../src/core/csg';
import { addPrimitive, group, setDimensions, setHole } from '../../src/core/ops';
import { emptyDocument } from '../../src/core/types';

/**
 * Quick CSG performance smoke (CI). Opt-in so `npm test` stays fast: CSG_SMOKE=1 npm run perf:csg.
 * A 120 × 120 mm plate with a 6 × 6 grid of through-holes (37 operands) must group in well under
 * the generous budget (CSG_SMOKE_MS, default 15 s), with the robust engine and the expected volume.
 */
const run = process.env.CSG_SMOKE ? describe : describe.skip;
const BUDGET = Number(process.env.CSG_SMOKE_MS ?? 15_000);

run('CSG performance smoke', () => {
  it(`plate with 36 holes groups and exports within ${BUDGET} ms`, () => {
    expect(csgEngine()).toBe('manifold');
    let doc = emptyDocument();
    const plate = addPrimitive(doc, 'box'); doc = plate.doc;
    doc = setDimensions(doc, plate.id, { 0: 120, 1: 120, 2: 10 });
    const ids = [plate.id];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const c = addPrimitive(doc, 'cylinder', { position: [-50 + i * 20, -50 + j * 20, -1] }); doc = c.doc;
      doc = setDimensions(doc, c.id, { 0: 8, 1: 8, 2: 12 });
      ids.push(c.id);
    }
    doc = setHole(doc, ids.slice(1), true);
    const t0 = performance.now();
    const g = group(doc, ids);
    const geo = objectGeometry(g.doc.objects[0]);
    const exported = exportGeometry(g.doc.objects);
    const ms = performance.now() - t0;
    console.log(`[csg-smoke] 37 operands: ${ms.toFixed(0)} ms (budget ${BUDGET} ms), ${exported.getAttribute('position').count / 3} triangles`);
    const vol = meshVolume(geo);
    const holes = 36 * Math.PI * 16 * 10;
    expect(vol).toBeGreaterThan((144000 - holes) * 0.97);
    expect(vol).toBeLessThan((144000 - holes) * 1.03);
    expect(ms).toBeLessThan(BUDGET);
  });
});
