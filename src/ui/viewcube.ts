/**
 * View cube + compass (design v2, P1). An SVG cube that follows the camera:
 * click a face, edge or corner to orient the view; drag to orbit; keyboard:
 * arrows orbit, Home = home view, Enter = the highlighted region.
 */
import {
  FACE_LABELS_EN, FACE_LABELS_ES, cubeTiles, directionForRegion, nearestRegion, normalize, projectPoint, regionKey,
  regionLabel, type Region, type V3,
} from './viewcube-math';

const SVG = 'http://www.w3.org/2000/svg';
const W = 124;
const H = 136;
const SCALE = 31;
const CX = W / 2;
const CY = 60;

export interface ViewCubeOptions {
  onPick(dir: V3, region: Region): void;
  onOrbit(dxPx: number, dyPx: number): void;
  onHome(): void;
  lang: 'es' | 'en';
  ariaLabel: string;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

export class ViewCube {
  readonly el: HTMLDivElement;
  private root: SVGSVGElement;
  private last = '';
  private dir: V3 = [0.55, -1, 0.85];
  private drag: { x: number; y: number; moved: boolean; region: string | null } | null = null;

  constructor(private opts: ViewCubeOptions) {
    this.el = document.createElement('div');
    this.el.className = 'viewcube';
    this.el.setAttribute('data-testid', 'viewcube');
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', opts.ariaLabel);
    this.el.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown Home Enter');
    this.root = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
    this.el.append(this.root);
    this.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      // Remember the tile under the pointer now: with pointer capture, pointerup targets the container.
      const region = (e.target as Element).closest?.('[data-region]')?.getAttribute('data-region') ?? null;
      this.drag = { x: e.clientX, y: e.clientY, moved: false, region };
      this.el.setPointerCapture?.(e.pointerId);
    });
    this.el.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 3) return;
      d.moved = true;
      d.x = e.clientX; d.y = e.clientY;
      this.opts.onOrbit(dx, dy);
    });
    this.el.addEventListener('pointerup', (e) => {
      const d = this.drag;
      this.drag = null;
      void e;
      if (!d || d.moved || !d.region) return;
      const r = d.region.split(',').map(Number) as Region;
      this.opts.onPick(directionForRegion(r), r);
    });
    this.el.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 45 : 15;
      const px = (deg: number) => (deg * Math.PI / 180) / 0.01;
      if (e.key === 'ArrowLeft') this.opts.onOrbit(-px(step), 0);
      else if (e.key === 'ArrowRight') this.opts.onOrbit(px(step), 0);
      else if (e.key === 'ArrowUp') this.opts.onOrbit(0, px(step));
      else if (e.key === 'ArrowDown') this.opts.onOrbit(0, -px(step));
      else if (e.key === 'Home') this.opts.onHome();
      else if (e.key === 'Enter' || e.key === ' ') { const r = nearestRegion(this.dir); this.opts.onPick(directionForRegion(r), r); }
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }

  /** Redraw for a camera direction (target → camera). Cheap no-op when unchanged. */
  update(dir: V3) {
    const n = normalize(dir);
    const sig = n.map((v) => v.toFixed(3)).join(',');
    if (sig === this.last) return;
    this.last = sig;
    this.dir = n;
    const labels = this.opts.lang === 'en' ? FACE_LABELS_EN : FACE_LABELS_ES;
    const active = nearestRegion(n);
    const activeExact = Math.abs(normalize(active).reduce((a, v, i) => a + v * n[i], 0)) > 0.995;
    const nodes: SVGElement[] = [];

    // Compass ring on the workplane (z = −1.25) with N towards +Y.
    const ring: string[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const [x, y] = projectPoint(n, [Math.cos(a) * 1.7, Math.sin(a) * 1.7, -1.25]);
      ring.push(`${i ? 'L' : 'M'}${(CX + x * SCALE).toFixed(1)},${(CY + y * SCALE).toFixed(1)}`);
    }
    nodes.push(svg('path', { d: ring.join(''), class: 'vc-ring' }));
    const [nx, ny] = projectPoint(n, [0, 2.05, -1.25]);
    const nLabel = svg('text', { x: (CX + nx * SCALE).toFixed(1), y: (CY + ny * SCALE + 3).toFixed(1), class: 'vc-north', 'text-anchor': 'middle' });
    nLabel.textContent = 'N';

    for (const t of cubeTiles(n)) {
      const key = regionKey(t.region);
      const pts = t.points.map(([x, y]) => `${(CX + x * SCALE).toFixed(1)},${(CY + y * SCALE).toFixed(1)}`).join(' ');
      const poly = svg('polygon', {
        points: pts, class: `vc-tile vc-${t.region.filter((v) => v !== 0).length === 1 ? 'face' : 'edge'}${activeExact && regionKey(active) === key ? ' on' : ''}`,
        'data-region': key, role: 'button', 'aria-label': regionLabel(t.region, labels),
      });
      const shade = svg('polygon', { points: pts, class: 'vc-shade', 'fill-opacity': ((1 - t.facing) * 0.22).toFixed(3) });
      nodes.push(poly, shade);
    }
    // Face labels on visible faces that look at the camera enough to be legible.
    for (const t of cubeTiles(n)) {
      if (t.region.filter((v) => v !== 0).length !== 1 || t.facing < 0.35) continue;
      const cx = t.points.reduce((a, p) => a + p[0], 0) / 4;
      const cy = t.points.reduce((a, p) => a + p[1], 0) / 4;
      const text = svg('text', {
        x: (CX + cx * SCALE).toFixed(1), y: (CY + cy * SCALE + 3).toFixed(1), class: 'vc-label', 'text-anchor': 'middle',
        'font-size': (labels === FACE_LABELS_ES ? 5.2 + 2.2 * t.facing : 6 + 2.4 * t.facing).toFixed(1),
      });
      text.textContent = labels[regionKey(t.face)];
      nodes.push(text);
    }
    nodes.push(nLabel);
    this.root.replaceChildren(...nodes);
    this.el.dataset.view = regionKey(active);
  }
}
