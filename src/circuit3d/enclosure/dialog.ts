/** «Generar caja» dialog: live 3D preview of the EV-1 enclosure, parameters, and STL export (box and optional lid). Loaded on demand. */
import { AmbientLight, BufferGeometry, DirectionalLight, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer, Box3, CylinderGeometry, BoxGeometry } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { C } from '../../circuits/colors';
import { ct } from '../../circuits/i18n';
import { download, h } from '../../ui/dom';
import { exportSTLBinary } from '../../core/stl';
import { currentTheme } from '../../theme';
import { col } from '../colors3d';
import { boxFileName, clampClearance, CLEARANCE_MAX, CLEARANCE_MIN, DEFAULT_ENCLOSURE, generateEnclosure, lidFileName, toStlFrame, PCB_D, PCB_T, PCB_W, type EnclosureParams } from './ev1-box';

export interface EnclosureDialog { dialog: HTMLDialogElement; regenerate(): number; dispose(): void }

export function openEnclosureDialog(host: HTMLElement, projectName: () => string): EnclosureDialog {
  const t = currentTheme();
  const params: EnclosureParams = { ...DEFAULT_ENCLOSURE };
  const num = (id: string, label: string, min: number, max: number, step: number, value: number) =>
    h('label', { class: 'cx-case-field' }, h('span', {}, label), h('input', { type: 'number', 'data-testid': id, min: String(min), max: String(max), step: String(step), value: String(value) })) as HTMLLabelElement;
  const wall = num('case-wall', ct('caseWall'), 1.2, 4, 0.1, params.wall);
  const clear = num('case-clearance', ct('caseClearance'), CLEARANCE_MIN, CLEARANCE_MAX, 0.1, params.clearance);
  const lid = h('input', { type: 'checkbox', 'data-testid': 'case-lid' }) as HTMLInputElement;
  const info = h('p', { class: 'cx-case-info', 'data-testid': 'case-info', role: 'status' });
  const canvasHost = h('div', { class: 'cx-case-view', 'data-testid': 'case-preview' });
  const exportBtn = h('button', { class: 'cx-btn cx-primary', 'data-testid': 'case-export' }, ct('caseExport')) as HTMLButtonElement;
  const closeBtn = h('button', { class: 'cx-btn', 'data-testid': 'case-close' }, ct('caseClose')) as HTMLButtonElement;
  const dialog = h('dialog', { class: 'cx-dialog cx-case', 'data-testid': 'case-dialog', 'aria-label': ct('genCase') },
    h('h2', {}, ct('genCase')), h('p', { class: 'cx-muted' }, ct('caseIntro')),
    h('div', { class: 'cx-case-body' }, canvasHost,
      h('div', { class: 'cx-case-side' }, wall, clear, h('label', { class: 'cx-case-field cx-case-check' }, lid, h('span', {}, ct('caseLid'))), info,
        h('p', { class: 'cx-muted' }, ct('casePrint')),
        h('div', { class: 'cx-row' }, exportBtn, closeBtn)))) as HTMLDialogElement;

  // Preview scene (theme colours: viewport background, surface, muted, select).
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.domElement.dataset.testid = 'case-canvas';
  canvasHost.append(renderer.domElement);
  const scene = new Scene();
  scene.background = col(t.scene.background);
  scene.add(new AmbientLight(col(t.scene.lightSky), 1.8));
  const key = new DirectionalLight(col(t.scene.lightKey), 2);
  key.position.set(-120, 220, 160);
  scene.add(key);
  const camera = new PerspectiveCamera(35, 1, 1, 3000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  const group = new Group();
  scene.add(group);
  const disposables: { dispose(): void }[] = [];
  let raf = 0;
  const render = () => { raf = 0; renderer.render(scene, camera); };
  const request = () => { if (!raf) raf = requestAnimationFrame(render); };
  controls.addEventListener('change', request);
  const resize = () => {
    const w = canvasHost.clientWidth, hh = canvasHost.clientHeight;
    if (!w || !hh) return;
    renderer.setSize(w, hh, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / hh; camera.updateProjectionMatrix(); request();
  };
  const ro = new ResizeObserver(resize);
  let fitted = false;

  const mat = (c: string, o = 1) => { const m = new MeshStandardMaterial({ color: col(c), roughness: 0.7, metalness: 0, transparent: o < 1, opacity: o }); disposables.push(m); return m; };
  const addMesh = (g: BufferGeometry, m: MeshStandardMaterial, edges = true) => {
    const mesh = new Mesh(g, m); group.add(mesh); disposables.push(g);
    if (edges) { const e = new EdgesGeometry(g, 35); const l = new LineSegments(e, new LineBasicMaterial({ color: col(t.css.lineStrong) })); group.add(l); disposables.push(e, l.material as LineBasicMaterial); }
    return mesh;
  };
  let lastMs = 0;
  let current: ReturnType<typeof generateEnclosure> | null = null;
  const regenerate = () => {
    const t0 = performance.now();
    params.wall = Math.min(4, Math.max(1.2, Number(wall.querySelector('input')!.value) || DEFAULT_ENCLOSURE.wall));
    params.clearance = clampClearance(clear.querySelector('input')!.value);
    params.lid = lid.checked;
    for (const c of [...group.children]) group.remove(c);
    for (const d of disposables.splice(0)) d.dispose();
    current = generateEnclosure(params);
    const { box, lid: lidGeo, dims } = current;
    addMesh(box, mat(t.css.panel));
    // posts highlighted in the selection colour (open sleeve, so the screw hole stays visible); ghost board resting on them
    for (const [x, z] of dims.posts) {
      const g = new CylinderGeometry(params.postDiameter / 2 + 0.08, params.postDiameter / 2 + 0.08, params.postHeight, 32, 1, true);
      g.translate(x, params.wall + params.postHeight / 2, z);
      addMesh(g, mat(t.scene.select), false);
    }
    const ox = params.wall + params.clearance;
    const pcb = new BoxGeometry(PCB_W, PCB_T, PCB_D);
    pcb.translate(ox + PCB_W / 2, dims.boardTop - PCB_T / 2, ox + PCB_D / 2);
    addMesh(pcb, mat(C.boardPcb, 0.55), false);
    if (lidGeo) { const g = lidGeo.clone(); g.translate(dims.outer[0] + 12, 0, 0); addMesh(g, mat(t.css.muted)); }
    const b = new Box3().setFromObject(group);
    const center = b.getCenter(new Vector3()), size = b.getSize(new Vector3());
    if (!fitted) {
      const dist = (size.length() / 2) / Math.sin((camera.fov * Math.PI) / 360) * 0.95;
      camera.position.copy(center).add(new Vector3(-0.5, 0.85, 0.9).normalize().multiplyScalar(dist));
      controls.target.copy(center); controls.update(); fitted = true;
    }
    lastMs = performance.now() - t0;
    info.textContent = ct('caseInfo', dims.outer[0].toFixed(1), dims.outer[2].toFixed(1), dims.outer[1].toFixed(1), Math.round(lastMs));
    info.dataset.ms = String(Math.round(lastMs));
    info.dataset.outer = dims.outer.map((v) => v.toFixed(2)).join('x');
    info.dataset.lid = String(!!lidGeo);
    request();
    return lastMs;
  };
  for (const el of [wall, clear]) el.querySelector('input')!.addEventListener('input', regenerate);
  // Out-of-range or empty clearance is rewritten with the value actually used (clamped to [0.2, 1.0], or the default).
  const normalizeClear = () => { const i = clear.querySelector('input')!; const v = String(clampClearance(i.value)); if (i.value !== v) { i.value = v; regenerate(); } };
  clear.querySelector('input')!.addEventListener('change', normalizeClear);
  lid.addEventListener('change', regenerate);
  exportBtn.addEventListener('click', () => {
    normalizeClear();
    if (!current) return;
    const name = projectName();
    download(boxFileName(name), exportSTLBinary(toStlFrame(current.box)), 'model/stl');
    const lg = current.lid;
    if (lg) setTimeout(() => download(lidFileName(name), exportSTLBinary(toStlFrame(lg)), 'model/stl'), 250);
  });
  const dispose = () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); for (const d of disposables.splice(0)) d.dispose(); renderer.dispose(); dialog.remove(); };
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', dispose);
  host.append(dialog);
  dialog.showModal();
  ro.observe(canvasHost);
  resize();
  regenerate();
  return { dialog, regenerate, dispose };
}
