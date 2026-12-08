import { Box3, Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CATALOG, pinWorld } from '../../src/circuits/catalog';
import { C, LED_HEX } from '../../src/circuits/colors';
import { EXAMPLES } from '../../src/circuits/examples';
import type { CircuitDoc, CPart, Rot } from '../../src/circuits/model';
import { MaterialCache, wireColor } from '../../src/circuit3d/colors3d';
import { BB_HEIGHT, EV1_HOLES_MM, EV1_PCB, EV1_PIN_TOP, mountMap, partBase, partPlacement, pin3D, PITCH, WIRE_PLUG, wirePoints } from '../../src/circuit3d/layout';
import { breadboardModel } from '../../src/circuit3d/models/breadboard';
import { ev1HeaderGroups, ev1Model } from '../../src/circuit3d/models/ev1';
import { genericModel } from '../../src/circuit3d/models/generic';
import { modelFor } from '../../src/circuit3d/models';
import { wireCurve, wireModel } from '../../src/circuit3d/models/wire';
import { currentTheme } from '../../src/theme';
import { emissiveFor, ledModel, ledVisual } from '../../src/circuit3d/models/led';
import { resistorModel } from '../../src/circuit3d/models/resistor';
import { BAND_HEX } from '../../src/circuits/colors';
import { resistorBands } from '../../src/circuits/catalog';

const part = (type: CPart['type'], x: number, y: number, rot: Rot = 0, props = {}): CPart => ({ id: `${type}-${x}-${y}-${rot}`, type, x, y, rot, props: { ...CATALOG[type].defaults, ...props } });
const near = (a: number[], b: number[], eps = 1e-6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5 - Math.round(Math.log10(eps / 1e-6))));

describe('circuit3d layout', () => {
  it('maps grid steps to millimetres (0.1 in)', () => {
    expect(PITCH).toBe(2.54);
    const pl = partPlacement(part('ev1', 10, 4), new Map());
    near(pl.position, [25.4, 0, 10.16]);
  });

  it.each([0, 90, 180, 270] as Rot[])('group transform of a rotated part (%i°) puts every pin where the 2D says', (rot) => {
    const doc: CircuitDoc = { v: 1, parts: [part('resistor', 10, 5, rot)], wires: [] };
    const map = mountMap(doc);
    const p = doc.parts[0];
    const pl = partPlacement(p, map);
    const g = new Group();
    g.position.set(...pl.position);
    g.rotation.y = pl.rotationY;
    g.updateMatrixWorld();
    for (const pin of CATALOG.resistor.pins) {
      const local = new Vector3(pin.at[0] * PITCH, 0, pin.at[1] * PITCH).applyMatrix4(g.matrixWorld);
      const [wx, wy] = pinWorld(p, pin);
      near([local.x, local.z], [wx * PITCH, wy * PITCH]);
      const p3 = pin3D(p, pin.id, map);
      near([p3[0], p3[2]], [wx * PITCH, wy * PITCH]);
    }
  });

  it('mounts parts on the breadboard, on EV-1 headers or on the table', () => {
    const bb = part('breadboard_full', 0, 0);
    const led = part('led', 10, 3); // pins at 10a, 11a
    const loose = part('led', 100, 100);
    const ev = part('ev1', 0, 30);
    const doc: CircuitDoc = { v: 1, parts: [bb, led, loose, ev], wires: [] };
    const map = mountMap(doc);
    expect(partBase(bb, map)).toBe(0);
    expect(partBase(led, map)).toBe(BB_HEIGHT);
    expect(partBase(loose, map)).toBe(0);
    expect(partBase(ev, map)).toBe(0);
    expect(pin3D(ev, 'D13', map)[1]).toBeCloseTo(EV1_PIN_TOP);
    expect(pin3D(led, 'a', map)[1]).toBe(BB_HEIGHT);
  });

  it('wires follow the 2D route (bends included) and plug into both sockets', () => {
    const doc = EXAMPLES.find((e) => e.id === 'blink')!.build();
    const map = mountMap(doc);
    for (const w of doc.wires) {
      const pts = wirePoints(doc, w, map);
      near([pts[0][0], pts[0][2]], [w.a[0] * PITCH, w.a[1] * PITCH]);
      near([pts[pts.length - 1][0], pts[pts.length - 1][2]], [w.b[0] * PITCH, w.b[1] * PITCH]);
      expect(pts.length).toBe(4 + Math.max(1, w.bends.length));
      w.bends.forEach((b, i) => near([pts[2 + i][0], pts[2 + i][2]], [b[0] * PITCH, b[1] * PITCH]));
      // lifted above both ends
      for (const q of pts.slice(2, -2)) expect(q[1]).toBeGreaterThan(Math.max(pts[0][1], pts[pts.length - 1][1]) + WIRE_PLUG);
      const curve = wireCurve(doc, w, map);
      near(curve.getPoint(0).toArray(), pts[0]);
      near(curve.getPoint(1).toArray(), pts[pts.length - 1]);
    }
  });
});

const themeHexes = () => {
  const t = currentTheme();
  const out = new Set<string>();
  const add = (v: unknown) => { if (typeof v === 'string') out.add(new Color(v).getHexString()); else if (v && typeof v === 'object') Object.values(v).forEach(add); };
  add(C); add(t.circuits); add(t.parts); add(LED_HEX);
  return out;
};
const meshColors = (g: Group) => {
  const out: string[] = [];
  g.traverse((o) => { const m = (o as Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) out.push((x as MeshStandardMaterial).color.getHexString()); });
  return out;
};
const size = (g: Group) => new Box3().setFromObject(g).getSize(new Vector3());

describe('circuit3d models', () => {
  const ctx = () => ({ mats: new MaterialCache(), map: new Map<string, number>() });

  it('breadboard 830 / 400: footprint, height and one instance per hole', () => {
    for (const [type, holes] of [['breadboard_full', 830], ['breadboard_half', 400]] as const) {
      const m = breadboardModel(part(type, 0, 0), ctx());
      const [x0, z0, x1, z1] = CATALOG[type].body;
      const s = size(m.group);
      expect(s.x).toBeCloseTo((x1 - x0) * PITCH, 1);
      expect(s.z).toBeCloseTo((z1 - z0) * PITCH, 1);
      expect(s.y).toBeGreaterThanOrEqual(BB_HEIGHT);
      const inst = m.group.getObjectByName('bb-holes') as unknown as { count: number };
      expect(inst.count).toBe(holes);
      expect(CATALOG[type].pins.length).toBe(holes);
    }
  });

  it('EV-1 at scale: 68.6 × 53.3 mm PCB, 4 holes, headers cover every pin, connectors on the short edge', () => {
    const m = ev1Model(part('ev1', 0, 0), ctx());
    const pcb = new Box3().setFromObject(m.group.getObjectByName('ev1-pcb')!).getSize(new Vector3());
    expect(pcb.x).toBeCloseTo(68.58, 1);
    expect(pcb.z).toBeCloseTo(53.34, 1);
    expect(EV1_PCB.x1 - EV1_PCB.x0).toBeCloseTo(68.6, 1);
    expect(EV1_HOLES_MM).toHaveLength(4);
    expect(ev1HeaderGroups().reduce((n, g) => n + g.n, 0)).toBe(CATALOG.ev1.pins.length);
    for (const n of ['ev1-usb', 'ev1-jack']) {
      const b = new Box3().setFromObject(m.group.getObjectByName(n)!);
      expect(b.min.x).toBeLessThan(EV1_PCB.x0); // overhangs the short (connector) edge
    }
    expect(m.group.getObjectByName('ev1-silk')).toBeTruthy();
  });

  it('EV-1 LED L follows D13 while simulating and turns off when stopped', () => {
    const m = ev1Model(part('ev1', 0, 0), ctx());
    m.update!(undefined, true, { boardD13: 1 });
    expect(m.group.userData.l13).toBeGreaterThan(0.5);
    m.update!(undefined, true, { boardD13: 0 });
    expect(m.group.userData.l13).toBe(0);
    m.update!(undefined, true, { boardD13: 1 });
    m.update!(undefined, false);
    expect(m.group.userData.l13).toBe(0);
  });

  it('every model colour comes from the active theme', () => {
    const ok = themeHexes();
    const c = ctx();
    const doc = EXAMPLES.find((e) => e.id === 'blink')!.build();
    for (const p of doc.parts) for (const h of meshColors(modelFor(p.type)(p, c).group)) expect(ok.has(h), `${p.type}: ${h}`).toBe(true);
    for (const w of doc.wires) for (const h of meshColors(wireModel(doc, w, mountMap(doc), c.mats))) expect(h).toBe(new Color(wireColor(w.color)).getHexString());
    for (const h of meshColors(genericModel(part('servo', 0, 0), c).group)) expect(ok.has(h)).toBe(true);
    for (const id of ['rc', 'transistor', 'filter', 'rlc']) for (const p of EXAMPLES.find((e) => e.id === id)!.build().parts) for (const h of meshColors(modelFor(p.type)(p, c).group)) expect(ok.has(h), `${id}/${p.type}: ${h}`).toBe(true);
  });

  it('materials are shared by colour and finish', () => {
    const c = ctx();
    breadboardModel(part('breadboard_full', 0, 0), c);
    const n = c.mats.size;
    breadboardModel(part('breadboard_full', 0, 40), c);
    expect(c.mats.size).toBe(n);
  });

  it('every part type of the catalogue has a model (detailed or proxy)', () => {
    for (const t of Object.keys(CATALOG) as CPart['type'][]) expect(modelFor(t)(part(t, 0, 0), ctx()).group.children.length).toBeGreaterThan(0);
  });
});

describe('circuit3d B2: LED and resistor (C3D-US-03.1 / 03.2)', () => {
  const ctx = () => ({ mats: new MaterialCache(), map: new Map<string, number>() });
  const bandColors = (ohms: number) => {
    const m = resistorModel(part('resistor', 0, 0, 0, { ohms }), ctx());
    return [0, 1, 2, 3].map((i) => (m.group.getObjectByName(`res-band-${i}`) as Mesh).userData.band as string);
  };

  it.each([[220, 'red-red-brown-gold'], [1000, 'brown-black-red-gold'], [10000, 'brown-black-orange-gold'], [4700, 'yellow-violet-red-gold'], [1, 'brown-black-gold-gold'], [10_000_000, 'brown-black-blue-gold']])('%i Ω → %s', (ohms, name) => {
    expect(bandColors(ohms).join('-')).toBe(name);
    expect(bandColors(ohms)).toEqual(resistorBands(ohms)); // same function as the 2D
  });

  it('band meshes use the theme band colours and sit in order along the body', () => {
    const m = resistorModel(part('resistor', 0, 0, 0, { ohms: 220 }), ctx());
    const xs: number[] = [];
    resistorBands(220).forEach((b, i) => {
      const mesh = m.group.getObjectByName(`res-band-${i}`) as Mesh;
      expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe(new Color(BAND_HEX[b]).getHexString());
      xs.push(mesh.position.x);
    });
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    const body = new Box3().setFromObject(m.group.getObjectByName('res-body')!);
    for (const x of xs) { expect(x).toBeGreaterThan(body.min.x); expect(x).toBeLessThan(body.max.x); }
  });

  it('LED visual state: stopped off, brightness clamps to 0..1, warning above 20 mA, damaged without glow', () => {
    expect(ledVisual({ brightness: 1 }, false)).toEqual({ state: 'off', brightness: 0 });
    expect(ledVisual(undefined, true).state).toBe('off');
    expect(ledVisual({ brightness: 0.5 }, true)).toEqual({ state: 'on', brightness: 0.5 });
    expect(ledVisual({ brightness: 3 }, true).brightness).toBe(1);
    expect(ledVisual({ brightness: 1, over: true }, true).state).toBe('over');
    expect(ledVisual({ brightness: 1, damaged: true }, true)).toEqual({ state: 'damaged', brightness: 0 });
  });

  it('emissive intensity grows monotonically with brightness and is 0 when off', () => {
    expect(emissiveFor(0)).toBe(0);
    let prev = 0;
    for (const b of [0.1, 0.25, 0.5, 0.75, 1]) { const e = emissiveFor(b); expect(e).toBeGreaterThan(prev); prev = e; }
  });

  it('LED model glows when simulated, shows damage in the danger colour and turns off on stop', () => {
    for (const color of ['red', 'yellow', 'green', 'blue', 'white']) {
      const m = ledModel(part('led', 0, 0, 0, { color }), ctx());
      const lens = m.group.getObjectByName('led-lens') as Mesh;
      const mat = lens.material as MeshStandardMaterial;
      const halo = m.group.getObjectByName('led-halo') as Mesh;
      expect(mat.emissiveIntensity).toBe(0);
      expect(halo.visible).toBe(false);
      m.update!({ brightness: 1 }, true);
      expect(mat.color.getHexString()).toBe(new Color(LED_HEX[color].on).getHexString());
      expect(mat.emissiveIntensity).toBeGreaterThan(2);
      expect(halo.visible).toBe(true);
      m.update!({ brightness: 0.3 }, true);
      expect(mat.emissiveIntensity).toBeLessThan(emissiveFor(1));
      m.update!({ brightness: 1, damaged: true }, true);
      expect(mat.color.getHexString()).toBe(new Color(C.damaged).getHexString());
      expect(mat.emissiveIntensity).toBe(0);
      expect(halo.visible).toBe(false);
      expect(m.group.userData.state).toBe('damaged');
      m.update!({ brightness: 1 }, true);
      m.update!(undefined, false);
      expect(mat.color.getHexString()).toBe(new Color(LED_HEX[color].off).getHexString());
      expect(mat.emissiveIntensity).toBe(0);
    }
  });

  it('LED and resistor stand on the breadboard with legs to the holes', () => {
    const m = ledModel(part('led', 0, 0), ctx());
    const legs = new Box3().setFromObject(m.group.getObjectByName('led-leg-a')!);
    expect(legs.min.y).toBeLessThan(0);
    const r = resistorModel(part('resistor', 0, 0), ctx());
    expect(new Box3().setFromObject(r.group).getSize(new Vector3()).x).toBeGreaterThan(4 * 2.54 - 1);
  });
});

import { Vector3 as V3 } from 'three';
import { buttonModel, capOffset, isPressed } from '../../src/circuit3d/models/button';
import { potAngle, potDegrees, potModel } from '../../src/circuit3d/models/pot';
import { hornAngle, servoAngle, servoModel } from '../../src/circuit3d/models/servo';
import { battery9vModel, batteryAaModel } from '../../src/circuit3d/models/battery';
import { diodeModel, ledRgbModel, rgbVisual } from '../../src/circuit3d/models/diode';

describe('circuit3d B3: button, potentiometer, servo, batteries, diode, RGB LED (C3D-US-03.3 to 03.6)', () => {
  const ctx = () => ({ mats: new MaterialCache(), map: new Map<string, number>() });

  it('button: the cap rests up, sinks while closed (simulation or click) and comes back up', () => {
    expect(isPressed({ pressed: true }, true)).toBe(true);
    expect(isPressed({ pressed: true }, false)).toBe(false);
    expect(capOffset(true)).toBeLessThan(capOffset(false));
    const m = buttonModel(part('button', 0, 0), ctx());
    const cap = m.group.getObjectByName('btn-cap')!;
    const rest = cap.position.y;
    m.update!({ pressed: true }, true);
    expect(cap.position.y).toBeCloseTo(rest - 0.9, 5);
    expect(m.group.userData.pressed).toBe(true);
    m.update!({ pressed: false }, true);
    expect(cap.position.y).toBeCloseTo(rest, 5);
    m.update!({ pressed: true }, true);
    m.update!(undefined, false);
    expect(cap.position.y).toBeCloseTo(rest, 5);
    // 4 legs at the pins of the catalogue
    expect(m.group.children.filter((c) => (c as Mesh).geometry?.type === 'CylinderGeometry' && c !== cap).length).toBe(4);
  });

  it('potentiometer: 270° of travel, 0 % = CCW stop, aligned with the 2D indicator', () => {
    expect(potDegrees(0)).toBe(-135);
    expect(potDegrees(0.5)).toBe(0);
    expect(potDegrees(1)).toBe(135);
    expect(potDegrees(-3)).toBe(-135);
    expect(potDegrees(7)).toBe(135);
    const m = potModel(part('pot', 0, 0, 0, { pos: 0.5 }), ctx());
    const knob = m.group.getObjectByName('pot-knob')!;
    const mark = m.group.getObjectByName('pot-mark')!;
    const dir = () => { knob.updateMatrixWorld(true); const a = new V3(0, 0, 0).applyMatrix4(knob.matrixWorld); const b = new V3(0, 0, -1).transformDirection(knob.matrixWorld); void a; return Math.atan2(b.x, -b.z); };
    expect(dir()).toBeCloseTo(0, 5); // 50 % points to -z (up on the 2D canvas)
    const p = part('pot', 0, 0, 0, { pos: 0.5 });
    const m2 = potModel(p, ctx());
    m2.update!(undefined, true, { live: new Map([[p.id, { pos: 0 }]]) });
    expect(m2.group.userData.degrees).toBe(-135);
    expect(m2.group.getObjectByName('pot-knob')!.rotation.y).toBeCloseTo(potAngle(0), 8);
    // the CCW stop points to the lower-left on screen (travel gap at the bottom) = -x and +z in 3D, like the 2D rotate(-135)
    const k = m2.group.getObjectByName('pot-knob')!; k.updateMatrixWorld(true);
    const d = new V3(0, 0, -1).transformDirection(k.matrixWorld);
    expect(d.x).toBeLessThan(-0.5);
    expect(d.z).toBeGreaterThan(0.5);
    m2.update!(undefined, false);
    expect(m2.group.userData.pos).toBe(0.5);
    expect(mark).toBeTruthy();
  });

  it('servo: horn angle matches the simulation 0–180° (90° = -z, 0° = -x, 180° = +x)', () => {
    expect(servoAngle({ angle: 30 }, true)).toBe(30);
    expect(servoAngle({ angle: 30 }, false)).toBe(90);
    const m = servoModel(part('servo', 0, 0), ctx());
    const horn = m.group.getObjectByName('servo-horn')!;
    const dirAt = (deg: number) => { m.update!({ angle: deg }, true); horn.updateMatrixWorld(true); return new V3(0, 0, -1).transformDirection(horn.matrixWorld); };
    const d90 = dirAt(90); expect(d90.z).toBeCloseTo(-1, 5);
    const d0 = dirAt(0); expect(d0.x).toBeCloseTo(-1, 5);
    const d180 = dirAt(180); expect(d180.x).toBeCloseTo(1, 5);
    for (const deg of [0, 25, 90, 133, 180]) { const d = dirAt(deg); expect(m.group.userData.angle).toBe(deg); expect(Math.atan2(d.x, -d.z)).toBeCloseTo(((deg - 90) * Math.PI) / 180, 5); }
    expect(hornAngle(-20)).toBe(hornAngle(0));
    expect(hornAngle(500)).toBe(hornAngle(180));
  });

  it('batteries: 9 V and AA are distinct models, AA shows one cell per count, 9 V has snap terminals', () => {
    const b9 = battery9vModel(part('battery9v', 0, 0), ctx());
    expect(b9.group.getObjectByName('bat9-plus')).toBeTruthy();
    expect(b9.group.getObjectByName('bat9-minus')).toBeTruthy();
    expect(b9.group.getObjectByName('bataa-tray')).toBeFalsy();
    for (const n of [1, 2, 3, 4]) {
      const aa = batteryAaModel(part('battery_aa', 0, 0, 0, { count: n }), ctx());
      expect(aa.group.children.filter((c) => c.name.startsWith('bataa-cell-')).length).toBe(n);
      expect(aa.group.getObjectByName('bat9-body')).toBeFalsy();
    }
    const s9 = size(b9.group), saa = size(batteryAaModel(part('battery_aa', 0, 0), ctx()).group);
    expect(Math.abs(s9.y - saa.y)).toBeGreaterThan(5);
  });

  it('diode has a cathode band; RGB LED takes its colour from the simulated channels and shows damage', () => {
    const d = diodeModel(part('diode', 0, 0), ctx());
    expect(d.group.getObjectByName('diode-band')!.position.x).toBeGreaterThan(d.group.getObjectByName('diode-body')!.position.x);
    expect(rgbVisual(undefined, true).state).toBe('off');
    expect(rgbVisual({ rgb: [1, 0, 0] }, false).state).toBe('off');
    expect(rgbVisual({ rgb: [1, 0.5, 0], damaged: true }, true).state).toBe('damaged');
    const m = ledRgbModel(part('led_rgb', 0, 0), ctx());
    const mat = (m.group.getObjectByName('rgb-lens') as Mesh).material as MeshStandardMaterial;
    m.update!({ rgb: [1, 0, 0] }, true);
    expect(mat.color.toArray().map((v) => Math.round(v * 100) / 100)).toEqual([1, 0, 0]);
    expect(mat.emissiveIntensity).toBeGreaterThan(2);
    m.update!({ rgb: [0.5, 0.5, 0] }, true);
    expect(mat.color.toArray().map((v) => Math.round(v * 100) / 100)).toEqual([1, 1, 0]);
    m.update!({ rgb: [0, 0, 1] }, true);
    expect(mat.color.b).toBeCloseTo(1, 5);
    m.update!({ rgb: [1, 1, 1], damaged: true }, true);
    expect(mat.color.getHexString()).toBe(new Color(C.damaged).getHexString());
    expect(mat.emissiveIntensity).toBe(0);
    m.update!(undefined, false);
    expect(mat.color.getHexString()).toBe(new Color(C.ledOff).getHexString());
  });
  it('F2-US-26 3D: time-domain parts have their own models — electrolytic vs ceramic capacitor, inductor core, TO-92, TO-220 tab, instrument screens', () => {
    const big = modelFor('capacitor')(part('capacitor', 0, 0, 0, { farads: 100e-6 }), ctx()).group;
    expect(big.getObjectByName('cap-electrolytic')).toBeTruthy();
    expect(big.getObjectByName('cap-stripe')!.position.x).toBeGreaterThan(big.getObjectByName('cap-electrolytic')!.position.x); // stripe on the − pin side
    const small = modelFor('capacitor')(part('capacitor', 0, 0, 0, { farads: 100e-9 }), ctx()).group;
    expect(small.getObjectByName('cap-ceramic')).toBeTruthy();
    expect(small.getObjectByName('cap-electrolytic')).toBeFalsy();
    expect(modelFor('inductor')(part('inductor', 0, 0), ctx()).group.getObjectByName('inductor-core')).toBeTruthy();
    for (const t of ['npn', 'pnp'] as const) expect(modelFor(t)(part(t, 0, 0), ctx()).group.getObjectByName('to92-body')).toBeTruthy();
    const mos = modelFor('nmos')(part('nmos', 0, 0), ctx()).group;
    expect(mos.getObjectByName('to220-tab')!.position.y).toBeGreaterThan(mos.getObjectByName('to220-body')!.position.y);
    const sc = modelFor('scope')(part('scope', 0, 0), ctx()).group;
    expect((sc.getObjectByName('scope-screen') as Mesh).material).toBeTruthy();
    expect(modelFor('funcgen')(part('funcgen', 0, 0), ctx()).group.getObjectByName('funcgen-screen')).toBeTruthy();
  });
  it('F2-US-28 3D: chips are DIP bodies with one leg per pin; the 7-segment display lights its segments; the relay has its own body', () => {
    for (const [t, n] of [['gate_and', 14], ['gate_not', 14], ['timer555', 8], ['opamp', 8], ['shift595', 16]] as const) {
      const g = modelFor(t)(part(t, 0, 0), ctx()).group;
      expect(g.getObjectByName('dip-body')!.userData.pins).toBe(n);
      expect(g.getObjectByName('dip-notch')).toBeTruthy();
      const bb = new Box3().setFromObject(g.getObjectByName('dip-body')!);
      expect(bb.max.z - bb.min.z).toBeCloseTo(2 * PITCH - 1.9, 1); // between the two rows, 7.62 mm apart
    }
    const m = modelFor('seg7')(part('seg7', 0, 0), ctx());
    expect(m.group.getObjectByName('seg7-g')).toBeTruthy();
    m.update!({ segs: [1, 1, 0, 0, 0, 0, 1, 0] }, true);
    expect(m.group.userData.segs).toBe('11000010');
    expect(((m.group.getObjectByName('seg7-a') as Mesh).material as MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(0);
    m.update!(undefined, false);
    expect(m.group.userData.segs).toBe('');
    expect(modelFor('relay')(part('relay', 0, 0), ctx()).group.getObjectByName('relay-body')).toBeTruthy();
  });
  it('F2-US-29/30 3D: LCD module sized by variant, glass follows the backlight; ultrasonic sensor has two transducers', () => {
    const size = (props: object) => { const b = new Box3().setFromObject(modelFor('lcd')(part('lcd', 0, 0, 0, props), ctx()).group.getObjectByName('lcd-pcb')!); return [b.max.x - b.min.x, b.max.z - b.min.z]; };
    const [w16, h16] = size({ size: '16x2' }), [w20, h20] = size({ size: '20x4' });
    expect(w16).toBeCloseTo(80, 0); expect(h16).toBeCloseTo(36, 0);
    expect(w20).toBeCloseTo(98, 0); expect(h20).toBeCloseTo(59, 0);
    const m = modelFor('lcd')(part('lcd', 0, 0), ctx());
    const glass = (m.group.getObjectByName('lcd-glass') as Mesh).material as MeshStandardMaterial;
    m.update!({ brightness: 0.8, lcd: { powered: true, contrast: 1, view: { on: true, codes: Array(32).fill(0x41), cgram: Array(64).fill(0), cursor: -1, underline: false, blink: false, cols: 16, rows: 2 } } }, true);
    expect(glass.emissiveIntensity).toBeGreaterThan(0);
    expect(m.group.userData.lcdOn).toBe(true);
    m.update!(undefined, false);
    expect(glass.emissiveIntensity).toBe(0);
    m.dispose?.();
    const so = modelFor('ultrasonic')(part('ultrasonic', 0, 0), ctx()).group;
    const cans: unknown[] = [];
    so.traverse((o) => { if (o.name === 'sonar-can') cans.push(o); });
    expect(cans.length).toBe(2);
  });
});
