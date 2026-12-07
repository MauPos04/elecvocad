/**
 * Real 3D thumbnails (design v2, P0), rendered at runtime with the app's own
 * geometry in one hidden WebGL canvas, in the active theme's palette, with a
 * contact shadow. Cached per theme + scheme + key. Without WebGL the caller
 * keeps the line icons (see ThumbRenderer.failed).
 * Adapted from the design v2 prototype's thumbnail renderer.
 */
import {
  AmbientLight, Box3, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from 'three';
import { worldGeometry } from '../core/geometry';
import { SHAPE_DEFAULTS } from '../core/ops';
import type { PrimitiveObject, PrimitiveParams, PrimitiveType, SceneObject } from '../core/types';
import { currentTheme, hexToInt } from '../theme';

export const THUMB_SIZE = 128;

/** A primitive with its catalogue defaults (and optional preset params), coloured by the theme. */
export function catalogObject(type: PrimitiveType, params?: PrimitiveParams): PrimitiveObject {
  const d = SHAPE_DEFAULTS[type];
  return {
    id: `thumb-${type}`, kind: 'primitive', primitive: type, name: d.name,
    color: currentTheme().shapes[type] ?? d.color, hole: false,
    params: { ...d.params, ...params },
    // Text lies flat on the plane; stand it up so the thumbnail is legible.
    transform: { position: [0, 0, 0], rotation: type === 'text' ? [90, 0, 0] : [0, 0, 0], scale: [...d.scale] },
  };
}

type Job = { key: string; theme: string; objects: () => SceneObject[]; done: (url: string | null) => void };

export class ThumbRenderer {
  private r: WebGLRenderer | null = null;
  private cache = new Map<string, string>();
  private queue: Job[] = [];
  private running = false;
  failed = false;

  constructor(private size = THUMB_SIZE) {}

  private renderer(): WebGLRenderer | null {
    if (this.r || this.failed) return this.r;
    try {
      const canvas = document.createElement('canvas');
      const r = new WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setSize(this.size, this.size, false);
      r.shadowMap.enabled = true;
      r.shadowMap.type = PCFShadowMap;
      this.r = r;
    } catch {
      this.failed = true;
    }
    return this.r;
  }

  private themeKey() { const t = currentTheme(); return `${t.id}/${t.scheme}`; }

  cached(key: string): string | undefined { return this.cache.get(`${this.themeKey()}:${key}`); }

  /** Forget cached images (e.g. after a theme change). */
  clear() { this.cache.clear(); }

  /** Queue a thumbnail; `done` gets a PNG data URL (or null on failure). One render per frame. */
  request(key: string, objects: () => SceneObject[], done: (url: string | null) => void) {
    const hit = this.cached(key);
    if (hit) { done(hit); return; }
    // Same thumbnail already waiting (panel + drawer, re-renders): share one render.
    const waiting = this.queue.find((j) => j.key === key && j.theme === this.themeKey());
    if (waiting) { const prev = waiting.done; waiting.done = (u) => { prev(u); done(u); }; return; }
    this.queue.push({ key, theme: this.themeKey(), objects, done });
    this.schedule();
  }

  private schedule() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(() => this.pump());
  }

  private pump() {
    // Software WebGL makes each render cost ~100 ms: never compete with the circuit simulator (3D view hidden).
    if (typeof document !== 'undefined' && document.body.classList.contains('mode-circuit')) { setTimeout(() => this.pump(), 400); return; }
    const job = this.queue.shift();
    if (!job) { this.running = false; return; }
    let url: string | null = null;
    const t0 = performance.now();
    try { url = this.renderNow(job.objects()); } catch { url = null; }
    if (url) this.cache.set(`${this.themeKey()}:${job.key}`, url);
    job.done(url);
    // Slow (software) WebGL: leave the main thread free for about as long as the render took, so input stays responsive.
    const took = performance.now() - t0;
    if (took > 40) setTimeout(() => this.pump(), took * 1.5);
    else requestAnimationFrame(() => this.pump());
  }

  /** Synchronous render of a set of objects (world coordinates); null without WebGL. */
  renderNow(objects: SceneObject[]): string | null {
    const r = this.renderer();
    if (!r) return null;
    const theme = currentTheme();
    const sc = theme.scene;
    const scene = new Scene();
    scene.add(new HemisphereLight(hexToInt(sc.lightSky), hexToInt(sc.lightGround), 1.5), new AmbientLight(hexToInt(sc.lightSky), 0.45));
    const key = new DirectionalLight(hexToInt(sc.lightKey), 1.9);
    key.position.set(-22, 8, 70);
    key.castShadow = true;
    key.shadow.mapSize.set(256, 256);
    Object.assign(key.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
    key.shadow.radius = 4;
    scene.add(key);
    const fill = new DirectionalLight(hexToInt(sc.lightFill), 0.6);
    fill.position.set(-60, 40, 30);
    scene.add(fill);

    const g = new Group();
    const disposables: { dispose(): void }[] = [];
    for (const o of objects) {
      if (o.hidden || o.hole) continue;
      const geo = worldGeometry(o);
      const mat = new MeshStandardMaterial({ color: new Color(o.color), roughness: 0.5, metalness: 0.06, transparent: !!o.transparent, opacity: o.transparent ? 0.5 : 1 });
      disposables.push(geo, mat);
      const m = new Mesh(geo, mat);
      m.castShadow = true;
      g.add(m);
    }
    if (g.children.length === 0) return null;
    const bb = new Box3().setFromObject(g);
    const sz = bb.getSize(new Vector3());
    const s = 20 / Math.max(sz.x, sz.y, sz.z, 1e-6);
    g.scale.setScalar(s);
    const bb2 = new Box3().setFromObject(g);
    const c = bb2.getCenter(new Vector3());
    g.position.set(-c.x, -c.y, -bb2.min.z);
    scene.add(g);
    const groundGeo = new PlaneGeometry(200, 200);
    const groundMat = new ShadowMaterial({ opacity: theme.scheme === 'dark' ? 0.32 : 0.16 });
    disposables.push(groundGeo, groundMat);
    const ground = new Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    scene.add(ground);
    const cam = new PerspectiveCamera(30, 1, 1, 1000);
    cam.up.set(0, 0, 1);
    const h = bb2.max.z - bb2.min.z;
    const R = Math.max(sz.x, sz.y, sz.z) * s * 0.75;
    const dist = (R / Math.sin((30 * Math.PI) / 360)) * 1.3;
    const dir = new Vector3(0.62, -0.78, 0.55).normalize();
    cam.position.copy(dir.multiplyScalar(dist)).add(new Vector3(0, 0, h / 2));
    cam.lookAt(0, 0, h / 2);
    r.setClearAlpha(0);
    r.render(scene, cam);
    const url = r.domElement.toDataURL('image/png');
    disposables.forEach((d) => d.dispose());
    return url;
  }
}

/** Shared instance for the app. */
export const thumbs = new ThumbRenderer();
