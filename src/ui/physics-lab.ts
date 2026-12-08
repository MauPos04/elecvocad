/**
 * Physics lab panel (1.11.0, ADR 0021): settings, the physics of the selected shape, joints, the run, a timeline
 * with play and scrub, paths, «apply this moment» (one undo step) and CSV data. A non-modal panel over the 3D
 * view, so shapes can still be selected while it is open. The engine is loaded on the first run.
 */
import { BufferGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial, Matrix4, Vector3 } from 'three';
import { worldGeometry } from '../core/geometry';
import * as ops from '../core/ops';
import {
  MATERIAL_IDS, PHYS_LIMITS, bodyOf, centreAt, emptyPhysics, massOf, meshVolume, poseMatrix, recordingCsv, tracePath, transformAt, validatePhysics,
  type Axis, type JointKind, type PhysBody, type PhysJoint, type PhysMaterial, type PhysRole, type PhysicsDoc, type Recording,
} from '../core/physics';
import { buildPhysicsExample } from '../core/physics-example';
import { registerProjectExtension, notifyProjectExtensionChange } from '../core/serialize';
import type { EditorStore } from '../core/store';
import type { DocumentState, Transform, Vec3 } from '../core/types';
import { PHYS_COLORS } from '../theme/tokens';
import { download, h, sanitizeFileName } from './dom';
import { getLang } from './i18n';
import { icon } from './icons';
import { t111, type Key111 } from './i18n111';
import type { Viewport } from './viewport';

export interface PhysicsHost {
  store: EditorStore;
  viewport(): Viewport;
  root: HTMLElement;
  toast(msg: string, holdMs?: number): void;
  projectName(): string;
}

const ROLE_KEY: Record<PhysRole, Key111> = { dynamic: 'roleDynamic', static: 'roleStatic', off: 'roleOff' };
const MAT_KEY: Record<PhysMaterial, Key111> = { wood: 'matWood', plastic: 'matPlastic', metal: 'matMetal', rubber: 'matRubber', ice: 'matIce' };
const KIND_KEY: Record<JointKind, Key111> = { hinge: 'jointHinge', fixed: 'jointFixed', spring: 'jointSpring' };
const fmt = (v: number, d = 2) => { const s = String(Math.round(v * 10 ** d) / 10 ** d); return getLang() === 'en' ? s : s.replace('.', ','); };
const numIn = (value: number, testid: string, label: string, on: (v: number) => void, extra: Record<string, string | number> = {}) => {
  const el = h('input', { type: 'number', class: 'num', value: String(value), 'data-testid': testid, 'aria-label': label, ...extra }) as HTMLInputElement;
  el.addEventListener('change', () => { const v = Number(el.value); if (Number.isFinite(v)) on(v); });
  return el;
};

export class PhysicsLab {
  phys: PhysicsDoc = emptyPhysics();
  rec: Recording | null = null;
  /** The document the recording was made from (a different one means the recording is stale). */
  private recDoc: DocumentState | null = null;
  frame = 0;
  playing = false;
  showTraces = true;
  private panel: HTMLElement | null = null;
  private overlay = new Group();
  private raf = 0;
  private lastTick = 0;
  private status = '';

  constructor(private host: PhysicsHost) {
    this.overlay.name = 'physics-overlay';
    registerProjectExtension({
      key: 'physics',
      save: () => {
        const ids = new Set(this.host.store.doc.objects.map((o) => o.id));
        const bodies = Object.fromEntries(Object.entries(this.phys.bodies).filter(([id]) => ids.has(id)));
        const joints = this.phys.joints.filter((j) => ids.has(j.a) && (j.b === null || ids.has(j.b)));
        const empty = !Object.keys(bodies).length && !joints.length && JSON.stringify(this.phys.settings) === JSON.stringify(emptyPhysics().settings);
        return empty ? undefined : { ...this.phys, bodies, joints };
      },
      load: (data) => {
        this.stopPreview();
        this.phys = data === undefined || data === null ? emptyPhysics() : validatePhysics(data);
        this.render();
      },
    });
    host.store.subscribe(() => {
      if (this.rec && this.recDoc && this.host.store.doc.objects !== this.recDoc.objects) { this.stopPreview(); this.status = t111('physStale'); }
      if (this.panel) this.render();
    });
  }

  private get vp() { return this.host.viewport(); }
  private changed() { notifyProjectExtensionChange(); this.render(); }

  get isOpen() { return !!this.panel; }

  toggle() { if (this.panel) this.close(); else this.open(); }
  open() {
    if (this.panel) return;
    this.panel = h('aside', { class: 'phys-panel', 'data-testid': 'physics-panel', role: 'dialog', 'aria-label': t111('physTitle') });
    this.host.root.append(this.panel);
    this.place();
    window.addEventListener('resize', this.place);
    if (!this.overlay.parent) this.vp.overlay.add(this.overlay);
    this.render();
  }
  /** Just below the toolbar, which wraps to more rows on narrow windows. */
  private place = () => {
    const bar = this.host.root.querySelector('.topbar');
    if (this.panel && bar) this.panel.style.top = `${Math.round(bar.getBoundingClientRect().bottom + 8)}px`;
  };
  close() {
    window.removeEventListener('resize', this.place);
    this.stopPreview();
    this.panel?.remove();
    this.panel = null;
    this.overlay.parent?.remove(this.overlay);
    this.vp.requestRender();
  }

  // ---------- model edits ----------
  setSettings(patch: Partial<PhysicsDoc['settings']>) {
    const s = { ...this.phys.settings, ...patch };
    s.gravity = Math.min(PHYS_LIMITS.maxGravity, Math.max(0, s.gravity));
    s.duration = Math.min(PHYS_LIMITS.maxDuration, Math.max(PHYS_LIMITS.minDuration, s.duration));
    this.phys = { ...this.phys, settings: s };
    this.changed();
  }
  setBody(ids: string[], patch: Partial<PhysBody>) {
    const bodies = { ...this.phys.bodies };
    for (const id of ids) {
      const o = ops.findObject(this.host.store.doc.objects, id);
      if (!o) continue;
      bodies[id] = { ...bodyOf(this.phys, o), ...patch };
    }
    this.phys = { ...this.phys, bodies };
    this.changed();
  }
  /** A joint on the selection: one shape joins the world, two shapes join each other. */
  addJoint(kind: JointKind, ids: string[] = this.host.store.selection): string | null {
    const objs = ids.map((id) => this.host.store.doc.objects.find((o) => o.id === id)).filter((o) => !!o);
    if (objs.length < 1 || objs.length > 2) { this.host.toast(t111('jointNeedSel')); return null; }
    const centre = (o: (typeof objs)[number]) => { const b = ops.selectionBounds(this.host.store.doc.objects, [o.id]); const c = b.getCenter(new Vector3()); return [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)] as Vec3; };
    const a = objs[0], b = objs[1] ?? null;
    const ca = centre(a);
    const id = `j${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
    const j: PhysJoint = { id, kind, a: a.id, b: b?.id ?? null, anchor: ca, axis: 'z' };
    if (kind === 'spring') {
      const cb: Vec3 = b ? centre(b) : [ca[0], ca[1], ca[2] + 40];
      j.anchor2 = cb;
      j.spring = { stiffness: 20, damping: 0.05, rest: +Math.hypot(cb[0] - ca[0], cb[1] - ca[1], cb[2] - ca[2]).toFixed(2) };
    }
    // A shape joined to something must move.
    const bodies = { ...this.phys.bodies, [a.id]: { ...bodyOf(this.phys, a), role: 'dynamic' as PhysRole } };
    this.phys = { ...this.phys, bodies, joints: [...this.phys.joints, j] };
    this.host.toast(t111('jointAdded'));
    this.changed();
    return id;
  }
  setJoint(id: string, patch: Partial<PhysJoint>) {
    this.phys = { ...this.phys, joints: this.phys.joints.map((j) => (j.id === id ? { ...j, ...patch } : j)) };
    this.changed();
  }
  deleteJoint(id: string) {
    this.phys = { ...this.phys, joints: this.phys.joints.filter((j) => j.id !== id) };
    this.changed();
  }

  /** Insert the example scene beside what is already there (one undo step) and take its physics. */
  insertExample() {
    const names = { ramp: t111('exRamp'), support: t111('exSupport'), stop: t111('exStop'), rubber: t111('exBallRubber'), metal: t111('exBallMetal'), wood: t111('exBallWood'), bob: t111('exBob'), post: t111('exPost'), table: t111('exTable'), block: t111('exBlock'), weight: t111('exWeight') };
    let made: ReturnType<typeof buildPhysicsExample> | null = null, dx = 0;
    this.host.store.run(`${t111('physExample')}: ${t111('physExampleName')}`, (d) => {
      const r = buildPhysicsExample({ ...d, objects: [] }, names);
      made = r;
      let objects = r.doc.objects;
      if (d.objects.length) {
        const old = ops.selectionBounds(d.objects, d.objects.map((o) => o.id)), box = ops.selectionBounds(objects, r.ids);
        dx = old.max.x - box.min.x + 30;
        objects = objects.map((o) => ({ ...o, transform: { ...o.transform, position: [o.transform.position[0] + dx, o.transform.position[1], o.transform.position[2]] as Vec3 } }));
      }
      return { ...d, objects: [...d.objects, ...objects] };
    });
    if (!made) return;
    const ex = made as ReturnType<typeof buildPhysicsExample>;
    const shift = (p: Vec3): Vec3 => [p[0] + dx, p[1], p[2]];
    this.phys = {
      v: 1, settings: { ...ex.physics.settings },
      bodies: { ...this.phys.bodies, ...ex.physics.bodies },
      joints: [...this.phys.joints, ...ex.physics.joints.map((j) => ({ ...j, id: `${j.id}-${Date.now().toString(36)}`, anchor: shift(j.anchor), ...(j.anchor2 ? { anchor2: shift(j.anchor2) } : {}) }))],
    };
    this.host.store.select([]);
    this.vp.fit();
    this.changed();
  }

  // ---------- run and playback ----------
  async run(): Promise<Recording | null> {
    this.stopPreview();
    this.status = t111('physLoading');
    this.render();
    let sim: typeof import('../core/physics-sim');
    let R: Awaited<ReturnType<typeof sim.loadRapier>>;
    try { sim = await import('../core/physics-sim'); R = await sim.loadRapier(); } catch { this.status = t111('physLoadFailed'); this.render(); return null; }
    this.status = t111('physRunning');
    this.render();
    await new Promise((r) => setTimeout(r, 0));
    const doc = this.host.store.doc;
    const rec = sim.simulate(R, doc, this.phys, { maxMs: 15000 });
    if (!rec.ids.length) { this.status = t111('physNothing'); this.render(); return rec; }
    this.rec = rec;
    this.recDoc = doc;
    this.frame = 0;
    this.status = [t111('physDone', rec.ids.length === 1 ? t111('physBodyOne') : t111('physBodyMany', rec.ids.length), fmt((rec.frames - 1) / rec.fps, 1), Math.round(rec.ms)), ...rec.notes.map((n) => t111(n.key as Key111, n.arg))].join(' · ');
    this.host.store.select([]);
    this.showFrame(0);
    this.render();
    return rec;
  }

  showFrame(f: number) {
    const rec = this.rec;
    if (!rec) return;
    this.frame = Math.max(0, Math.min(rec.frames - 1, Math.round(f)));
    const poses = new Map<string, Matrix4>();
    rec.ids.forEach((id, b) => poses.set(id, poseMatrix(rec, b, this.frame)));
    this.vp.setPosePreview(poses);
    this.drawOverlay();
    const slider = this.panel?.querySelector('[data-testid=phys-slider]') as HTMLInputElement | null;
    if (slider) slider.value = String(this.frame);
    const time = this.panel?.querySelector('[data-testid=phys-time]');
    if (time) time.textContent = `${fmt(this.frame / rec.fps, 2)} s`;
    this.vp.requestRender();
  }

  play() {
    if (!this.rec) return;
    if (this.frame >= this.rec.frames - 1) this.frame = 0;
    this.playing = true;
    this.lastTick = performance.now();
    const tick = (now: number) => {
      if (!this.playing || !this.rec) return;
      const adv = ((now - this.lastTick) / 1000) * this.rec.fps;
      if (adv >= 1) { this.lastTick = now; this.showFrame(this.frame + Math.floor(adv)); }
      if (this.frame >= this.rec.frames - 1) { this.pause(); return; }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    this.syncPlayButton();
  }
  pause() { this.playing = false; cancelAnimationFrame(this.raf); this.syncPlayButton(); }
  private syncPlayButton() {
    const b = this.panel?.querySelector('[data-testid=phys-play]');
    if (!b) return;
    b.replaceChildren(icon(this.playing ? 'pause' : 'play', 16), ` ${t111(this.playing ? 'physPause' : 'physPlay')}`);
    b.setAttribute('aria-pressed', String(this.playing));
  }

  /** Put every shape back where the document has it and forget the run. */
  stopPreview() {
    this.pause();
    const had = !!this.rec;
    this.rec = null;
    this.recDoc = null;
    this.frame = 0;
    // The project can be read before the viewport exists (autosave at start-up).
    if (!had || !this.host.viewport()) return;
    this.vp.setPosePreview(null);
    this.drawOverlay();
    this.vp.requestRender();
  }

  /** Move the moving shapes to where they are at the current frame, as one undo step. */
  applyFrame() {
    const rec = this.rec;
    if (!rec) return;
    const updates: Record<string, Transform> = {};
    rec.ids.forEach((id, b) => {
      const o = ops.findObject(this.host.store.doc.objects, id);
      if (o) updates[id] = transformAt(rec, b, this.frame, o.transform.scale);
    });
    this.stopPreview();
    this.host.store.run(t111('physApply'), (d) => ops.setTransforms(d, updates));
    this.host.toast(t111('physApplied'));
  }

  csv(): string {
    return this.rec ? recordingCsv(this.rec, (['csvT', 'csvBody', 'csvX', 'csvY', 'csvZ', 'csvVx', 'csvVy', 'csvVz', 'csvSpeed'] as Key111[]).map((k) => t111(k))) : '';
  }
  downloadCsv() {
    if (!this.rec) return;
    download(`${sanitizeFileName(this.host.projectName())}-physics.csv`, this.csv(), 'text/csv');
  }

  // ---------- overlay: paths and joints ----------
  private drawOverlay() {
    for (const c of [...this.overlay.children]) { this.overlay.remove(c); const l = c as Line; l.geometry?.dispose(); (l.material as LineBasicMaterial)?.dispose(); }
    if (!this.panel) return;
    const line = (pts: Vec3[], color: string, name: string) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pts.flat(), 3));
      const l = new Line(g, new LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }));
      l.renderOrder = 10;
      l.name = name;
      this.overlay.add(l);
    };
    const rec = this.rec;
    let traces = 0;
    if (rec && this.showTraces) {
      rec.ids.forEach((id, b) => {
        if (!this.phys.bodies[id]?.trace) return;
        const pts = tracePath(rec, b).slice(0, Math.ceil(this.frame / 2) + 1);
        if (pts.length >= 2) line(pts, PHYS_COLORS.traces[traces % PHYS_COLORS.traces.length], `trace-${id}`);
        traces++;
      });
    }
    // Joints: where their points are now (following the bodies during playback).
    const follow = (id: string | null, p: Vec3): Vec3 => {
      if (!rec || !id) return p;
      const b = rec.ids.indexOf(id);
      if (b < 0) return p;
      const m = poseMatrix(rec, b, this.frame).multiply(rec.start[b].clone().invert());
      const v = new Vector3(...p).applyMatrix4(m);
      return [v.x, v.y, v.z];
    };
    for (const j of this.phys.joints) {
      const p = follow(j.a, j.anchor);
      if (j.kind === 'spring') line([p, follow(j.b, j.anchor2 ?? j.anchor)], PHYS_COLORS.spring, `joint-${j.id}`);
      else {
        const d = j.kind === 'hinge' ? ({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } as Record<Axis, Vec3>)[j.axis] : [0, 0, 1];
        const r = j.kind === 'hinge' ? 14 : 5;
        line([[p[0] - d[0] * r, p[1] - d[1] * r, p[2] - d[2] * r], [p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r]], PHYS_COLORS.joint, `joint-${j.id}`);
      }
    }
    this.overlay.userData.traces = traces;
    this.panel.dataset.traces = String(traces);
    this.vp.requestRender();
  }

  // ---------- panel ----------
  render() {
    const panel = this.panel;
    if (!panel) return;
    const s = this.phys.settings, doc = this.host.store.doc;
    const sel = this.host.store.selection.filter((id) => doc.objects.some((o) => o.id === id));
    const matSel = (value: PhysMaterial, testid: string, label: string, on: (m: PhysMaterial) => void) => {
      const el = h('select', { 'data-testid': testid, 'aria-label': label }, ...MATERIAL_IDS.map((m) => h('option', { value: m, selected: m === value }, t111(MAT_KEY[m])))) as HTMLSelectElement;
      el.addEventListener('change', () => on(el.value as PhysMaterial));
      return el;
    };
    const ground = h('input', { type: 'checkbox', 'data-testid': 'phys-ground', checked: s.ground }) as HTMLInputElement;
    ground.addEventListener('change', () => this.setSettings({ ground: ground.checked }));
    const settings = h('div', { class: 'phys-grid' },
      h('label', {}, `${t111('physGravity')} `, numIn(s.gravity, 'phys-gravity', t111('physGravity'), (v) => this.setSettings({ gravity: v }), { min: 0, max: PHYS_LIMITS.maxGravity, step: 0.01 })),
      h('label', {}, `${t111('physDuration')} `, numIn(s.duration, 'phys-duration', t111('physDuration'), (v) => this.setSettings({ duration: v }), { min: PHYS_LIMITS.minDuration, max: PHYS_LIMITS.maxDuration, step: 0.5 })),
      h('label', {}, ground, ` ${t111('physGround')}`),
      h('label', {}, `${t111('physGroundMat')} `, matSel(s.groundMaterial, 'phys-ground-material', t111('physGroundMat'), (m) => this.setSettings({ groundMaterial: m }))));

    // The selected shape(s).
    let body: HTMLElement;
    const objs = sel.map((id) => doc.objects.find((o) => o.id === id)!).filter(Boolean);
    if (!objs.length) body = h('p', { class: 'about', 'data-testid': 'phys-select-hint' }, t111('physSelectHint'));
    else if (objs.every((o) => o.hole || o.hidden)) body = h('p', { class: 'about' }, t111('physHoleOff'));
    else {
      const o = objs[0], b = bodyOf(this.phys, o);
      const role = h('select', { 'data-testid': 'phys-role', 'aria-label': t111('physRole') }, ...(['dynamic', 'static', 'off'] as PhysRole[]).map((r) => h('option', { value: r, selected: r === b.role }, t111(ROLE_KEY[r])))) as HTMLSelectElement;
      role.addEventListener('change', () => this.setBody(sel, { role: role.value as PhysRole }));
      const v0 = b.v0 ?? [0, 0, 0];
      const vin = (i: 0 | 1 | 2) => numIn(v0[i], `phys-v0-${'xyz'[i]}`, `${t111('physV0')} ${'XYZ'[i]}`, (v) => { const n = [...(bodyOf(this.phys, o).v0 ?? [0, 0, 0])] as Vec3; n[i] = Math.max(-PHYS_LIMITS.maxSpeed, Math.min(PHYS_LIMITS.maxSpeed, v)); this.setBody(sel, { v0: n }); }, { step: 10 });
      const trace = h('input', { type: 'checkbox', 'data-testid': 'phys-trace', checked: !!b.trace }) as HTMLInputElement;
      trace.addEventListener('change', () => this.setBody(sel, { trace: trace.checked }));
      let mass = '';
      try { mass = `${t111('physMass')}: ${fmt(massOf(meshVolume(worldGeometry(o)), b.material), 1)} g`; } catch { mass = ''; }
      body = h('div', { class: 'phys-body', 'data-testid': 'phys-body' },
        h('div', { class: 'phys-name' }, objs.length > 1 ? `${o.name} (+${objs.length - 1})` : o.name),
        h('div', { class: 'phys-grid' },
          h('label', {}, `${t111('physRole')} `, role),
          h('label', {}, `${t111('physMaterial')} `, matSel(b.material, 'phys-material', t111('physMaterial'), (m) => this.setBody(sel, { material: m }))),
          h('label', { class: 'wide' }, `${t111('physV0')} `, vin(0), vin(1), vin(2)),
          h('label', {}, trace, ` ${t111('physTrace')}`),
          h('span', { class: 'about', 'data-testid': 'phys-mass' }, mass)));
    }

    // Joints.
    const nameOf = (id: string | null) => (id === null ? t111('jointWorld') : doc.objects.find((o) => o.id === id)?.name ?? '?');
    const jointRows = this.phys.joints.map((j) => {
      const vec3 = (p: Vec3, key: 'anchor' | 'anchor2', label: string) => h('span', { class: 'phys-vec' }, ...[0, 1, 2].map((i) => numIn(p[i], `joint-${key}-${'xyz'[i]}`, `${label} ${'XYZ'[i]}`, (v) => { const n = [...p] as Vec3; n[i] = v; this.setJoint(j.id, { [key]: n }); }, { step: 1 })));
      const extra: HTMLElement[] = [];
      if (j.kind === 'hinge') {
        const axis = h('select', { 'data-testid': 'joint-axis', 'aria-label': t111('jointAxis') }, ...(['x', 'y', 'z'] as Axis[]).map((a) => h('option', { value: a, selected: a === j.axis }, a.toUpperCase()))) as HTMLSelectElement;
        axis.addEventListener('change', () => this.setJoint(j.id, { axis: axis.value as Axis }));
        const motorOn = h('input', { type: 'checkbox', 'data-testid': 'joint-motor', checked: !!j.motor }) as HTMLInputElement;
        motorOn.addEventListener('change', () => this.setJoint(j.id, { motor: motorOn.checked ? { rpm: 30, torque: 0.5 } : undefined }));
        extra.push(h('label', {}, `${t111('jointAxis')} `, axis), h('label', {}, motorOn, ` ${t111('jointMotor')}`));
        if (j.motor) {
          const m = j.motor;
          extra.push(
            h('label', {}, `${t111('jointRpm')} `, numIn(m.rpm, 'joint-rpm', t111('jointRpm'), (v) => this.setJoint(j.id, { motor: { ...m, rpm: Math.max(-PHYS_LIMITS.maxRpm, Math.min(PHYS_LIMITS.maxRpm, v)) } }), { step: 5 })),
            h('label', {}, `${t111('jointTorque')} `, numIn(m.torque, 'joint-torque', t111('jointTorque'), (v) => this.setJoint(j.id, { motor: { ...m, torque: Math.max(0, Math.min(PHYS_LIMITS.maxTorque, v)) } }), { step: 0.05, min: 0 })));
        }
      }
      if (j.kind === 'spring' && j.spring) {
        const sp = j.spring;
        extra.push(
          h('label', {}, `${t111('jointStiffness')} `, numIn(sp.stiffness, 'joint-stiffness', t111('jointStiffness'), (v) => this.setJoint(j.id, { spring: { ...sp, stiffness: Math.max(0, Math.min(PHYS_LIMITS.maxStiffness, v)) } }), { step: 1, min: 0 })),
          h('label', {}, `${t111('jointDamping')} `, numIn(sp.damping, 'joint-damping', t111('jointDamping'), (v) => this.setJoint(j.id, { spring: { ...sp, damping: Math.max(0, Math.min(PHYS_LIMITS.maxDamping, v)) } }), { step: 0.01, min: 0 })),
          h('label', {}, `${t111('jointRest')} `, numIn(sp.rest, 'joint-rest', t111('jointRest'), (v) => this.setJoint(j.id, { spring: { ...sp, rest: Math.max(0, v) } }), { step: 1, min: 0 })));
      }
      return h('li', { class: 'phys-joint', 'data-testid': 'phys-joint', 'data-kind': j.kind },
        h('div', { class: 'row' }, h('strong', { class: 'grow' }, `${t111(KIND_KEY[j.kind])}: ${nameOf(j.a)} – ${nameOf(j.b)}`),
          h('button', { class: 'icon', 'data-testid': 'joint-delete', title: t111('jointDelete'), 'aria-label': t111('jointDelete'), onclick: () => this.deleteJoint(j.id) }, icon('trash', 16))),
        h('div', { class: 'phys-grid' }, h('label', { class: 'wide' }, `${t111('jointAnchor')} `, vec3(j.anchor, 'anchor', t111('jointAnchor'))),
          ...(j.kind === 'spring' ? [h('label', { class: 'wide' }, `${t111('jointAnchor2')} `, vec3(j.anchor2 ?? j.anchor, 'anchor2', t111('jointAnchor2')))] : []), ...extra));
    });
    const joints = h('div', { class: 'phys-joints' },
      h('div', { class: 'row' }, ...(['hinge', 'fixed', 'spring'] as JointKind[]).map((k) => h('button', { 'data-testid': `joint-add-${k}`, disabled: sel.length < 1 || sel.length > 2, title: t111('jointNeedSel'), onclick: () => this.addJoint(k) }, `+ ${t111(KIND_KEY[k])}`))),
      jointRows.length ? h('ul', { class: 'phys-joint-list' }, ...jointRows) : h('p', { class: 'about' }, t111('jointNone')));

    // Run and timeline.
    const rec = this.rec;
    const slider = h('input', { type: 'range', min: 0, max: rec ? rec.frames - 1 : 0, step: 1, value: String(this.frame), 'data-testid': 'phys-slider', 'aria-label': t111('physTime'), disabled: !rec }) as HTMLInputElement;
    slider.addEventListener('input', () => { this.pause(); this.showFrame(Number(slider.value)); });
    const traces = h('input', { type: 'checkbox', 'data-testid': 'phys-traces', checked: this.showTraces }) as HTMLInputElement;
    traces.addEventListener('change', () => { this.showTraces = traces.checked; this.drawOverlay(); });
    const timeline = h('div', { class: 'phys-timeline' },
      h('div', { class: 'row' },
        h('button', { 'data-testid': 'phys-play', disabled: !rec, 'aria-pressed': String(this.playing), onclick: () => (this.playing ? this.pause() : this.play()) }, icon(this.playing ? 'pause' : 'play', 16), ` ${t111(this.playing ? 'physPause' : 'physPlay')}`),
        slider, h('span', { class: 'phys-time', 'data-testid': 'phys-time' }, rec ? `${fmt(this.frame / rec.fps, 2)} s` : '')),
      h('div', { class: 'row wrap' },
        h('label', {}, traces, ` ${t111('physTraces')}`),
        h('button', { 'data-testid': 'phys-apply', disabled: !rec, onclick: () => this.applyFrame() }, t111('physApply')),
        h('button', { 'data-testid': 'phys-back', disabled: !rec, onclick: () => { this.stopPreview(); this.status = ''; this.render(); } }, t111('physBack')),
        h('button', { 'data-testid': 'phys-csv', disabled: !rec, onclick: () => this.downloadCsv() }, t111('physCsv'))));

    panel.replaceChildren(
      h('div', { class: 'row' }, h('h2', { class: 'grow' }, icon('physics', 18), ` ${t111('physTitle')}`),
        h('button', { 'data-testid': 'phys-example', onclick: () => this.insertExample() }, t111('physExample')),
        h('button', { class: 'icon', 'data-testid': 'phys-close', title: t111('physClose'), 'aria-label': t111('physClose'), onclick: () => this.close() }, icon('close', 16))),
      settings,
      h('h3', {}, t111('physSelection')), body,
      h('h3', {}, t111('physJoints')), joints,
      h('div', { class: 'row' }, h('button', { class: 'primary', 'data-testid': 'phys-run', onclick: () => void this.run() }, t111('physRun')),
        h('span', { class: 'about grow', 'data-testid': 'phys-status', role: 'status' }, this.status)),
      timeline,
      h('p', { class: 'about small' }, t111('physNote')));
    panel.dataset.frames = String(rec?.frames ?? 0);
    this.drawOverlay();
  }

  /** Centre of a recorded body at the current frame (tests and the CSV use the same). */
  centreNow(id: string): Vec3 | null {
    const rec = this.rec;
    if (!rec) return null;
    const b = rec.ids.indexOf(id);
    return b < 0 ? null : centreAt(rec, b, this.frame);
  }
}
