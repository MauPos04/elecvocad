/**
 * 1.9.0 3D editor tools in the viewport: freehand / line / curve drawing on the workplane, measuring between
 * two points, and putting the selection on a face. Each tool takes over left clicks until it ends.
 */
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Matrix4, Points, PointsMaterial, Vector3 } from 'three';
import { currentTheme, hexToInt } from '../theme';
import { simplify, type Pt } from '../core/sketch';
import { measure, type Measurement, type SketchInput } from '../core/tools3d';
import type { Vec3 } from '../core/types';
import type { FaceHit, Viewport, ViewportTool } from './viewport';

export type DrawKind = 'free' | 'line' | 'curve';

const selColor = () => hexToInt(currentTheme().scene.select);

function lineObject(pts: Vector3[], matrix?: Matrix4): Line {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z])), 3));
  const l = new Line(g, new LineBasicMaterial({ color: selColor(), depthTest: false }));
  l.renderOrder = 20;
  l.raycast = () => {};
  if (matrix) { l.matrixAutoUpdate = false; l.matrix.copy(matrix); }
  return l;
}
function pointsObject(pts: Vector3[], matrix?: Matrix4): Points {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z])), 3));
  const p = new Points(g, new PointsMaterial({ color: selColor(), size: 7, sizeAttenuation: false, depthTest: false }));
  p.renderOrder = 21;
  p.raycast = () => {};
  if (matrix) { p.matrixAutoUpdate = false; p.matrix.copy(matrix); }
  return p;
}
function clearOverlay(vp: Viewport) {
  vp.overlay.traverse((o) => { const x = o as Line; if (x.geometry) x.geometry.dispose(); if (x.material) (x.material as LineBasicMaterial).dispose(); });
  vp.overlay.clear();
  vp.requestRender();
}

/** Closing distance for a drawn outline: 2 mm, or a tenth of the drawing's size when it is large. */
export function closeDistance(pts: Pt[]): number {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  return Math.max(2, diag * 0.1);
}

export class DrawTool implements ViewportTool {
  private pts: Pt[] = [];
  private cursor: Pt | null = null;
  private drawing = false;
  private frame: Matrix4;
  readonly captureUp: boolean;
  constructor(private vp: Viewport, readonly kind: DrawKind, private done: (input: SketchInput | null, frame: Matrix4) => void) {
    this.frame = vp.workplaneMatrix();
    this.captureUp = kind === 'free';
  }
  private here(e: MouseEvent): Pt | null { return this.vp.workplanePoint(e.clientX, e.clientY, this.kind !== 'free'); }
  private redraw() {
    clearOverlay(this.vp);
    const pts = [...this.pts, ...(this.cursor && this.kind !== 'free' ? [this.cursor] : [])].map(([x, y]) => new Vector3(x, y, 0.05));
    if (pts.length >= 2) this.vp.overlay.add(lineObject(pts, this.frame));
    if (this.kind !== 'free' && this.pts.length) this.vp.overlay.add(pointsObject(this.pts.map(([x, y]) => new Vector3(x, y, 0.05)), this.frame));
    this.vp.requestRender();
  }
  down(e: PointerEvent) {
    const p = this.here(e);
    if (!p) return;
    if (this.kind === 'free') { this.drawing = true; this.pts = [p]; this.redraw(); return; }
    if (this.pts.length >= 3 && Math.hypot(p[0] - this.pts[0][0], p[1] - this.pts[0][1]) <= closeDistance(this.pts) * 0.5) { this.finish(true); return; }
    const last = this.pts[this.pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) this.pts.push(p);
    this.redraw();
  }
  move(e: PointerEvent) {
    const p = this.here(e);
    if (!p) return;
    if (this.kind === 'free') {
      if (!this.drawing) return;
      const last = this.pts[this.pts.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.4) { this.pts.push(p); this.redraw(); }
      return;
    }
    this.cursor = p;
    if (this.pts.length) this.redraw();
  }
  up() {
    if (this.kind !== 'free' || !this.drawing) return;
    this.drawing = false;
    const pts = simplify(this.pts, 0.25);
    if (pts.length < 2) { this.pts = []; this.redraw(); return; }
    const closed = pts.length >= 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= closeDistance(pts);
    if (closed) pts.pop();
    this.pts = pts;
    this.finish(closed);
  }
  dbl() { if (this.kind !== 'free') this.finish(this.pts.length >= 3); }
  /** Enter: finish (closed when there are three or more points). */
  finish(closed = this.pts.length >= 3) {
    const pts = this.pts;
    this.pts = [];
    clearOverlay(this.vp);
    if (pts.length < 2) { this.done(null, this.frame); return; }
    this.done({ points: pts, closed, smooth: this.kind === 'curve', width: 2 }, this.frame);
  }
  end() { clearOverlay(this.vp); }
}

/** Snap a face hit to the nearest corner of its triangle when it is within `px` pixels on screen. */
export function snapToCorner(vp: Viewport, hit: FaceHit, clientX: number, clientY: number, px = 10): Vec3 {
  let best: Vec3 = hit.point, bd = px;
  for (const c of hit.triangle) {
    const s = vp.worldToScreen(c);
    const d = Math.hypot(s.x - clientX, s.y - clientY);
    if (d < bd) { bd = d; best = c.map((v) => Math.round(v * 1000) / 1000) as Vec3; }
  }
  return best;
}

export class MeasureTool implements ViewportTool {
  private a: Vec3 | null = null;
  result: Measurement | null = null;
  constructor(private vp: Viewport, private changed: (m: Measurement | null) => void) {}
  private pick(e: MouseEvent): Vec3 | null {
    const hit = this.vp.pickFace(e.clientX, e.clientY);
    if (hit) return snapToCorner(this.vp, hit, e.clientX, e.clientY);
    const p = this.vp.workplanePoint(e.clientX, e.clientY, true);
    if (!p) return null;
    const w = new Vector3(p[0], p[1], 0).applyMatrix4(this.vp.workplaneMatrix());
    return [w.x, w.y, w.z].map((v) => Math.round(v * 1000) / 1000) as Vec3;
  }
  private draw(points: Vec3[]) {
    clearOverlay(this.vp);
    const v = points.map((p) => new Vector3(...p));
    if (v.length >= 2) this.vp.overlay.add(lineObject(v));
    if (v.length) this.vp.overlay.add(pointsObject(v));
    this.vp.requestRender();
  }
  /** Measure between two given points (also used by keyboard-free tests). */
  set(a: Vec3, b: Vec3) {
    this.a = null;
    this.result = measure(a, b);
    this.draw([a, b]);
    this.changed(this.result);
  }
  up(e: PointerEvent) {
    const p = this.pick(e);
    if (!p) return;
    if (!this.a) { this.a = p; this.result = null; this.draw([p]); this.changed(null); return; }
    this.set(this.a, p);
  }
  end() { clearOverlay(this.vp); this.changed(null); }
}

export class FaceTool implements ViewportTool {
  constructor(private vp: Viewport, private done: (hit: FaceHit | null) => void) {}
  up(e: PointerEvent) { this.done(this.vp.pickFace(e.clientX, e.clientY)); }
}
