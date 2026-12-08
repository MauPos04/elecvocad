/**
 * 3D board view (1.10.0): the board built by `board3d.ts` in its own renderer with an orbit camera. Renders on demand
 * (board change, camera move, resize); nothing runs while hidden. Loaded only when the 3D button is pressed.
 */
import { AmbientLight, Box3, Color, DirectionalLight, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { currentTheme } from '../../theme';
import type { Board, Connectivity } from './board';
import { buildBoard3d, paintSide, type Board3d } from './board3d';

export class PcbBoard3dView {
  readonly el: HTMLElement;
  private canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(35, 1, 1, 5000);
  private controls: OrbitControls;
  private built: Board3d | null = null;
  private ro: ResizeObserver;
  private framed = false;
  /** Milliseconds the last scene build took (textures and meshes). */
  lastBuildMs = 0;

  constructor(label: string) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cx-pcb3d-canvas';
    this.canvas.dataset.testid = 'pcb-3d-canvas';
    this.canvas.setAttribute('aria-label', label);
    this.canvas.setAttribute('role', 'img');
    this.el = document.createElement('div');
    this.el.className = 'cx-pcb3d';
    this.el.dataset.testid = 'pcb-3d';
    this.el.append(this.canvas);
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = false;
    this.controls.addEventListener('change', () => this.render());
    const sc = currentTheme().scene;
    this.scene.add(new AmbientLight(new Color(sc.lightSky), 1.6));
    const key = new DirectionalLight(new Color(sc.lightKey), 1.8);
    key.position.set(-60, 120, 90);
    const back = new DirectionalLight(new Color(sc.lightKey), 0.6);
    back.position.set(80, -60, -100);
    this.scene.add(key, back);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.el);
  }

  setBoard(b: Board, con: Connectivity) {
    const t0 = performance.now();
    if (this.built) { this.scene.remove(this.built.group); this.built.dispose(); }
    this.built = buildBoard3d(b, (side) => paintSide(b, con, side));
    this.scene.add(this.built.group);
    this.scene.background = new Color(currentTheme().scene.background);
    this.el.dataset.bodies = String(this.built.bodies);
    this.el.dataset.holes = String(this.built.holes);
    if (!this.framed) this.frame();
    this.lastBuildMs = performance.now() - t0;
    this.render();
  }
  /** Three-quarter view of the whole board. */
  frame() {
    if (!this.built) return;
    const box = new Box3().setFromObject(this.built.group);
    const c = box.getCenter(new Vector3()), size = box.getSize(new Vector3()).length();
    this.camera.position.set(c.x - size * 0.45, c.y + size * 1.35, c.z + size * 1.55);
    this.controls.target.copy(c);
    this.controls.update();
    this.framed = true;
  }
  private resize() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / r.height;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }
  render() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (this.canvas.width !== Math.floor(r.width * this.renderer.getPixelRatio())) { this.resize(); return; }
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.ro.disconnect();
    this.controls.dispose();
    if (this.built) this.built.dispose();
    this.renderer.dispose();
  }
}
