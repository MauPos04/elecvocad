/**
 * Circuit3DView: a three.js view of the CircuitDoc (the 2D canvas stays the editor of record).
 * Renders on demand (document change, camera move, resize, simulation frame); nothing runs while hidden.
 */
import { Box3, Box3Helper, Raycaster, Vector2, DirectionalLight, Group, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, Vector3, WebGLRenderer, MeshStandardMaterial } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CircuitDoc } from '../circuits/model';
import type { FrameView } from '../circuits/sim/engine';
import { C, col, MaterialCache, scene3d } from './colors3d';
import { mountMap, partKey, partPlacement, type MountMap } from './layout';
import { modelFor, type FrameExtra, type PartModel } from './models';
import { wireModel } from './models/wire';
import { disposeTree } from './models/util';

export type CameraPreset = 'top' | 'iso' | 'front';
export interface View3DStats { parts: number; wires: number; meshes: number; calls: number; triangles: number; fps: number; frames: number; l13: number; selected: number; zoomPct: number }

interface Entry { key: string; model: PartModel }

export class Circuit3DView {
  readonly canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(35, 1, 1, 5000);
  private controls: OrbitControls;
  private mats = new MaterialCache();
  private partsRoot = new Group();
  private wiresRoot = new Group();
  private selRoot = new Group();
  private table: Mesh;
  private hemi: HemisphereLight;
  private key: DirectionalLight;
  private fill: DirectionalLight;
  private entries = new Map<string, Entry>();
  private doc: CircuitDoc = { v: 1, parts: [], wires: [] };
  private map: MountMap = new Map();
  private selection: string[] = [];
  private pending = 0;
  private ro: ResizeObserver;
  private up: () => void = () => undefined;
  private frameTimes: number[] = [];
  private frames = 0;
  private fitted = false;
  private preset: CameraPreset = 'iso';
  private fitDist = 1;
  /** Called when the camera changes (zoom percentage in the status bar). */
  onCamera: (() => void) | null = null;
  /** A push button was pressed/released with the pointer in the 3D view (simulation input). */
  onPress: ((partId: string, down: boolean) => void) | null = null;
  private pressedId: string | null = null;
  private ray = new Raycaster();

  constructor(readonly host: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.canvas = this.renderer.domElement;
    this.canvas.dataset.testid = 'cx-3d-canvas';
    this.canvas.className = 'cx-3d-canvas';
    host.prepend(this.canvas);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 20;
    this.controls.maxDistance = 2500;
    this.controls.addEventListener('change', () => { this.requestRender(); this.onCamera?.(); });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.onPress) return;
      const id = this.pickButton(e);
      if (!id) return;
      this.pressedId = id;
      e.stopImmediatePropagation();
      this.canvas.setPointerCapture?.(e.pointerId);
      this.onPress(id, true);
    }, true);
    this.up = () => { if (this.pressedId) { const id = this.pressedId; this.pressedId = null; this.onPress?.(id, false); } };
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.up);
    this.hemi = new HemisphereLight();
    this.key = new DirectionalLight();
    this.key.position.set(-120, 260, 180);
    this.fill = new DirectionalLight();
    this.fill.position.set(200, 120, -160);
    this.table = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({ roughness: 0.95, metalness: 0 }));
    this.table.rotation.x = -Math.PI / 2;
    this.table.position.y = -0.05;
    this.table.name = 'table';
    this.scene.add(this.hemi, this.key, this.fill, this.table, this.partsRoot, this.wiresRoot, this.selRoot);
    this.applyTheme();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  private applyTheme() {
    const s = scene3d();
    this.scene.background = col(s.background);
    this.hemi.color.copy(col(s.lightSky));
    this.hemi.groundColor.copy(col(s.lightGround));
    this.hemi.intensity = 1.6;
    this.key.color.copy(col(s.lightKey));
    this.key.intensity = 1.9;
    this.fill.color.copy(col(s.lightFill));
    this.fill.intensity = 0.6;
    (this.table.material as MeshStandardMaterial).color.copy(col(s.plane));
  }

  /** Theme or colour scheme changed: rebuild every model with the new tokens. */
  refreshTheme() {
    this.applyTheme();
    this.clearParts();
    this.mats.dispose();
    this.build();
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.fitted && this.doc.parts.length) this.fit();
    this.requestRender();
  }

  setDoc(doc: CircuitDoc) {
    this.doc = doc;
    this.build();
    if (!this.fitted && doc.parts.length && this.host.clientWidth) this.fit();
  }

  private clearParts() {
    for (const e of this.entries.values()) { disposeTree(e.model.group); e.model.dispose?.(); this.partsRoot.remove(e.model.group); }
    this.entries.clear();
  }

  private build() {
    const doc = this.doc;
    this.map = mountMap(doc);
    const seen = new Set<string>();
    for (const p of doc.parts) {
      seen.add(p.id);
      const key = partKey(p, this.map);
      const cur = this.entries.get(p.id);
      if (cur && cur.key === key) continue;
      if (cur) { disposeTree(cur.model.group); cur.model.dispose?.(); this.partsRoot.remove(cur.model.group); }
      const model = modelFor(p.type)(p, { mats: this.mats, map: this.map });
      const pl = partPlacement(p, this.map);
      model.group.position.set(...pl.position);
      model.group.rotation.y = pl.rotationY;
      model.group.name = `part-${p.type}`;
      model.group.userData.partId = p.id;
      model.group.userData.type = p.type;
      this.partsRoot.add(model.group);
      this.entries.set(p.id, { key, model });
    }
    for (const [id, e] of this.entries) if (!seen.has(id)) { disposeTree(e.model.group); e.model.dispose?.(); this.partsRoot.remove(e.model.group); this.entries.delete(id); }
    // Wires are cheap: rebuild them all.
    for (const g of [...this.wiresRoot.children]) { disposeTree(g); this.wiresRoot.remove(g); }
    for (const w of doc.wires) this.wiresRoot.add(wireModel(doc, w, this.map, this.mats));
    this.sizeTable();
    this.renderSelection();
    this.requestRender();
  }

  private sceneBox(): Box3 {
    const b = new Box3();
    b.expandByObject(this.partsRoot);
    b.expandByObject(this.wiresRoot);
    return b;
  }
  private sizeTable() {
    const b = this.sceneBox();
    const c = b.isEmpty() ? new Vector3() : b.getCenter(new Vector3());
    const s = b.isEmpty() ? 4000 : Math.max(4000, (b.max.x - b.min.x) * 30, (b.max.z - b.min.z) * 30);
    this.table.scale.set(s, s, 1);
    this.table.position.set(c.x, -0.05, c.z);
  }

  setSelection(ids: string[]) { this.selection = ids; this.renderSelection(); this.requestRender(); }
  private renderSelection() {
    for (const c of [...this.selRoot.children]) { (c as Box3Helper).geometry.dispose(); this.selRoot.remove(c); }
    for (const id of this.selection) {
      const e = this.entries.get(id);
      if (!e) continue;
      const bb = new Box3().setFromObject(e.model.group);
      bb.expandByScalar(0.6);
      const helper = new Box3Helper(bb, col(C.select));
      helper.name = 'selection';
      this.selRoot.add(helper);
    }
  }

  /** Simulation frame (null = stopped). Mirrors CircuitWorkspace.paintSim. */
  applyFrame(v: FrameView | null, extra: FrameExtra = {}) {
    for (const p of this.doc.parts) {
      const e = this.entries.get(p.id);
      if (!e?.model.update) continue;
      if (!v) e.model.update(undefined, false);
      else if (p.type === 'ev1') e.model.update(undefined, true, { ...extra, boardD13: v.result.pinVoltage(p.id, 'D13') / 5 });
      else e.model.update(v.parts.get(p.id), true, extra);
    }
    this.requestRender();
  }

  /** Part id of the push button under the pointer, if any. */
  pickButton(e: { clientX: number; clientY: number }): string | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)), this.camera);
    const hit = this.ray.intersectObjects(this.partsRoot.children, true)[0];
    let o: import("three").Object3D | null = hit?.object ?? null;
    while (o && !o.userData.partId) o = o.parent;
    return o && o.userData.type === 'button' ? (o.userData.partId as string) : null;
  }
  /** Screen position of a part (tests). */
  partScreen(id: string): { x: number; y: number } | null {
    const e = this.entries.get(id);
    if (!e) return null;
    const c = new Box3().setFromObject(e.model.group).getCenter(new Vector3()).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((c.x + 1) / 2) * r.width, y: r.top + ((1 - c.y) / 2) * r.height };
  }

  /** Frame the whole circuit from the current preset direction. */
  fit() {
    const b = this.sceneBox();
    const center = b.isEmpty() ? new Vector3() : b.getCenter(new Vector3());
    const size = b.isEmpty() ? new Vector3(100, 20, 100) : b.getSize(new Vector3());
    const radius = Math.max(30, size.length() / 2);
    const dist = radius / Math.sin((this.camera.fov * Math.PI) / 360) * (this.camera.aspect < 1 ? 1.5 : 1.0) * 0.9;
    const dir = this.preset === 'top' ? new Vector3(0, 1, 0.0001) : this.preset === 'front' ? new Vector3(0, 0.12, 1) : new Vector3(-0.45, 0.75, 0.85);
    dir.normalize();
    this.fitDist = dist;
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.camera.near = Math.max(0.5, dist / 100);
    this.camera.far = dist * 20;
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.controls.update();
    this.fitted = true;
    this.requestRender();
    this.onCamera?.();
  }
  /** Distance to the orbit target relative to the fitted distance: 100 % = whole circuit framed. */
  get zoomPct() { return Math.round((this.fitDist / Math.max(1e-6, this.camera.position.distanceTo(this.controls.target))) * 100); }
  zoomBy(f: number) {
    const d = this.camera.position.distanceTo(this.controls.target);
    const nd = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, d / f));
    this.camera.position.sub(this.controls.target).setLength(nd).add(this.controls.target);
    this.controls.update();
    this.requestRender();
    this.onCamera?.();
  }
  setPreset(p: CameraPreset) { this.preset = p; this.fit(); }
  reset() { this.setPreset('iso'); }

  requestRender() {
    if (this.pending) return;
    this.pending = requestAnimationFrame(() => { this.pending = 0; this.render(); });
  }
  render() {
    const t = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    this.frameTimes.push(t);
    if (this.frameTimes.length > 60) this.frameTimes.shift();
  }

  /** Test/diagnostic numbers (no DOM state). */
  stats(): View3DStats {
    let meshes = 0;
    this.scene.traverse((o) => { if ((o as Mesh).isMesh) meshes++; });
    const ft = this.frameTimes;
    const fps = ft.length > 1 ? ((ft.length - 1) * 1000) / (ft[ft.length - 1] - ft[0]) : 0;
    const ev = [...this.entries.values()].find((e) => e.model.group.userData.type === 'ev1');
    return { parts: this.entries.size, wires: this.wiresRoot.children.length, meshes, calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles,
      fps: Math.round(fps * 10) / 10, frames: this.frames, l13: Number(ev?.model.group.userData.l13 ?? 0), selected: this.selRoot.children.length, zoomPct: this.zoomPct };
  }
  /** Visual state of every part (tests): LED state/brightness/emissive, resistor bands. */
  partVisuals(): Record<string, PartVisual> {
    const out: Record<string, PartVisual> = {};
    for (const [id, e] of this.entries) { const u = e.model.group.userData; out[id] = { type: u.type, state: u.state, brightness: u.brightness, emissive: u.emissive, bands: u.bands, pressed: u.pressed, pos: u.pos, degrees: u.degrees, angle: u.angle, rgb: u.rgb }; }
    return out;
  }
  /** Part ids with their 3D world position (tests). */
  partPositions(): Record<string, [number, number, number]> {
    const out: Record<string, [number, number, number]> = {};
    for (const [id, e] of this.entries) out[id] = e.model.group.position.toArray() as [number, number, number];
    return out;
  }

  dispose() {
    cancelAnimationFrame(this.pending);
    this.ro.disconnect();
    window.removeEventListener('pointerup', this.up);
    window.removeEventListener('pointercancel', this.up);
    this.controls.dispose();
    this.clearParts();
    for (const g of [...this.wiresRoot.children]) disposeTree(g);
    this.mats.dispose();
    this.table.geometry.dispose();
    (this.table.material as MeshStandardMaterial).dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}

export interface PartVisual { type: string; state?: string; brightness?: number; emissive?: number; bands?: string[]; pressed?: boolean; pos?: number; degrees?: number; angle?: number; rgb?: number[] }
