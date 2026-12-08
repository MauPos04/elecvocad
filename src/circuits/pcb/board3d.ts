/**
 * 3D board (1.10.0, ADR 0020): the substrate with its holes, both copper/mask/silkscreen sides as textures, and a
 * generic body per footprint (box, cylinder, axial or domed). Frame: X = board x, Z = board y (towards the viewer),
 * Y up; the bottom face of the board is at Y = 0 and its top at Y = PCB_THICK. Pure scene building, no renderer.
 * The bodies are simple own shapes sized from the footprint and the part's variant, not manufacturer models.
 */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial,
  Path, PlaneGeometry, Shape as TShape, SRGBColorSpace, Vector2,
} from 'three';
import { PCB3D_COLORS } from '../../theme';
import { MOUNT_HOLE, fpWorld, type Board, type Connectivity, type Layer } from './board';
import type { Body3d } from './footprints';

export const PCB_THICK = 1.6;

export interface Board3d { group: Group; bodies: number; holes: number; dispose(): void }
/** Paints one side of the board (2D canvas) for the texture; omitted where there is no canvas (unit tests). */
export type SidePainter = (side: Layer) => HTMLCanvasElement | null;

export function buildBoard3d(b: Board, paint?: SidePainter): Board3d {
  const group = new Group();
  group.name = 'pcb-3d';
  const geos: BufferGeometry[] = [];
  const mats: MeshStandardMaterial[] = [];
  const texs: CanvasTexture[] = [];
  const mat = (c: string, metal = false) => { const m = new MeshStandardMaterial({ color: c, roughness: metal ? 0.35 : 0.6, metalness: metal ? 0.6 : 0 }); mats.push(m); return m; };
  const { w, h } = b.pcb;

  // Substrate: the board outline extruded 1.6 mm, every drilled hole cut through.
  const shape = new TShape([new Vector2(0, 0), new Vector2(w, 0), new Vector2(w, h), new Vector2(0, h)]);
  const holes: [number, number, number][] = [
    ...b.pads.filter((p) => p.drill > 0).map((p) => [p.X, p.Y, p.drill / 2] as [number, number, number]),
    ...b.vias.map((v) => [v.x, v.y, v.drill / 2] as [number, number, number]),
    ...b.holes.map(([x, y]) => [x, y, MOUNT_HOLE.drill / 2] as [number, number, number]),
  ];
  for (const [x, y, r] of holes) { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); shape.holes.push(p); }
  const sub = new ExtrudeGeometry(shape, { depth: PCB_THICK, bevelEnabled: false, curveSegments: 10 });
  // Extruded in XY with depth along +Z: turn it so board y runs along +Z and the thickness along +Y.
  sub.rotateX(Math.PI / 2);
  sub.translate(0, PCB_THICK, 0);
  geos.push(sub);
  const substrate = new Mesh(sub, mat(PCB3D_COLORS.edge));
  substrate.name = 'pcb-substrate';
  group.add(substrate);

  // Both faces: a thin plane with the painted side (mask, copper, silkscreen), just off the substrate.
  for (const side of ['F', 'B'] as Layer[]) {
    const canvas = paint?.(side) ?? null;
    const m = mat(PCB3D_COLORS.mask);
    if (canvas) { const t = new CanvasTexture(canvas); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; texs.push(t); m.map = t; m.color.set(PCB3D_COLORS.white); m.transparent = true; m.alphaTest = 0.5; }
    const g = new PlaneGeometry(w, h);
    geos.push(g);
    const face = new Mesh(g, m);
    face.name = side === 'F' ? 'pcb-top' : 'pcb-bottom';
    face.rotation.x = side === 'F' ? -Math.PI / 2 : Math.PI / 2;
    // The bottom face, seen from below, shows the board mirrored like the real one.
    if (side === 'B') face.rotation.z = Math.PI;
    face.position.set(w / 2, side === 'F' ? PCB_THICK + 0.02 : -0.02, h / 2);
    group.add(face);
  }

  // Part bodies.
  let bodies = 0;
  for (const f of b.fps) {
    const body = f.fp.body;
    if (!body) continue;
    const mesh = bodyMesh(body, mat(PCB3D_COLORS[body.color], body.color === 'metal'), geos);
    const [X, Y] = fpWorld(f.place, body.x, body.y);
    const lift = (body.z ?? 0) + (body.kind === 'axial' ? 0 : body.h / 2);
    mesh.position.set(X, f.side === 'B' ? -lift : PCB_THICK + lift, Y);
    mesh.rotation.y = (-f.place.rot * Math.PI) / 180;
    if (f.side === 'B') mesh.rotation.x = Math.PI;
    mesh.name = `body-${f.ref}`;
    mesh.userData.ref = f.ref;
    group.add(mesh);
    bodies++;
  }
  return {
    group, bodies, holes: holes.length,
    dispose() { for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); for (const t of texs) t.dispose(); },
  };
}

function bodyMesh(bd: Body3d, m: MeshStandardMaterial, geos: BufferGeometry[]): Mesh {
  let g: BufferGeometry;
  if (bd.kind === 'box') g = new BoxGeometry(bd.w, bd.h, bd.d);
  else if (bd.kind === 'cyl') g = new CylinderGeometry(bd.w / 2, bd.w / 2, bd.h, 28);
  else if (bd.kind === 'axial') { g = new CylinderGeometry(bd.d / 2, bd.d / 2, bd.w, 20); g.rotateZ(Math.PI / 2); }
  else {
    // Dome: a cylinder with a half-sphere on top, as one lathe profile (centred on its height).
    const r = bd.w / 2, cyl = Math.max(0, bd.h - r), pts: Vector2[] = [new Vector2(0, 0), new Vector2(r, 0), new Vector2(r, cyl)];
    for (let i = 1; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); pts.push(new Vector2(r * Math.cos(a), cyl + r * Math.sin(a))); }
    g = new LatheGeometry(pts, 28);
    g.translate(0, -bd.h / 2, 0);
  }
  geos.push(g);
  return new Mesh(g, m);
}

/** Paint one side of the board on a 2D canvas (top view; the bottom side as seen from below). */
export function paintSide(b: Board, con: Connectivity, side: Layer, pxPerMm = 12, colors: { mask: string; copper: string; silk: string; hole: string } = PCB3D_COLORS): HTMLCanvasElement {
  const { w, h } = b.pcb;
  const c = document.createElement('canvas');
  c.width = Math.max(16, Math.round(w * pxPerMm)); c.height = Math.max(16, Math.round(h * pxPerMm));
  const x = c.getContext('2d')!;
  x.scale(c.width / w, c.height / h);
  x.fillStyle = colors.mask;
  x.fillRect(0, 0, w, h);
  // Copper of this side on its own canvas: pours, cut by their knock-outs, then pads, tracks and vias.
  const cu = document.createElement('canvas');
  cu.width = c.width; cu.height = c.height;
  const y = cu.getContext('2d')!;
  y.scale(c.width / w, c.height / h);
  y.fillStyle = colors.copper; y.strokeStyle = colors.copper; y.lineCap = 'round'; y.lineJoin = 'round';
  const poly = (ctx: CanvasRenderingContext2D, pts: [number, number][]) => { ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); };
  b.pours.forEach((bp) => { if (bp.pour.layer === side && bp.net >= 0 && bp.outline.length >= 3) { poly(y, bp.outline); y.fill(); } });
  y.globalCompositeOperation = 'destination-out';
  for (const bp of b.pours) if (bp.pour.layer === side && bp.net >= 0) {
    for (const p of b.pads) if (p.layers.includes(side) && p.net !== bp.net) { y.beginPath(); y.arc(p.X, p.Y, Math.max(p.W, p.H) / 2 + bp.clearance, 0, Math.PI * 2); y.fill(); }
    b.pcb.tracks.forEach((t, i) => { if (t.layer === side && con.trackNet[i] !== bp.net) { y.lineWidth = t.w + 2 * bp.clearance; y.beginPath(); t.pts.forEach(([px, py], k) => (k ? y.lineTo(px, py) : y.moveTo(px, py))); y.stroke(); } });
    b.vias.forEach((v, i) => { if (con.viaNet[i] !== bp.net) { y.beginPath(); y.arc(v.x, v.y, v.d / 2 + bp.clearance, 0, Math.PI * 2); y.fill(); } });
  }
  y.globalCompositeOperation = 'source-over';
  for (const p of b.pads) if (p.layers.includes(side)) {
    if (p.shape === 'circle') { y.beginPath(); y.arc(p.X, p.Y, p.W / 2, 0, Math.PI * 2); y.fill(); } else y.fillRect(p.X - p.W / 2, p.Y - p.H / 2, p.W, p.H);
  }
  for (const t of b.pcb.tracks) if (t.layer === side) { y.lineWidth = t.w; y.beginPath(); t.pts.forEach(([px, py], k) => (k ? y.lineTo(px, py) : y.moveTo(px, py))); y.stroke(); }
  for (const v of b.vias) { y.beginPath(); y.arc(v.x, v.y, v.d / 2, 0, Math.PI * 2); y.fill(); }
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.drawImage(cu, 0, 0);
  x.scale(c.width / w, c.height / h);
  // Silkscreen of the parts on this side.
  x.strokeStyle = colors.silk; x.lineWidth = 0.18; x.lineCap = 'round';
  for (const f of b.fps) if (f.side === side) {
    for (const [x1, y1, x2, y2] of f.fp.lines) { const a = fpWorld(f.place, x1, y1), q = fpWorld(f.place, x2, y2); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(q[0], q[1]); x.stroke(); }
    for (const [cx, cy, r] of f.fp.circles) { const a = fpWorld(f.place, cx, cy); x.beginPath(); x.arc(a[0], a[1], r, 0, Math.PI * 2); x.stroke(); }
  }
  // Holes show through (transparent, cut away by alphaTest).
  x.globalCompositeOperation = 'destination-out';
  for (const p of b.pads) if (p.drill > 0) { x.beginPath(); x.arc(p.X, p.Y, p.drill / 2, 0, Math.PI * 2); x.fill(); }
  for (const v of b.vias) { x.beginPath(); x.arc(v.x, v.y, v.drill / 2, 0, Math.PI * 2); x.fill(); }
  for (const [hx, hy] of b.holes) { x.beginPath(); x.arc(hx, hy, MOUNT_HOLE.drill / 2, 0, Math.PI * 2); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  if (side === 'B') {
    // Seen from below the board is mirrored left to right.
    const m = document.createElement('canvas');
    m.width = c.width; m.height = c.height;
    const mx = m.getContext('2d')!;
    mx.translate(c.width, 0); mx.scale(-1, 1); mx.drawImage(c, 0, 0);
    return m;
  }
  return c;
}
