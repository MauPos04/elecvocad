/**
 * Physics lab (1.11.0, ADR 0021): F1-US-59 … F1-US-65. Checks against textbook formulas (free fall, coefficient
 * of restitution, pendulum and spring periods, α = τ / I), the data model, the recording and the example.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { addPrimitive, group, setTransform } from '../../src/core/ops';
import { matrixToTransform, transformToMatrix } from '../../src/core/math';
import { worldGeometry } from '../../src/core/geometry';
import {
  MATERIALS, PHYS_LIMITS, REC_STRIDE, bodyOf, centreAt, emptyPhysics, massOf, meshVolume, poseMatrix, recordingCsv, tracePath, transformAt, validatePhysics, velocityAt,
  type PhysicsDoc, type Recording,
} from '../../src/core/physics';
import { buildPhysicsExample } from '../../src/core/physics-example';
import { loadRapier, simulate } from '../../src/core/physics-sim';
import { parseProject, registerProjectExtension, resetProjectExtensions, serializeProject } from '../../src/core/serialize';
import { emptyDocument, type DocumentState, type PrimitiveType, type Vec3 } from '../../src/core/types';

let R: Awaited<ReturnType<typeof loadRapier>>;
beforeAll(async () => { R = await loadRapier(); });

const one = (type: PrimitiveType, at: Vec3, size: Vec3 = [20, 20, 20], rot: Vec3 = [0, 0, 0]) => {
  let d = emptyDocument();
  const r = addPrimitive(d, type, { position: at });
  d = setTransform(r.doc, r.id, { scale: size, rotation: rot });
  return { d, id: r.id };
};
const phys = (patch: Partial<PhysicsDoc['settings']> = {}): PhysicsDoc => { const p = emptyPhysics(); p.settings = { ...p.settings, ...patch }; return p; };
const z = (rec: Recording, b: number, f: number) => centreAt(rec, b, f)[2];
const angleZ = (rec: Recording, f: number) => { const o = f * rec.ids.length * REC_STRIDE; return 2 * Math.atan2(rec.data[o + 5], rec.data[o + 6]); };
const unwrap = (a: number[]) => { const out = [a[0]]; for (let i = 1; i < a.length; i++) { let d = a[i] - a[i - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; out.push(out[i - 1] + d); } return out; };

describe('F1-US-59 gravity and materials', () => {
  it('free fall follows ½ g t² within 1.5 % and the body comes to rest on the floor', () => {
    const { d } = one('box', [0, 0, 500]);
    const rec = simulate(R, d, phys({ duration: 1.5 }));
    const drop = 510 - z(rec, 0, 18); // 0.3 s
    expect(drop).toBeGreaterThan(0.5 * 9810 * 0.09 * 0.985);
    expect(drop).toBeLessThan(0.5 * 9810 * 0.09 * 1.015);
    expect(z(rec, 0, rec.frames - 1)).toBeCloseTo(10, 0);
    expect(Math.hypot(...velocityAt(rec, 0, rec.frames - 1))).toBeLessThan(5);
  });
  it('gravity is a setting: 1.62 m/s² (Moon) falls slower; 0 does not fall', () => {
    const { d } = one('box', [0, 0, 500]);
    const moon = simulate(R, d, phys({ duration: 0.5, gravity: 1.62 }));
    expect(510 - z(moon, 0, 18)).toBeCloseTo(0.5 * 1620 * 0.09, -1);
    const none = simulate(R, d, phys({ duration: 0.5, gravity: 0 }));
    expect(z(none, 0, 30)).toBeCloseTo(510, 3);
  });
  it('restitution: a rubber ball bounces back to e² of its drop, a metal one much less (e = mean of the two surfaces)', () => {
    const peak = (m: 'rubber' | 'metal') => {
      const { d, id } = one('sphere', [0, 0, 200], [12, 12, 12]);
      const p = phys({ duration: 2 }); p.bodies[id] = { role: 'dynamic', material: m };
      const rec = simulate(R, d, p);
      let up = false, top = 0;
      for (let f = 1; f < rec.frames; f++) { if (velocityAt(rec, 0, f)[2] > 0) up = true; if (up) top = Math.max(top, z(rec, 0, f)); if (up && velocityAt(rec, 0, f)[2] < 0 && z(rec, 0, f) < top - 1) break; }
      return top - 6;
    };
    const e = (m: 'rubber' | 'metal') => (MATERIALS[m].restitution + MATERIALS.wood.restitution) / 2;
    const rubber = peak('rubber'), metal = peak('metal');
    expect(rubber / 200).toBeGreaterThan(e('rubber') ** 2 * 0.85);
    expect(rubber / 200).toBeLessThan(e('rubber') ** 2 * 1.15);
    expect(metal / 200).toBeLessThan(e('metal') ** 2 * 1.3);
    expect(rubber).toBeGreaterThan(metal * 3);
  });
  it('friction: a block pushed at 500 mm/s slides much farther on an ice floor than on a wood floor', () => {
    const slide = (floor: 'ice' | 'wood') => {
      const { d, id } = one('box', [0, 0, 0], [20, 20, 10]);
      const p = phys({ duration: 2, groundMaterial: floor }); p.bodies[id] = { role: 'dynamic', material: floor, v0: [500, 0, 0] };
      const rec = simulate(R, d, p);
      return centreAt(rec, 0, rec.frames - 1)[0];
    };
    const ice = slide('ice'), wood = slide('wood');
    // v² / (2 μ g): wood μ 0.5 → 25 mm; ice μ 0.05 → 255 mm.
    expect(wood).toBeGreaterThan(15); expect(wood).toBeLessThan(40);
    expect(ice).toBeGreaterThan(200); expect(ice).toBeLessThan(300);
  });
  it('mass from the volume and the material density', () => {
    const { d } = one('box', [0, 0, 0], [20, 20, 20]);
    const v = meshVolume(worldGeometry(d.objects[0]));
    expect(v).toBeCloseTo(8000, 0);
    expect(massOf(v, 'metal')).toBeCloseTo(62.8, 1);
    expect(massOf(v, 'wood')).toBeCloseTo(4.8, 1);
  });
});

describe('F1-US-60 collisions', () => {
  it('a ball rolls down a fixed tilted ramp (exact triangles) and leaves it at its low end', () => {
    let d = emptyDocument();
    const ramp = addPrimitive(d, 'box', { position: [0, 0, 20] }); d = setTransform(ramp.doc, ramp.id, { scale: [140, 40, 4], rotation: [0, 15, 0] });
    const ball = addPrimitive(d, 'sphere', { position: [-50, 0, 37.5] }); d = setTransform(ball.doc, ball.id, { scale: [12, 12, 12] });
    const p = phys({ duration: 2 }); p.bodies[ramp.id] = { role: 'static', material: 'wood' };
    const rec = simulate(R, d, p);
    expect(rec.ids).toEqual([ball.id]);
    // On the ramp after 0.2 s: it has moved down the slope, not through it.
    const c = centreAt(rec, 0, 12);
    expect(c[0]).toBeGreaterThan(-49);
    expect(c[2]).toBeGreaterThan(20 + -c[0] * Math.tan((15 * Math.PI) / 180) + 4);
    expect(centreAt(rec, 0, rec.frames - 1)[0]).toBeGreaterThan(70);
  });
  it('two equal bodies in a head-on hit: momentum is kept (within 3 %)', () => {
    let d = emptyDocument();
    const a = addPrimitive(d, 'sphere', { position: [-40, 0, 100] }); d = setTransform(a.doc, a.id, { scale: [10, 10, 10] });
    const b = addPrimitive(d, 'sphere', { position: [0, 0, 100] }); d = setTransform(b.doc, b.id, { scale: [10, 10, 10] });
    const p = phys({ duration: 0.3, gravity: 0, ground: false });
    p.bodies[a.id] = { role: 'dynamic', material: 'metal', v0: [400, 0, 0] };
    p.bodies[b.id] = { role: 'dynamic', material: 'metal' };
    const rec = simulate(R, d, p);
    const f = rec.frames - 1, va = velocityAt(rec, 0, f)[0], vb = velocityAt(rec, 1, f)[0];
    expect(vb).toBeGreaterThan(100);
    expect(va + vb).toBeGreaterThan(400 * 0.97);
    expect(va + vb).toBeLessThan(400 * 1.03);
  });
  it('a group collides as its pieces: an L made of two boxes stands on its foot', () => {
    let d = emptyDocument();
    const foot = addPrimitive(d, 'box', { position: [0, 0, 20] }); d = setTransform(foot.doc, foot.id, { scale: [40, 10, 6] });
    const post = addPrimitive(d, 'box', { position: [-17, 0, 26] }); d = setTransform(post.doc, post.id, { scale: [6, 10, 30] });
    const g = group(d, [foot.id, post.id]); d = g.doc;
    const rec = simulate(R, d, phys({ duration: 1.5 }));
    expect(rec.ids).toEqual([g.id]);
    const last = poseMatrix(rec, 0, rec.frames - 1);
    const t = matrixToTransform(last);
    // It lands on the floor without sinking in.
    const box = worldGeometry({ ...d.objects[0], transform: t }); box.computeBoundingBox();
    expect(box.boundingBox!.min.z).toBeGreaterThan(-0.6);
    expect(box.boundingBox!.min.z).toBeLessThan(1);
  });
  it('holes, hidden shapes and «no physics» shapes take no part; fixed shapes are not recorded', () => {
    let d = emptyDocument();
    const a = addPrimitive(d, 'box', { position: [0, 0, 50] }); d = a.doc;
    const h = addPrimitive(d, 'box', { position: [50, 0, 50], hole: true }); d = h.doc;
    const s = addPrimitive(d, 'box', { position: [100, 0, 0] }); d = s.doc;
    const o = addPrimitive(d, 'box', { position: [150, 0, 50] }); d = o.doc;
    const p = phys({ duration: 0.5 });
    p.bodies[s.id] = { role: 'static', material: 'wood' };
    p.bodies[o.id] = { role: 'off', material: 'wood' };
    expect(bodyOf(p, d.objects[1]).role).toBe('off');
    const rec = simulate(R, d, p);
    expect(rec.ids).toEqual([a.id]);
  });
});

describe('F1-US-61 joints', () => {
  it('hinge to the world: a small-swing pendulum has the period 2π √((L² + 2r²/5) / (g L)) within 2 %', () => {
    // Bob of radius 7 mm hanging 100 mm below the hinge, pulled 10° aside.
    const L = 100, th = (10 * Math.PI) / 180;
    const { d, id } = one('sphere', [L * Math.sin(th), 0, 300 - L * Math.cos(th) - 7], [14, 14, 14]);
    const p = phys({ duration: 3, ground: false }); p.bodies[id] = { role: 'dynamic', material: 'metal' };
    p.joints = [{ id: 'j', kind: 'hinge', a: id, b: null, anchor: [0, 0, 300], axis: 'y' }];
    const rec = simulate(R, d, p);
    const xs = Array.from({ length: rec.frames }, (_, f) => centreAt(rec, 0, f)[0]);
    const down: number[] = [];
    for (let f = 1; f < xs.length; f++) if (xs[f - 1] > 0 && xs[f] <= 0) down.push(f - 1 + xs[f - 1] / (xs[f - 1] - xs[f]));
    const T = (down[down.length - 1] - down[0]) / (down.length - 1) / rec.fps;
    const T0 = 2 * Math.PI * Math.sqrt((0.1 ** 2 + 0.4 * 0.007 ** 2) / (9.81 * 0.1));
    expect(down.length).toBeGreaterThanOrEqual(4);
    expect(T / T0).toBeGreaterThan(0.98);
    expect(T / T0).toBeLessThan(1.02 * (1 + th * th / 16));
    // The bob stays on its circle.
    for (let f = 0; f < rec.frames; f += 10) { const c = centreAt(rec, 0, f); expect(Math.hypot(c[0], c[2] - 300)).toBeCloseTo(L, 0); }
  });
  it('spring: with no gravity a mass oscillates with T = 2π √(m / k) within 3 %', () => {
    const { d, id } = one('box', [50, 0, 290]);
    const p = phys({ duration: 2, gravity: 0, ground: false });
    p.joints = [{ id: 's', kind: 'spring', a: id, b: null, anchor: [50, 0, 300], anchor2: [0, 0, 300], axis: 'z', spring: { stiffness: 20, damping: 0, rest: 30 } }];
    const rec = simulate(R, d, p);
    const xs = Array.from({ length: rec.frames }, (_, f) => centreAt(rec, 0, f)[0]);
    const peaks: number[] = [];
    for (let f = 1; f < xs.length - 1; f++) if (xs[f] > xs[f - 1] && xs[f] >= xs[f + 1]) peaks.push(f);
    const m = massOf(8000, 'plastic') / 1000;
    const T = (peaks[peaks.length - 1] - peaks[0]) / (peaks.length - 1) / rec.fps;
    expect(T / (2 * Math.PI * Math.sqrt(m / 20))).toBeGreaterThan(0.97);
    expect(T / (2 * Math.PI * Math.sqrt(m / 20))).toBeLessThan(1.03);
    // It swings between the start (50) and the mirror point about the rest length (30 − 20 = 10).
    expect(Math.min(...xs)).toBeGreaterThan(5);
    expect(Math.min(...xs)).toBeLessThan(15);
  });
  it('fixed joint: two shapes keep their relative pose while they fall and tumble', () => {
    let d = emptyDocument();
    const a = addPrimitive(d, 'box', { position: [0, 0, 100] }); d = a.doc;
    const b = addPrimitive(d, 'box', { position: [20, 0, 100] }); d = b.doc;
    const p = phys({ duration: 1.5 });
    p.bodies[b.id] = { role: 'dynamic', material: 'metal', w0: [0, 200, 0] };
    p.joints = [{ id: 'f', kind: 'fixed', a: a.id, b: b.id, anchor: [10, 0, 110], axis: 'z' }];
    const rec = simulate(R, d, p);
    for (const f of [0, 30, 60, rec.frames - 1]) {
      const ca = centreAt(rec, 0, f), cb = centreAt(rec, 1, f);
      expect(Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2])).toBeCloseTo(20, 0);
    }
  });
  it('a joint whose shape has no physics is skipped and reported', () => {
    const { d, id } = one('box', [0, 0, 50]);
    const p = phys({ duration: 0.5 }); p.bodies[id] = { role: 'off', material: 'wood' };
    p.joints = [{ id: 'gone', kind: 'hinge', a: id, b: null, anchor: [0, 0, 60], axis: 'z' }];
    const rec = simulate(R, d, p);
    expect(rec.notes).toEqual([{ key: 'physJointSkipped', arg: 'gone' }]);
  });
});

describe('F1-US-62 motors', () => {
  const wheel = (rpm: number, torque: number) => {
    const { d, id } = one('cylinder', [0, 0, 0], [20, 20, 20]);
    const p = phys({ duration: 1, ground: false });
    p.joints = [{ id: 'm', kind: 'hinge', a: id, b: null, anchor: [0, 0, 10], axis: 'z', motor: { rpm, torque } }];
    const rec = simulate(R, d, p);
    return unwrap(Array.from({ length: rec.frames }, (_, f) => angleZ(rec, f)));
  };
  it('a strong motor turns at its speed; +rpm is counter-clockwise around +axis, −rpm clockwise', () => {
    const a = wheel(60, 1);
    expect(a[60] - a[30]).toBeCloseTo(Math.PI, 1);
    const b = wheel(-60, 1);
    expect(b[60] - b[30]).toBeCloseTo(-Math.PI, 1);
  });
  it('a weak motor is limited by its torque: α = τ / I until it reaches its speed (within 5 %)', () => {
    const m = massOf(Math.PI * 100 * 20, 'plastic'), I = 0.5 * m * 100; // g·mm²
    const tau = 1e-5; // N·m
    const alpha = (tau * 1e9) / I; // rad/s²
    const a = wheel(60, tau);
    const t = 6 / 60; // 0.1 s, before it reaches 2π rad/s (≈ 0.24 s)
    expect(a[6] / (0.5 * alpha * t * t)).toBeGreaterThan(0.95);
    expect(a[6] / (0.5 * alpha * t * t)).toBeLessThan(1.05);
  });
});

describe('F1-US-63 timeline, paths, apply and data', () => {
  const run = () => { const { d, id } = one('box', [0, 0, 300]); const p = phys({ duration: 1 }); p.bodies[id] = { role: 'dynamic', material: 'wood', trace: true, v0: [100, 0, 0] }; return { d, id, rec: simulate(R, d, p) }; };
  it('60 frames per second plus the start; frame 0 is the design', () => {
    const { d, rec } = run();
    expect(rec.fps).toBe(60);
    expect(rec.frames).toBe(61);
    expect(poseMatrix(rec, 0, 0).toArray().map((v) => +v.toFixed(6))).toEqual(transformToMatrix(d.objects[0].transform).toArray().map((v) => +v.toFixed(6)));
  });
  it('the path follows the centre; applying a frame gives the transform of that moment', () => {
    const { d, rec } = run();
    const path = tracePath(rec, 0);
    expect(path.length).toBe(31);
    expect(path[0]).toEqual(centreAt(rec, 0, 0));
    // 0.2 s at 100 mm/s, before it reaches the floor (about 0.25 s).
    const t = transformAt(rec, 0, 12, d.objects[0].transform.scale);
    expect(t.scale).toEqual(d.objects[0].transform.scale);
    expect(t.position[0]).toBeCloseTo(20, 0);
  });
  it('CSV: header, one row per frame and body, mm and mm/s, names quoted when needed', () => {
    const { rec } = run();
    rec.names = ['Caja, roja'];
    const lines = recordingCsv(rec).trim().split('\n');
    expect(lines[0]).toBe('t (s),body,x (mm),y (mm),z (mm),vx (mm/s),vy (mm/s),vz (mm/s),speed (mm/s)');
    expect(lines.length).toBe(1 + 61);
    expect(lines[1].startsWith('0,"Caja, roja",0,0,310,100,0,0,100')).toBe(true);
    expect(lines[61].startsWith('1,')).toBe(true);
  });
  it('the same scene gives the same recording (deterministic)', () => {
    const a = run().rec, b = run().rec;
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
  });
  it('a long run can be cut by a time limit and says so', () => {
    const { d } = one('box', [0, 0, 300]);
    const rec = simulate(R, d, phys({ duration: 20 }), { maxMs: 0.001 });
    expect(rec.frames).toBeLessThan(1201);
    expect(rec.notes[0].key).toBe('physCut');
  });
});

describe('F1-US-64 saved with the project', () => {
  it('validates and rejects malformed data', () => {
    const p = emptyPhysics();
    p.bodies.a = { role: 'dynamic', material: 'rubber', v0: [1, 2, 3], trace: true };
    p.joints = [{ id: 'j', kind: 'hinge', a: 'a', b: null, anchor: [0, 0, 0], axis: 'x', motor: { rpm: 30, torque: 0.5 } }];
    expect(validatePhysics(JSON.parse(JSON.stringify(p)))).toEqual(p);
    for (const bad of [
      { ...p, v: 2 }, { ...p, settings: { ...p.settings, gravity: -1 } }, { ...p, settings: { ...p.settings, duration: 99 } },
      { ...p, bodies: { a: { role: 'flying', material: 'wood' } } }, { ...p, bodies: { a: { role: 'dynamic', material: 'gold' } } },
      { ...p, joints: [{ ...p.joints[0], kind: 'weld' }] }, { ...p, joints: [{ ...p.joints[0], b: 'a' }] }, { ...p, joints: [p.joints[0], p.joints[0]] },
      { ...p, joints: [{ ...p.joints[0], motor: { rpm: 9999, torque: 1 } }] }, { ...p, joints: [{ ...p.joints[0], anchor: [0, 0] }] }, null, [], 'x',
    ]) expect(() => validatePhysics(bad), JSON.stringify(bad)?.slice(0, 80)).toThrow();
  });
  it('round trip through the project file; a project without physics opens with the defaults', () => {
    let saved: PhysicsDoc | undefined;
    let loaded: unknown = 'unset';
    registerProjectExtension({ key: 'physics', save: () => saved, load: (x) => { loaded = x === undefined ? undefined : validatePhysics(x); } });
    const { d, id } = one('box', [0, 0, 0]);
    saved = emptyPhysics(); saved.bodies[id] = { role: 'static', material: 'ice' }; saved.settings.duration = 8;
    parseProject(serializeProject(d, 'p'));
    expect(loaded).toEqual(saved);
    saved = undefined;
    const text = serializeProject(d, 'old');
    expect(JSON.parse(text).physics).toBeUndefined();
    parseProject(text);
    expect(loaded).toBeUndefined();
  });
  it('a section read before its workspace registers is still delivered (autosave at start-up); a new project clears it', () => {
    const { d } = one('box', [0, 0, 0]);
    let out: unknown = 'none';
    registerProjectExtension({ key: 'late-a', save: () => ({ x: 1 }), load: () => {} });
    const text = serializeProject(d, 'p');
    parseProject(text);
    registerProjectExtension({ key: 'late-a', save: () => undefined, load: (x) => { out = x; } });
    expect(out).toEqual({ x: 1 });
    resetProjectExtensions();
    out = 'none';
    registerProjectExtension({ key: 'late-a', save: () => undefined, load: (x) => { out = x; } });
    expect(out).toBe('none');
  });
  it('limits: duration 0.5–20 s, at most 80 bodies', () => {
    expect(PHYS_LIMITS.maxDuration).toBe(20);
    let d: DocumentState = emptyDocument();
    for (let i = 0; i < 85; i++) d = addPrimitive(d, 'box', { position: [i * 25, 0, 0] }).doc;
    const rec = simulate(R, d, phys({ duration: 0.5 }));
    expect(rec.ids.length).toBe(80);
    expect(rec.notes[0]).toEqual({ key: 'physTooMany', arg: '80' });
  });
});

describe('F1-US-65 the example', () => {
  const names = { ramp: 'Rampa', support: 'Soporte', stop: 'Tope', rubber: 'Caucho', metal: 'Metal', wood: 'Madera', bob: 'Péndulo', post: 'Poste', table: 'Plato', block: 'Bloque', weight: 'Pesa' };
  it('builds eleven shapes with valid physics: three balls stop at the stop, the pendulum swings, the turntable turns, the weight bounces', () => {
    const ex = buildPhysicsExample(emptyDocument(), names);
    expect(ex.doc.objects.length).toBe(11);
    expect(validatePhysics(JSON.parse(JSON.stringify(ex.physics)))).toEqual(ex.physics);
    const t0 = performance.now();
    const rec = simulate(R, ex.doc, ex.physics);
    const ms = performance.now() - t0;
    expect(rec.ids.length).toBe(7);
    expect(rec.notes).toEqual([]);
    const at = (name: string) => rec.names.indexOf(name);
    const last = rec.frames - 1;
    // Balls: down the ramp, stopped by the stop (centre before x = 112).
    for (const n of ['Caucho', 'Metal', 'Madera']) { const c = centreAt(rec, at(n), last); expect(c[0], n).toBeGreaterThan(40); expect(c[0], n).toBeLessThan(112); expect(c[2], n).toBeLessThan(10); }
    // Pendulum: 50 mm from its hinge all the time.
    for (let f = 0; f < rec.frames; f += 15) { const c = centreAt(rec, at('Péndulo'), f); expect(Math.hypot(c[0] + 20, c[2] - 100)).toBeCloseTo(50, 0); }
    // Turntable: 30 rpm → 2.5 turns in 5 s.
    const tb = at('Plato');
    const ang = unwrap(Array.from({ length: rec.frames }, (_, f) => { const o = (f * rec.ids.length + tb) * REC_STRIDE; return 2 * Math.atan2(rec.data[o + 5], rec.data[o + 6]); }));
    expect((ang[last] - ang[60]) / (2 * Math.PI)).toBeCloseTo(2, 1);
    // Weight: oscillates around 120 − 40 − mg/k below the anchor.
    const zs = Array.from({ length: rec.frames }, (_, f) => centreAt(rec, at('Pesa'), f)[2]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(5);
    expect(ms).toBeLessThan(5000);
  });
});
