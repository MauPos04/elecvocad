import {
  AmbientLight, Box3, BufferGeometry, Color, DirectionalLight, EdgesGeometry, Group, HemisphereLight, LineBasicMaterial,
  LineDashedMaterial, LineSegments, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, OrthographicCamera,
  PerspectiveCamera, Plane, PlaneGeometry, PCFShadowMap, ShadowMaterial, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, BufferAttribute, MathUtils,
  type Camera,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { currentTheme, hexToInt, onThemeChange, type Theme } from '../theme';
import { exactWorldBounds, objectGeometry, worldGeometry } from '../core/geometry';
import { faceFrame } from '../core/tools3d';
import { autoStep, bricks, voxelize, type VoxelGrid } from '../core/voxel';
import { InstancedMesh, BoxGeometry as VoxelBox } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { matrixToTransform, snapValue, transformToMatrix } from '../core/math';
import { findObject, selectionBounds } from '../core/ops';
import { frameStats, shadowsAllowed, type ShadowPref } from '../core/perf';
import type { EditorStore } from '../core/store';
import type { SceneObject, Transform, Vec3 } from '../core/types';

export type GizmoMode = 'translate' | 'rotate' | 'scale';

export interface ViewportHooks {
  /** Shape dropped/clicked onto the plane. */
  onPlace(type: string, position: Vec3, rotation: Vec3): void;
  onWorkplaneChange?(custom: boolean): void;
  onRulerPlaced?(origin: Vec3): void;
  /** Gizmo drag finished. `copy` = Alt was held (copy instead of move). */
  onTransformCommit(updates: Record<string, Transform>, mode: GizmoMode, copy: boolean): void;
  onPlacingChange?(type: string | null): void;
  onNotePlaced?(position: Vec3): void;
  /** Called after each rendered frame (used to keep HTML overlays in place). */
  onRender?(): void;
  /** Double click on a shape (1.9.0: opens a group for editing). */
  onDoubleClick?(id: string): void;
}

/** A pointer tool that takes over left clicks in the viewport (1.9.0: draw, measure, place on a face). */
export interface ViewportTool {
  down?(e: PointerEvent): void;
  move?(e: PointerEvent): void;
  up?(e: PointerEvent): void;
  dbl?(e: MouseEvent): void;
  /** Receive pointer-up outside the canvas too (a freehand stroke ending off the canvas). */
  captureUp?: boolean;
  /** Called when the tool is replaced or cancelled. */
  end?(): void;
}

export type ViewStyle = 'normal' | 'blocks' | 'bricks';
export interface FaceHit { id: string; point: Vec3; normal: Vec3; triangle: [Vec3, Vec3, Vec3] }

type SceneColor = { [K in keyof Theme['scene']]: Theme['scene'][K] extends import('../theme').CssColor ? K : never }[keyof Theme['scene']];
const sceneInt = (key: SceneColor) => hexToInt(currentTheme().scene[key]);

interface NodeEntry { obj: SceneObject; node: Object3D; selected: boolean }

export class Viewport {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  camera: PerspectiveCamera | OrthographicCamera;
  private persp: PerspectiveCamera;
  private ortho: OrthographicCamera;
  readonly orbit: OrbitControls;
  readonly gizmo: TransformControls;
  private hemi!: HemisphereLight;
  private ambient!: AmbientLight;
  private keyLight!: DirectionalLight;
  private fillLight!: DirectionalLight;
  private pivot = new Object3D();
  private nodes = new Map<string, NodeEntry>();
  private world = new Group();
  private gridGroup = new Group();
  private raycaster = new Raycaster();
  private dirty = true;
  private mode: GizmoMode = 'translate';
  private dragStart: { pivot: Matrix4; mats: Map<string, Matrix4>; copy: boolean } | null = null;
  private pointerDown: { x: number; y: number; shift: boolean; onGizmo: boolean; hitId: string | null; alt: boolean } | null = null;
  private bodyDrag: { grabLocal: Vector3; mats: Map<string, Matrix4>; copy: boolean } | null = null;
  private rectEl: HTMLDivElement;
  placing: string | null = null;
  private planeSize = -1;
  /** Active workplane (null = base plane z=0). */
  workplane: Matrix4 | null = null;
  pickingWorkplane = false;
  pickingRuler = false;
  pickingNote = false;
  private rulerGroup = new Group();
  private snap = 1;
  /** Contact-shadow receiver on the workplane (design v2). */
  private catcher: Mesh | null = null;
  shadowPref: ShadowPref = 'auto';
  /** Whether contact shadows are currently rendered (see core/perf.ts). */
  shadowsActive = true;
  /** Active pointer tool (draw, measure, place on face); null = normal selection and editing. */
  tool: ViewportTool | null = null;
  /** Previews drawn by tools (lines, points), in world space. */
  readonly overlay = new Group();
  /** New shapes land on the face under the cursor when there is one (1.9.0; off by default, see ADR 0019). */
  placeOnFaces = false;
  viewStyle: ViewStyle = 'normal';
  private voxelGroup = new Group();
  private voxelCache = new WeakMap<SceneObject, Map<string, VoxelGrid>>();
  /** Cell size of the block and brick views (mm); 0 = automatic from the scene size. */
  voxelStep = 0;

  constructor(private container: HTMLElement, private store: EditorStore, private hooks: ViewportHooks) {
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true; // design v2: contact shadows
    this.renderer.shadowMap.type = PCFShadowMap;
    // The key light never moves with the camera, so the shadow map is only
    // re-rendered when the scene changes (sync / drag), not on every orbit frame.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.setAttribute('data-testid', 'viewport-canvas');
    this.renderer.domElement.setAttribute('aria-label', '3D');
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);
    this.persp = new PerspectiveCamera(45, 1, 0.5, 20000);
    this.persp.up.set(0, 0, 1);
    this.ortho = new OrthographicCamera(-100, 100, 100, -100, -10000, 10000);
    this.ortho.up.set(0, 0, 1);
    this.camera = this.persp;

    this.hemi = new HemisphereLight(sceneInt('lightSky'), sceneInt('lightGround'), 1.4);
    this.ambient = new AmbientLight(sceneInt('lightSky'), 0.35);
    this.scene.add(this.hemi, this.ambient);
    this.keyLight = new DirectionalLight(sceneInt('lightKey'), 1.6);
    // Patch value was (110, −140, 190); moved round to the right so the contact
    // shadow falls to the left of shapes and is not hidden behind them in the home view.
    this.keyLight.position.set(150, -50, 190);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.radius = 6;
    Object.assign(this.keyLight.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 10, far: 900 });
    this.scene.add(this.keyLight);
    this.fillLight = new DirectionalLight(sceneInt('lightFill'), 0.5);
    this.fillLight.position.set(-200, 150, 120);
    this.scene.add(this.fillLight);

    this.gridGroup.matrixAutoUpdate = false;
    this.rulerGroup.visible = false;
    this.scene.add(this.gridGroup, this.world, this.pivot, this.rulerGroup, this.overlay, this.voxelGroup);

    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.mouseButtons = { LEFT: null as never, MIDDLE: 2 /* PAN */, RIGHT: 0 /* ROTATE */ };
    this.orbit.minDistance = 5;
    this.orbit.maxDistance = 6000;
    this.orbit.addEventListener('change', () => this.requestRender());

    this.gizmo = new TransformControls(this.camera, this.renderer.domElement);
    this.gizmo.setSpace('world');
    this.gizmo.setSize(0.9);
    this.scene.add(this.gizmo.getHelper());
    this.gizmo.addEventListener('change', () => this.requestRender());
    this.gizmo.addEventListener('dragging-changed', (e) => { this.orbit.enabled = !(e as unknown as { value: boolean }).value; });
    this.gizmo.addEventListener('mouseDown', () => this.beginDrag());
    this.gizmo.addEventListener('objectChange', () => this.previewDrag());
    this.gizmo.addEventListener('mouseUp', () => this.endDrag());
    this.applyTheme(currentTheme(), false);
    onThemeChange((theme) => this.applyTheme(theme));

    this.rectEl = document.createElement('div');
    this.rectEl.className = 'select-rect';
    this.rectEl.hidden = true;
    container.appendChild(this.rectEl);

    const el = this.renderer.domElement;
    // Capture Alt before TransformControls' pointerdown runs beginDrag (it is registered first).
    el.addEventListener('pointerdown', (e) => { this.altDown = e.altKey; }, { capture: true });
    el.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    window.addEventListener('pointermove', (e) => this.onPointerMove(e));
    window.addEventListener('pointerup', (e) => this.onPointerUp(e));
    el.addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
    el.addEventListener('drop', (e) => this.onDrop(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('dblclick', (e) => {
      if (this.tool) { this.tool.dbl?.(e); return; }
      const id = this.pickObject(e.clientX, e.clientY);
      if (id) this.hooks.onDoubleClick?.(id);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') this.updateSnaps(true);
      if (e.key === 'Alt') this.altDown = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') this.updateSnaps(false);
      if (e.key === 'Alt') this.altDown = false;
    });

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.viewHome();
    store.subscribe(() => this.sync());
    this.sync();
    const loop = () => {
      if (this.dirty) {
        this.dirty = false;
        this.renderer.render(this.scene, this.camera);
        this.hooks.onRender?.();
      }
      requestAnimationFrame(loop);
    };
    loop();
  }

  requestRender() { this.dirty = true; }

  /** Scene geometry changed: refresh the contact-shadow map on the next frame. */
  private invalidateShadows() { this.renderer.shadowMap.needsUpdate = true; this.dirty = true; }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    const halfH = this.ortho.top;
    this.ortho.left = -halfH * (w / h);
    this.ortho.right = halfH * (w / h);
    this.ortho.updateProjectionMatrix();
    this.requestRender();
  }


  /** Repaint scene chrome when the active theme changes (grid, lights, gizmos, meshes). */
  applyTheme(theme: Theme, rebuild = true) {
    this.scene.background = new Color(hexToInt(theme.scene.background));
    this.hemi.color.setHex(hexToInt(theme.scene.lightSky));
    this.hemi.groundColor.setHex(hexToInt(theme.scene.lightGround));
    this.ambient.color.setHex(hexToInt(theme.scene.lightSky));
    this.keyLight.color.setHex(hexToInt(theme.scene.lightKey));
    this.fillLight.color.setHex(hexToInt(theme.scene.lightFill));
    this.gizmo.setColors(theme.scene.gizmoX, theme.scene.gizmoY, theme.scene.gizmoZ, theme.scene.gizmoActive);
    if (!rebuild) return;
    this.planeSize = -1;
    for (const id of [...this.nodes.keys()]) this.removeNode(id);
    this.sync();
  }

  // ---------- scene sync ----------
  sync() {
    const { doc, selection } = this.store;
    if (doc.settings.planeSize !== this.planeSize) this.buildGrid(doc.settings.planeSize);
    this.snap = doc.settings.snap;
    this.updateSnaps(false);
    const sel = new Set(selection);
    const seen = new Set<string>();
    for (const obj of doc.objects) {
      seen.add(obj.id);
      if (obj.hidden) { this.removeNode(obj.id); continue; }
      const entry = this.nodes.get(obj.id);
      const selected = sel.has(obj.id);
      if (entry && entry.obj === obj && entry.selected === selected) continue;
      if (entry && entry.obj.transform !== obj.transform && sameExceptTransform(entry.obj, obj) && entry.selected === selected && objectGeometry(entry.obj) === objectGeometry(obj)) {
        entry.obj = obj;
        entry.node.matrix.copy(transformToMatrix(obj.transform));
        entry.node.matrixWorldNeedsUpdate = true;
        continue;
      }
      this.removeNode(obj.id);
      const node = this.buildNode(obj, selected);
      this.world.add(node);
      this.nodes.set(obj.id, { obj, node, selected });
    }
    for (const id of [...this.nodes.keys()]) if (!seen.has(id)) this.removeNode(id);
    if (this.viewStyle !== 'normal') this.rebuildVoxels();
    this.updateShadowBudget();
    this.invalidateShadows();
    // Keep world matrices current so picking works before the next frame is rendered.
    this.world.updateMatrixWorld(true);
    this.attachGizmo();
    this.requestRender();
  }

  /**
   * Physics lab playback (1.11.0): draw objects at the given world matrices without touching the document;
   * null puts every object back where the document has it.
   */
  setPosePreview(poses: Map<string, Matrix4> | null) {
    for (const [id, e] of this.nodes) {
      const m = poses?.get(id);
      e.node.matrix.copy(m ?? transformToMatrix(e.obj.transform));
      e.node.matrixWorldNeedsUpdate = true;
    }
    this.world.updateMatrixWorld(true);
    this.invalidateShadows();
  }

  private removeNode(id: string) {
    const e = this.nodes.get(id);
    if (!e) return;
    this.world.remove(e.node);
    e.node.traverse((o) => {
      const m = o as Mesh;
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x: Material) => x.dispose());
      if (o instanceof LineSegments) o.geometry.dispose();
    });
    this.nodes.delete(id);
  }

  private buildNode(obj: SceneObject, selected: boolean): Object3D {
    const root = new Group();
    root.matrixAutoUpdate = false;
    root.matrix.copy(transformToMatrix(obj.transform));
    root.userData.id = obj.id;
    if (obj.kind === 'group' && obj.mode === 'bundle') {
      for (const c of obj.children) {
        if (c.hidden) continue;
        const child = this.buildMesh(c, c.hole || obj.hole, obj.transparent || c.transparent, selected);
        child.matrixAutoUpdate = false;
        child.matrix.copy(transformToMatrix(c.transform));
        child.userData.id = obj.id;
        root.add(child);
      }
    } else {
      root.add(this.buildMesh(obj, obj.hole, obj.transparent, selected));
    }
    return root;
  }

  private buildMesh(obj: SceneObject, hole: boolean, transparent: boolean | undefined, selected: boolean): Object3D {
    const geo = objectGeometry(obj);
    const mat = hole
      ? new MeshStandardMaterial({ color: sceneInt('hole'), transparent: true, opacity: 0.32, depthWrite: false, roughness: 0.9 })
      : new MeshStandardMaterial({
          color: new Color(obj.color), roughness: 0.55, metalness: 0.05,
          transparent: !!transparent, opacity: transparent ? 0.4 : 1, depthWrite: !transparent,
        });
    const mesh = new Mesh(geo, mat);
    mesh.userData.id = obj.id;
    if (!hole && !transparent) mesh.castShadow = true;
    const holder = new Group();
    holder.add(mesh);
    if (hole || selected) {
      const edges = new LineSegments(
        new EdgesGeometry(geo, 25),
        selected
          ? new LineBasicMaterial({ color: sceneInt('select') })
          : new LineDashedMaterial({ color: sceneInt('holeEdge'), dashSize: 0.06, gapSize: 0.04, transparent: true, opacity: 0.8 }),
      );
      if (!selected) edges.computeLineDistances();
      edges.raycast = () => {};
      holder.add(edges);
    }
    return holder;
  }

  private buildGrid(size: number) {
    this.planeSize = size;
    this.gridGroup.clear();
    const half = size / 2;
    const sc = currentTheme().scene;
    const planeOp = sc.planeOpacity;
    const plane = new Mesh(new PlaneGeometry(size, size), new MeshStandardMaterial({ color: sceneInt('plane'), roughness: 1, transparent: planeOp < 1, opacity: planeOp }));
    plane.position.z = -0.02;
    plane.raycast = () => {};
    this.gridGroup.add(plane);
    const minorStep = size <= 300 ? 1 : 5;
    const addLines = (step: number, colorKey: 'gridMinor' | 'gridMajor', opacity: number, z: number) => {
      const pts: number[] = [];
      const n = Math.floor(half / step);
      for (let i = -n; i <= n; i++) {
        const v = i * step;
        pts.push(-half, v, z, half, v, z, v, -half, z, v, half, z);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
      const l = new LineSegments(g, new LineBasicMaterial({ color: sceneInt(colorKey), transparent: true, opacity, depthWrite: false }));
      l.raycast = () => {};
      this.gridGroup.add(l);
    };
    addLines(minorStep, 'gridMinor', sc.gridMinorOpacity, -0.01);
    addLines(10, 'gridMajor', sc.gridMajorOpacity, -0.005);
    // Contact shadows: a shadow-only receiver just above the grid lines.
    const catcher = new Mesh(new PlaneGeometry(size, size), new ShadowMaterial({ opacity: currentTheme().effects.contactShadow }));
    catcher.position.z = -0.003;
    catcher.receiveShadow = true;
    catcher.raycast = () => {};
    catcher.visible = this.shadowsActive;
    this.renderer.shadowMap.needsUpdate = true;
    this.catcher = catcher;
    this.gridGroup.add(catcher);
    const k = Math.max(1, size / 200);
    this.keyLight.position.set(150 * k, -50 * k, 190 * k);
    const ext = 160 * k;
    Object.assign(this.keyLight.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 10, far: 900 * k });
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.requestRender();
  }

  // ---------- gizmo ----------
  setMode(mode: GizmoMode) {
    this.mode = mode;
    this.gizmo.setMode(mode);
    this.attachGizmo();
  }

  getMode() { return this.mode; }

  private updateSnaps(shift: boolean) {
    const s = this.store.doc.settings;
    this.gizmo.setTranslationSnap(this.snap > 0 ? this.snap : null);
    const rot = shift ? 45 : this.snap > 0 ? s.rotationSnap : 0;
    this.gizmo.setRotationSnap(rot > 0 ? MathUtils.degToRad(rot) : null);
  }

  private attachGizmo() {
    if (this.dragStart || this.bodyDrag) return;
    const { selection, doc } = this.store;
    const objs = selection.map((id) => findObject(doc.objects, id)).filter((o): o is SceneObject => !!o && !o.locked && !o.hidden);
    if (objs.length === 0 || this.placing || this.tool) {
      this.gizmo.detach();
      this.requestRender();
      return;
    }
    if (objs.length === 1) {
      const m = transformToMatrix(objs[0].transform);
      const p = new Vector3();
      m.decompose(p, this.pivot.quaternion, new Vector3());
      this.pivot.position.copy(p);
      if (this.mode === 'translate') this.pivot.quaternion.identity();
    } else {
      const b = selectionBounds(doc.objects, objs.map((o) => o.id));
      const c = b.getCenter(new Vector3());
      this.pivot.position.set(c.x, c.y, b.min.z);
      this.pivot.quaternion.identity();
    }
    this.pivot.scale.set(1, 1, 1);
    this.pivot.updateMatrixWorld(true);
    this.gizmo.setSpace(objs.length === 1 && this.mode !== 'translate' ? 'local' : 'world');
    this.gizmo.attach(this.pivot);
    this.requestRender();
  }

  private altDown = false;
  private beginDrag() {
    const mats = new Map<string, Matrix4>();
    for (const id of this.store.selection) {
      const o = findObject(this.store.doc.objects, id);
      if (o && !o.locked) mats.set(id, transformToMatrix(o.transform));
    }
    this.pivot.updateMatrixWorld(true);
    this.dragStart = { pivot: this.pivot.matrixWorld.clone(), mats, copy: this.altDown };
  }

  private deltaMatrix(): Matrix4 {
    this.pivot.updateMatrixWorld(true);
    return this.pivot.matrixWorld.clone().multiply(this.dragStart!.pivot.clone().invert());
  }

  private previewDrag() {
    if (!this.dragStart) return;
    this.renderer.shadowMap.needsUpdate = true;
    const d = this.deltaMatrix();
    for (const [id, m] of this.dragStart.mats) {
      const e = this.nodes.get(id);
      if (!e) continue;
      e.node.matrix.copy(d.clone().multiply(m));
      e.node.matrixWorldNeedsUpdate = true;
    }
    this.requestRender();
  }

  private endDrag() {
    if (!this.dragStart) return;
    const d = this.deltaMatrix();
    const start = this.dragStart;
    this.dragStart = null;
    const isIdentity = d.elements.every((v, i) => Math.abs(v - new Matrix4().elements[i]) < 1e-9);
    if (isIdentity) { this.sync(); return; }
    const updates: Record<string, Transform> = {};
    for (const [id, m] of start.mats) {
      const t = matrixToTransform(d.clone().multiply(m));
      if (this.mode === 'scale') t.scale = t.scale.map((s, i) => clampScale(s, findObject(this.store.doc.objects, id)!, i)) as Vec3;
      updates[id] = t;
    }
    this.hooks.onTransformCommit(updates, this.mode, start.copy);
    this.sync();
  }

  // ---------- pointer ----------
  private toNdc(clientX: number, clientY: number): Vector2 {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  }

  pickObject(clientX: number, clientY: number): string | null {
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    this.world.updateMatrixWorld(true);
    const hits = this.raycaster.intersectObjects(this.world.children, true);
    for (const h of hits) {
      let o: Object3D | null = h.object;
      while (o && o.parent !== this.world) o = o.parent;
      if (o?.userData.id) return o.userData.id as string;
    }
    return null;
  }

  /** Intersection with the workplane, clamped to its edges; null if the ray misses the plane. */
  pickPlane(clientX: number, clientY: number): Vec3 | null {
    return this.pickWorkplane(clientX, clientY)?.position ?? null;
  }

  /**
   * Intersection with the active workplane (snapped in workplane coordinates, clamped to its edges).
   * Returns the world position and the rotation (degrees) that aligns a new shape with the workplane.
   */
  pickWorkplane(clientX: number, clientY: number): { position: Vec3; rotation: Vec3 } | null {
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    const wp = this.workplane ?? new Matrix4();
    const inv = wp.clone().invert();
    const ray = this.raycaster.ray.clone().applyMatrix4(inv);
    const p = new Vector3();
    if (!ray.intersectPlane(new Plane(new Vector3(0, 0, 1), 0), p)) return null;
    const half = this.planeSize / 2;
    const s = this.snap;
    const local = new Vector3(snapValue(MathUtils.clamp(p.x, -half, half), s), snapValue(MathUtils.clamp(p.y, -half, half), s), 0);
    const world = local.applyMatrix4(wp);
    const t = matrixToTransform(wp);
    return { position: [world.x, world.y, world.z].map((v) => Math.round(v * 1e6) / 1e6) as Vec3, rotation: t.rotation };
  }

  /** Place the workplane on the face under the cursor; clicking empty space restores the base plane. */
  placeWorkplaneAt(clientX: number, clientY: number, flip = false): boolean {
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    this.world.updateMatrixWorld(true);
    const hits = this.raycaster.intersectObjects(this.world.children, true).filter((h) => h.face && (h.object as Mesh).isMesh);
    if (!hits.length) { this.setWorkplane(null); return false; }
    const h = hits[0];
    const n = h.face!.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    if (flip) n.negate();
    this.setWorkplane(workplaneMatrix(h.point, n));
    return true;
  }

  setWorkplane(m: Matrix4 | null) {
    this.workplane = m;
    this.gridGroup.matrix.copy(m ?? new Matrix4());
    this.gridGroup.matrixWorldNeedsUpdate = true;
    this.hooks.onWorkplaneChange?.(!!m);
    this.requestRender();
  }

  setPickingNote(on: boolean) {
    this.pickingNote = on;
    this.renderer.domElement.classList.toggle('placing', on);
  }

  /** First point on a shape surface under the cursor, or null. */
  pickSurface(clientX: number, clientY: number): Vec3 | null {
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    this.world.updateMatrixWorld(true);
    const hit = this.raycaster.intersectObjects(this.world.children, true).find((h) => (h.object as Mesh).isMesh);
    if (!hit) return null;
    return [hit.point.x, hit.point.y, hit.point.z].map((v) => Math.round(v * 1000) / 1000) as Vec3;
  }

  setPickingRuler(on: boolean) {
    this.pickingRuler = on;
    this.renderer.domElement.classList.toggle('placing', on);
  }

  /** Show the ruler axes at `origin` (or hide them with null). */
  showRuler(origin: Vec3 | null) {
    this.rulerGroup.clear();
    this.rulerGroup.visible = !!origin;
    if (origin) {
      const len = Math.max(40, this.planeSize / 4);
      const pts: number[] = [0, 0, 0.05, len, 0, 0.05, 0, 0, 0.05, 0, len, 0.05];
      for (let i = 10; i <= len; i += 10) pts.push(i, 0, 0.05, i, -2, 0.05, 0, i, 0.05, -2, i, 0.05);
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
      const l = new LineSegments(g, new LineBasicMaterial({ color: sceneInt('select'), depthTest: false }));
      l.renderOrder = 10;
      l.raycast = () => {};
      this.rulerGroup.add(l);
      this.rulerGroup.position.set(...origin);
    }
    this.requestRender();
  }

  setPickingWorkplane(on: boolean) {
    this.pickingWorkplane = on;
    this.renderer.domElement.classList.toggle('placing', on);
  }

  /** Unsnapped intersection with the workplane, in workplane-local coordinates. */
  private intersectWorkplaneLocal(clientX: number, clientY: number): Vector3 | null {
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    const wp = this.workplane ?? new Matrix4();
    const ray = this.raycaster.ray.clone().applyMatrix4(wp.clone().invert());
    const p = new Vector3();
    if (!ray.intersectPlane(new Plane(new Vector3(0, 0, 1), 0), p)) return null;
    return p;
  }

  private applyBodyDelta(mats: Map<string, Matrix4>, worldDelta: Vector3, preview: boolean) {
    const t = new Matrix4().makeTranslation(worldDelta.x, worldDelta.y, worldDelta.z);
    if (preview) {
      for (const [id, m] of mats) {
        const e = this.nodes.get(id);
        if (!e) continue;
        e.node.matrix.copy(t).multiply(m);
        e.node.matrixWorldNeedsUpdate = true;
      }
      this.requestRender();
      return null;
    }
    const updates: Record<string, Transform> = {};
    for (const [id, m] of mats) updates[id] = matrixToTransform(t.clone().multiply(m));
    return updates;
  }

  private bodyWorldDelta(grab: Vector3, clientX: number, clientY: number): Vector3 | null {
    const now = this.intersectWorkplaneLocal(clientX, clientY);
    if (!now) return null;
    const raw = now.sub(grab);
    const s = this.snap;
    const local = new Vector3(s > 0 ? snapValue(raw.x, s) : raw.x, s > 0 ? snapValue(raw.y, s) : raw.y, 0);
    const wp = this.workplane ?? new Matrix4();
    const origin = new Vector3().setFromMatrixPosition(wp);
    const world = local.applyMatrix4(wp).sub(origin);
    // Keep motion in the workplane (ignore any numerical normal component).
    const normal = new Vector3(0, 0, 1).transformDirection(wp);
    world.addScaledVector(normal, -world.dot(normal));
    return world;
  }

  private previewBodyDrag(clientX: number, clientY: number) {
    if (!this.bodyDrag) return;
    const d = this.bodyWorldDelta(this.bodyDrag.grabLocal, clientX, clientY);
    if (d) this.applyBodyDelta(this.bodyDrag.mats, d, true);
  }

  private endBodyDrag(clientX: number, clientY: number) {
    const drag = this.bodyDrag;
    this.bodyDrag = null;
    this.container.style.cursor = '';
    if (!drag) return;
    const d = this.bodyWorldDelta(drag.grabLocal, clientX, clientY);
    if (!d || d.length() < 1e-9) { this.sync(); return; }
    const updates = this.applyBodyDelta(drag.mats, d, false)!;
    this.hooks.onTransformCommit(updates, 'translate', drag.copy);
    this.sync();
  }

  private startBodyDrag(pd: NonNullable<Viewport['pointerDown']>): boolean {
    if (!pd.hitId || pd.shift) return false;
    const hit = findObject(this.store.doc.objects, pd.hitId);
    if (!hit || hit.hidden || hit.locked) return false;
    if (!this.store.selection.includes(pd.hitId)) this.store.select([pd.hitId]);
    const grab = this.intersectWorkplaneLocal(pd.x, pd.y);
    if (!grab) return false;
    const mats = new Map<string, Matrix4>();
    for (const id of this.store.selection) {
      const o = findObject(this.store.doc.objects, id);
      if (o && !o.locked && !o.hidden) mats.set(id, transformToMatrix(o.transform));
    }
    if (!mats.size) return false;
    this.bodyDrag = { grabLocal: grab, mats, copy: pd.alt || this.altDown };
    this.container.style.cursor = 'grabbing';
    return true;
  }

  private onPointerDown(e: PointerEvent) {
    this.altDown = e.altKey;
    if (e.button !== 0) return;
    if (this.tool) { this.pointerDown = null; this.tool.down?.(e); return; }
    const onGizmo = this.gizmo.dragging || (this.gizmo.object !== undefined && this.gizmo.axis !== null);
    const picking = this.placing || this.pickingWorkplane || this.pickingRuler || this.pickingNote;
    const hitId = !onGizmo && !picking ? this.pickObject(e.clientX, e.clientY) : null;
    this.pointerDown = { x: e.clientX, y: e.clientY, shift: e.shiftKey, onGizmo, hitId, alt: e.altKey };
  }

  private onPointerMove(e: PointerEvent) {
    if (this.tool) { this.tool.move?.(e); return; }
    if (this.bodyDrag) { this.previewBodyDrag(e.clientX, e.clientY); return; }
    const pd = this.pointerDown;
    if (!pd || pd.onGizmo || this.placing) return;
    if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) < 4) return;
    if (this.startBodyDrag(pd)) { this.previewBodyDrag(e.clientX, e.clientY); return; }
    const r = this.container.getBoundingClientRect();
    Object.assign(this.rectEl.style, {
      left: `${Math.min(pd.x, e.clientX) - r.left}px`, top: `${Math.min(pd.y, e.clientY) - r.top}px`,
      width: `${Math.abs(e.clientX - pd.x)}px`, height: `${Math.abs(e.clientY - pd.y)}px`,
    });
    this.rectEl.hidden = false;
  }

  private onPointerUp(e: PointerEvent) {
    if (this.tool) { if (e.button === 0 && (e.target === this.renderer.domElement || this.tool.captureUp)) this.tool.up?.(e); return; }
    const pd = this.pointerDown;
    this.pointerDown = null;
    if (this.bodyDrag) { this.endBodyDrag(e.clientX, e.clientY); return; }
    if (!pd || e.button !== 0) return;
    this.rectEl.hidden = true;
    if (pd.onGizmo) return;
    const moved = Math.hypot(e.clientX - pd.x, e.clientY - pd.y) >= 4;
    if (this.pickingNote) {
      if (moved) return;
      this.setPickingNote(false);
      const p = this.pickSurface(e.clientX, e.clientY) ?? this.pickWorkplane(e.clientX, e.clientY)?.position;
      if (p) this.hooks.onNotePlaced?.(p);
      return;
    }
    if (this.pickingRuler) {
      if (moved) return;
      this.pickingRuler = false;
      this.renderer.domElement.classList.remove('placing');
      const p = this.pickWorkplane(e.clientX, e.clientY);
      if (p) this.hooks.onRulerPlaced?.(p.position);
      return;
    }
    if (this.pickingWorkplane) {
      if (moved) return;
      this.setPickingWorkplane(false);
      this.placeWorkplaneAt(e.clientX, e.clientY, pd.shift);
      return;
    }
    if (this.placing) {
      if (moved) return;
      const type = this.placing;
      const p = this.pickPlacement(e.clientX, e.clientY);
      this.setPlacing(null);
      if (p) this.hooks.onPlace(type, p.position, p.rotation);
      return;
    }
    if (moved) {
      this.rectSelect(pd.x, pd.y, e.clientX, e.clientY, pd.shift);
      return;
    }
    if (e.target !== this.renderer.domElement) return;
    const id = this.pickObject(e.clientX, e.clientY);
    if (id) {
      if (pd.shift) this.store.toggleSelect(id);
      else this.store.select([id]);
    } else if (!pd.shift) {
      this.store.select([]);
    }
  }

  private rectSelect(x1: number, y1: number, x2: number, y2: number, add: boolean) {
    const [minX, maxX, minY, maxY] = [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
    const ids: string[] = [];
    for (const o of this.store.doc.objects) {
      if (o.hidden) continue;
      const p = this.projectToScreen(o.id);
      if (p && p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) ids.push(o.id);
    }
    if (ids.length === 0 && add) return;
    this.store.select(add ? [...this.store.selection, ...ids] : ids);
  }

  private onDrop(e: DragEvent) {
    e.preventDefault();
    const type = e.dataTransfer?.getData('application/x-shape') || e.dataTransfer?.getData('text/plain');
    if (!type) return;
    const p = this.pickPlacement(e.clientX, e.clientY);
    if (p) this.hooks.onPlace(type, p.position, p.rotation);
  }

  /** Where a new shape goes: on the face under the cursor (when enabled and there is one), else on the workplane. */
  pickPlacement(clientX: number, clientY: number): { position: Vec3; rotation: Vec3 } | null {
    if (this.placeOnFaces) {
      const f = this.pickFace(clientX, clientY);
      if (f) {
        const t = matrixToTransform(faceFrame(new Vector3(...f.point), new Vector3(...f.normal)));
        return { position: f.point, rotation: t.rotation };
      }
    }
    return this.pickWorkplane(clientX, clientY);
  }

  /** The face of a shape under the cursor: world point, outward normal and the hit triangle's corners. */
  pickFace(clientX: number, clientY: number): FaceHit | null {
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.camera);
    this.world.updateMatrixWorld(true);
    const h = this.raycaster.intersectObjects(this.world.children, true).find((x) => x.face && (x.object as Mesh).isMesh);
    if (!h) return null;
    let o: Object3D | null = h.object;
    while (o && o.parent !== this.world) o = o.parent;
    const id = (o?.userData.id as string | undefined) ?? '';
    const n = h.face!.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    const pos = (h.object as Mesh).geometry.getAttribute('position');
    const v = (i: number): Vec3 => { const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(h.object.matrixWorld); return [p.x, p.y, p.z]; };
    const r = (a: number) => Math.round(a * 1000) / 1000;
    return { id, point: [h.point.x, h.point.y, h.point.z].map(r) as Vec3, normal: [n.x, n.y, n.z].map((a) => Math.round(a * 1e6) / 1e6) as Vec3, triangle: [v(h.face!.a), v(h.face!.b), v(h.face!.c)] };
  }

  /** Point on the active workplane under the cursor, in workplane coordinates (optionally on the grid). */
  workplanePoint(clientX: number, clientY: number, snap = true): [number, number] | null {
    const p = this.intersectWorkplaneLocal(clientX, clientY);
    if (!p) return null;
    const s = snap ? this.snap : 0;
    return [s > 0 ? snapValue(p.x, s) : p.x, s > 0 ? snapValue(p.y, s) : p.y];
  }

  /** Matrix of the active workplane (identity for the base plane). */
  workplaneMatrix(): Matrix4 { return (this.workplane ?? new Matrix4()).clone(); }

  setTool(tool: ViewportTool | null) {
    const prev = this.tool;
    this.tool = tool;
    if (prev && prev !== tool) prev.end?.();
    this.renderer.domElement.classList.toggle('placing', !!tool);
    this.attachGizmo();
    this.requestRender();
  }

  /** Block or brick view (1.9.0): shapes shown as cubes or bricks; editing keeps working on the real shapes. */
  setViewStyle(style: ViewStyle) {
    this.viewStyle = style;
    this.rebuildVoxels();
  }

  /** Cell size used by the block and brick views for the current scene. */
  currentVoxelStep(): number {
    if (this.voxelStep > 0) return this.voxelStep;
    const objs = this.store.doc.objects.filter((o) => !o.hidden && !o.hole);
    if (!objs.length) return 1;
    const b = selectionBounds(this.store.doc.objects, objs.map((o) => o.id));
    const size = b.getSize(new Vector3());
    return autoStep(Math.max(size.x, size.y, size.z));
  }

  private rebuildVoxels() {
    this.voxelGroup.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose(); } });
    this.voxelGroup.clear();
    const on = this.viewStyle !== 'normal';
    this.world.visible = !on;
    if (on) {
      const step = this.currentVoxelStep();
      for (const obj of this.store.doc.objects) {
        if (obj.hidden || obj.hole) continue;
        const key = `${step}`;
        let byStep = this.voxelCache.get(obj);
        if (!byStep) { byStep = new Map(); this.voxelCache.set(obj, byStep); }
        let grid = byStep.get(key);
        if (!grid) {
          // Snap the grid to the world so neighbouring shapes line up.
          grid = voxelize(worldGeometry(obj), step);
          byStep.set(key, grid);
        }
        const mesh = this.viewStyle === 'blocks' ? this.blockMesh(grid, obj.color) : this.brickMesh(grid, obj.color);
        if (mesh) { mesh.userData.id = obj.id; mesh.raycast = () => {}; this.voxelGroup.add(mesh); }
      }
    }
    this.invalidateShadows();
  }

  private blockMesh(g: VoxelGrid, color: string): InstancedMesh | null {
    const n = g.cells.reduce((a, c) => a + c, 0);
    if (!n) return null;
    const s = g.step;
    const mesh = new InstancedMesh(new VoxelBox(s * 0.94, s * 0.94, s * 0.94), new MeshStandardMaterial({ color: new Color(color), roughness: 0.7 }), n);
    const m = new Matrix4();
    let k = 0;
    for (let z = 0; z < g.nz; z++) for (let y = 0; y < g.ny; y++) for (let x = 0; x < g.nx; x++) {
      if (!g.cells[x + g.nx * (y + g.ny * z)]) continue;
      m.makeTranslation(g.origin[0] + (x + 0.5) * s, g.origin[1] + (y + 0.5) * s, g.origin[2] + (z + 0.5) * s);
      mesh.setMatrixAt(k++, m);
    }
    mesh.castShadow = true;
    return mesh;
  }

  private brickMesh(g: VoxelGrid, color: string): InstancedMesh | null {
    const list = bricks(g);
    if (!list.length) return null;
    const s = g.step;
    // Unit brick with softened edges; each instance is stretched along its run (mortar gap 6 %).
    const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
    const mesh = new InstancedMesh(geo, new MeshStandardMaterial({ color: new Color(color), roughness: 0.85 }), list.length);
    const m = new Matrix4();
    list.forEach((b, i) => {
      const lx = b.axis === 0 ? b.len : 1, ly = b.axis === 1 ? b.len : 1;
      m.makeScale(lx * s - 0.06 * s, ly * s - 0.06 * s, s * 0.94);
      m.setPosition(g.origin[0] + (b.x + lx / 2) * s, g.origin[1] + (b.y + ly / 2) * s, g.origin[2] + (b.z + 0.5) * s);
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true;
    return mesh;
  }

  setPlacing(type: string | null) {
    this.placing = type;
    this.renderer.domElement.classList.toggle('placing', !!type);
    this.hooks.onPlacingChange?.(type);
    this.attachGizmo();
  }

  /** Screen (client) coordinates of an object's bbox centre. Used by box selection and tests. */
  projectToScreen(id: string): { x: number; y: number } | null {
    const o = findObject(this.store.doc.objects, id);
    if (!o) return null;
    const c = exactWorldBounds(o).getCenter(new Vector3()).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((c.x + 1) / 2) * r.width, y: r.top + ((1 - c.y) / 2) * r.height };
  }

  worldToScreen(p: Vec3): { x: number; y: number } {
    const c = new Vector3(...p).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((c.x + 1) / 2) * r.width, y: r.top + ((1 - c.y) / 2) * r.height };
  }

  // ---------- contact shadows ----------
  /** Visible solids that would cast a contact shadow. */
  shadowCasterCount(): number {
    let n = 0;
    this.world.traverse((o) => { if ((o as Mesh).isMesh && o.castShadow) n++; });
    return n;
  }

  setShadowPref(pref: ShadowPref) {
    this.shadowPref = pref;
    this.updateShadowBudget();
  }

  /** Switch the shadow pass on/off according to core/perf.ts (auto-off above N shapes). */
  private updateShadowBudget() {
    const on = shadowsAllowed(this.shadowCasterCount(), this.shadowPref);
    if (on === this.shadowsActive && this.renderer.shadowMap.enabled === on) return;
    this.shadowsActive = on;
    this.renderer.shadowMap.enabled = on;
    this.renderer.shadowMap.needsUpdate = true;
    this.keyLight.castShadow = on;
    if (this.catcher) this.catcher.visible = on;
    this.scene.traverse((o) => {
      const m = (o as Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x: Material) => { x.needsUpdate = true; });
    });
    this.container.dataset.shadows = on ? 'on' : 'off';
    this.requestRender();
  }

  /**
   * QA / performance helper: renders `frames` frames while orbiting slightly and
   * returns frame-time statistics. Each frame is forced to finish (1-pixel read)
   * so the time includes the GPU (or SwiftShader) work.
   */
  benchmark(frames = 60, shadowEveryFrame = false): ReturnType<typeof frameStats> & { shadows: boolean; casters: number } {
    const gl = this.renderer.getContext();
    const px = new Uint8Array(4);
    const times: number[] = [];
    const target = this.orbit.target.clone();
    const start = this.camera.position.clone();
    for (let i = 0; i < frames + 3; i++) {
      const a = (i / frames) * 0.3;
      const off = start.clone().sub(target).applyAxisAngle(new Vector3(0, 0, 1), a);
      this.camera.position.copy(target).add(off);
      this.camera.lookAt(target);
      if (shadowEveryFrame || i === 0) this.renderer.shadowMap.needsUpdate = true;
      const t0 = performance.now();
      this.renderer.render(this.scene, this.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (i >= 3) times.push(performance.now() - t0); // skip warm-up (shader compile)
    }
    this.camera.position.copy(start);
    this.camera.lookAt(target);
    this.orbit.update();
    this.requestRender();
    return { ...frameStats(times), shadows: this.shadowsActive, casters: this.shadowCasterCount() };
  }

  // ---------- camera ----------
  /** Unit vector from the orbit target towards the camera. */
  getViewDirection(): Vec3 {
    const d = this.camera.position.clone().sub(this.orbit.target).normalize();
    return [d.x, d.y, d.z];
  }

  /** Orient the camera so it looks at the current target from `dir` (keeps the distance). */
  setViewDirection(dir: Vec3) {
    this.setCameraTo(new Vector3(...dir), this.orbit.target.clone(), this.camera.position.distanceTo(this.orbit.target));
  }

  /** Orbit around the target by screen-space pixels (used by the view cube drag). */
  orbitBy(dxPx: number, dyPx: number) {
    const target = this.orbit.target;
    const off = this.camera.position.clone().sub(target);
    const r = off.length();
    let az = Math.atan2(off.y, off.x) - dxPx * 0.01;
    let el = Math.asin(MathUtils.clamp(off.z / r, -1, 1)) + dyPx * 0.01;
    el = MathUtils.clamp(el, -Math.PI / 2 + 0.001, Math.PI / 2 - 0.001);
    if (!Number.isFinite(az)) az = 0;
    const dir = new Vector3(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el));
    this.setCameraTo(dir, target.clone(), r);
  }

  private setCameraTo(dir: Vector3, target: Vector3, dist: number) {
    this.camera.position.copy(target).addScaledVector(dir.normalize(), dist);
    this.orbit.target.copy(target);
    this.camera.lookAt(target);
    if (this.camera instanceof OrthographicCamera) {
      const h = dist * Math.tan(MathUtils.degToRad(22.5));
      this.camera.zoom = this.ortho.top / h;
      this.camera.updateProjectionMatrix();
    }
    this.orbit.update();
    this.requestRender();
  }

  viewHome() { this.setCameraTo(new Vector3(0.55, -1, 0.85), new Vector3(0, 0, 0), this.planeSizeOr200() * 1.25); }
  viewTop() { this.setCameraTo(new Vector3(0, -0.0001, 1), this.orbit.target.clone(), this.camera.position.distanceTo(this.orbit.target)); }
  viewFront() { this.setCameraTo(new Vector3(0, -1, 0.0001), this.orbit.target.clone(), this.camera.position.distanceTo(this.orbit.target)); }
  private planeSizeOr200() { return this.planeSize > 0 ? this.planeSize : 200; }

  fit() {
    const { doc, selection } = this.store;
    const visible = doc.objects.filter((o) => !o.hidden);
    const ids = selection.length ? selection : visible.map((o) => o.id);
    let box: Box3;
    if (ids.length) box = selectionBounds(doc.objects, ids);
    else box = new Box3(new Vector3(-this.planeSize / 2, -this.planeSize / 2, 0), new Vector3(this.planeSize / 2, this.planeSize / 2, 1));
    const c = box.getCenter(new Vector3());
    const radius = Math.max(box.getSize(new Vector3()).length() / 2, 5);
    const dist = (radius / Math.sin(MathUtils.degToRad(22.5))) * 1.05;
    const dir = this.camera.position.clone().sub(this.orbit.target);
    this.setCameraTo(dir.lengthSq() > 0 ? dir : new Vector3(0.55, -1, 0.85), c, dist);
  }

  toggleOrtho(): boolean {
    const from = this.camera;
    const to = from === this.persp ? this.ortho : this.persp;
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    this.camera = to;
    this.orbit.object = to;
    (this.gizmo as unknown as { camera: Camera }).camera = to;
    this.resize();
    const dist = to.position.distanceTo(this.orbit.target);
    this.setCameraTo(to.position.clone().sub(this.orbit.target), this.orbit.target.clone(), dist);
    return to === this.ortho;
  }

  zoomBy(factor: number) {
    const dir = this.camera.position.clone().sub(this.orbit.target);
    if (this.camera instanceof OrthographicCamera) {
      this.camera.zoom = MathUtils.clamp(this.camera.zoom / factor, 0.01, 1000);
      this.camera.updateProjectionMatrix();
    } else {
      dir.multiplyScalar(factor);
      const len = MathUtils.clamp(dir.length(), this.orbit.minDistance, this.orbit.maxDistance);
      this.camera.position.copy(this.orbit.target).add(dir.setLength(len));
    }
    this.orbit.update();
    this.requestRender();
  }
}

function sameExceptTransform(a: SceneObject, b: SceneObject): boolean {
  const { transform: _ta, ...ra } = a;
  const { transform: _tb, ...rb } = b;
  void _ta; void _tb;
  const ka = Object.keys(ra) as (keyof typeof ra)[];
  return ka.length === Object.keys(rb).length && ka.every((k) => ra[k] === (rb as typeof ra)[k]);
}

/** Keep each visible dimension >= 0.01 mm and never invert the shape while dragging. */
function clampScale(s: number, obj: SceneObject, axis: number): number {
  const size = objectGeometry(obj).boundingBox!.getSize(new Vector3()).getComponent(axis);
  const min = size > 0 ? 0.01 / size : 0.01;
  const sign = Math.sign(obj.transform.scale[axis]) || 1;
  const v = Math.abs(s) < min || Math.sign(s) !== sign ? min * sign : s;
  return v;
}

/** Orthonormal frame with Z along `normal`, X kept as close to world X as possible. */
export function workplaneMatrix(origin: Vector3, normal: Vector3): Matrix4 {
  const z = normal.clone().normalize();
  const ref = Math.abs(z.dot(new Vector3(1, 0, 0))) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const y = z.clone().cross(ref).normalize();
  const x = y.clone().cross(z).normalize();
  const m = new Matrix4().makeBasis(x, y, z);
  m.setPosition(origin.x, origin.y, origin.z);
  return m;
}
