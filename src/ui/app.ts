import { Matrix4, Mesh, MeshStandardMaterial, Scene, Vector3 } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { brandLogoSrc } from '../brand';
import { APP_NAME, APP_VERSION, TEST_HOOKS } from '../config';
import { currentSchemePref, currentTheme, isThemeDevEnabled, listThemes, onThemeChange, setScheme, setTheme, type SchemePreference } from '../theme';
import { exactWorldBounds, exportGeometry, gearTeeth, objectDimensions, worldGeometry } from '../core/geometry';
import { meshTopology, meshVolume, triangleCount } from '../core/geometry-utils';
import { csgEngine, projectOutline } from '../core/csg';
import { EXAMPLES_3D } from '../core/examples3d';
import * as ops from '../core/ops';
import { loadFromStorage, saveToStorage } from '../core/persistence';
import { IdbProjectStore, MemoryProjectStore, ProjectLibrary, newProjectId } from '../core/library';
import { APP_ID } from '../config';
import { onProjectExtensionChange, parseProject, PROJECT_EXTENSION, resetProjectExtensions, serializeProject } from '../core/serialize';
import { exportOBJ, exportSTLAscii, exportSTLBinary, outlineToSVG, parseSTLAsync } from '../core/stl';
import { parseOBJ, scalePositions, svgToPositions } from '../core/importers';
import { EditorStore } from '../core/store';
import type { DocumentState, PrimitiveParams, PrimitiveType, SceneObject, Transform, Vec3 } from '../core/types';
import { download, h, sanitizeFileName } from './dom';
import { getLang, LANG_LABEL, LANG_OPTIONS, setLang, shapeName, t, themeName, type Lang } from './i18n';
import { icon } from './icons';
import { applyPanelLayout, loadPanels, mountPanel, savePanels, type PanelsState } from './panels';
import { Viewport, type GizmoMode } from './viewport';
import { Catalog } from './catalog';
import type { CatalogItem } from './catalog-state';
import { IdbPieceStore, MemoryPieceStore, PieceLibrary, instantiatePiece, type PieceRecord } from '../core/pieces';
import { SHADOW_MAX_SHAPES } from '../core/perf';
import { thumbs } from './thumbs';
import { hideTooltip, tip, tooltip, upgradeTitles } from './tooltip';
import { ViewCube } from './viewcube';
import { Editor19 } from './editor19';
import { PhysicsLab } from './physics-lab';
import { t111 } from './i18n111';
import { t19 } from './i18n19';

const SHAPE_ICON: Record<PrimitiveType, string> = {
  box: 'box', cylinder: 'cylinder', sphere: 'sphere', cone: 'cone', pyramid: 'pyramid', wedge: 'wedge', roof: 'top',
  halfsphere: 'sphere', torus: 'torus', tube: 'tube', paraboloid: 'cone', polygon: 'solid', star: 'star', heart: 'heart', gear: 'gear', text: 'text',
  capsule: 'capsule', nut: 'nut', arrow: 'arrow', cross: 'cross', sketch: 'pencil',
};
const SNAPS = [0, 0.1, 0.25, 0.5, 1, 2, 5, 10];
const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
const LANG_KEY = 'elecvocad:lang';
const CURRENT_KEY = `${APP_ID}:current-project`;
const SECTIONS_KEY = `${APP_ID}:inspector-sections`;
const FACES_KEY = `${APP_ID}:place-on-faces`;

interface DupState { pairs: { from: Transform; id: string }[] }

export class App {
  readonly store: EditorStore;
  viewport!: Viewport;
  private projectName: string;
  private projectId: string;
  readonly library: ProjectLibrary;
  private saveState: 'saved' | 'saving' | 'error' = 'saved';
  private saveTimer: number | undefined;
  private lastDup: DupState | null = null;
  private clipboard: SceneObject[] = [];
  private ruler: Vec3 | null = null;
  private symmetric = false;
  private notesVisible = true;
  private openNoteId: string | null = null;
  private noteEls = new Map<string, HTMLElement>();
  private els: Record<string, HTMLElement> = {};
  private panels: PanelsState = loadPanels(typeof localStorage === 'undefined' ? null : localStorage);
  private unsubTheme: (() => void) | undefined;
  private catalog!: Catalog;
  private viewCube!: ViewCube;
  private pieceLib: PieceLibrary;
  private piecesCache: PieceRecord[] = [];
  /** Catalogue item being placed with the mouse (keeps preset params / hole flag). */
  private pending: { item: CatalogItem; hole: boolean } | null = null;
  private triCache = new WeakMap<SceneObject, number>();
  private sectionsOpen: Record<string, boolean> = (() => { try { return JSON.parse(safeGet(SECTIONS_KEY) ?? '{}') as Record<string, boolean>; } catch { return {}; } })();
  private thumbsWarned = false;
  /** 1.9.0 tools: drawing, measuring, faces, group editing, versions, laser, 3MF, block views, 3D code blocks. */
  readonly x19: Editor19;
  readonly phys: PhysicsLab;

  constructor(private root: HTMLElement) {
    const storedLang = safeGet(LANG_KEY);
    setLang(storedLang === 'en' ? 'en' : 'es');
    const restored = loadFromStorage(window.localStorage);
    this.store = new EditorStore(restored?.doc);
    this.projectName = restored?.name ?? t('untitled');
    this.projectId = safeGet(CURRENT_KEY) ?? newProjectId();
    safeSet(CURRENT_KEY, this.projectId);
    let backend;
    try { backend = typeof indexedDB !== 'undefined' ? new IdbProjectStore(`${APP_ID}-projects`) : new MemoryProjectStore(); } catch { backend = new MemoryProjectStore(); }
    this.library = new ProjectLibrary(backend, t('untitled'));
    let pieceBackend;
    try { pieceBackend = typeof indexedDB !== 'undefined' ? new IdbPieceStore(`${APP_ID}-pieces`) : new MemoryPieceStore(); } catch { pieceBackend = new MemoryPieceStore(); }
    this.pieceLib = new PieceLibrary(pieceBackend, t('piece'));
    this.x19 = new Editor19({
      store: this.store, viewport: () => this.viewport, root: this.root, toast: (m, ms) => this.toast(m, ms),
      projectId: () => this.projectId, projectName: () => this.projectName, refresh: () => this.refresh(), flush: () => this.flushSave(),
      hint: (text) => { const el = this.els.toolHint; if (!el) return; el.hidden = !text; el.textContent = text ?? ''; },
    });
    this.phys = new PhysicsLab({ store: this.store, viewport: () => this.viewport, root: this.root, toast: (m, ms) => this.toast(m, ms), projectName: () => this.projectName });
    this.render();
    void this.reloadPieces();
    this.store.subscribe(() => { this.refresh(); this.scheduleSave(); });
    onProjectExtensionChange(() => this.scheduleSave());
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('beforeunload', (e) => {
      if (this.saveState === 'saving') { this.flushSave(); e.preventDefault(); }
    });
    window.addEventListener('storage', (e) => {
      if (e.key && e.key.endsWith(':autosave')) this.toast(getLang() === 'en' ? 'This project changed in another tab.' : 'El proyecto cambió en otra pestaña.');
    });
    if (TEST_HOOKS) (window as unknown as { __elecvocad: unknown }).__elecvocad = {
      app: this, store: this.store, viewport: this.viewport, ops, ready: true, serialize: () => serializeProject(this.store.doc, this.projectName), engine: csgEngine(), pieces: this.pieceLib, shadowMax: SHADOW_MAX_SHAPES,
      /** Test/QA helper: metrics of what would be exported right now. */
      metrics: () => {
        const g = exportGeometry(this.store.doc.objects);
        if (!g.getAttribute('position')) return { triangles: 0, volume: 0, closed: false };
        return { triangles: triangleCount(g), volume: meshVolume(g), ...meshTopology(g) };
      },
    };
  }

  // ---------------- layout ----------------
  private render() {
    this.root.replaceChildren();
    document.documentElement.lang = getLang();
    document.title = `${APP_NAME} — ${getLang() === 'en' ? 'circuit simulator with the EV-1 board and a 3D view' : 'simulador de circuitos con placa EV-1 y vista 3D'}`;
    const btn = (id: string, ic: string, label: string, onclick: () => void, extra: Record<string, string> = {}) =>
      h('button', { class: 'tb', 'data-testid': id, title: label, 'aria-label': label, onclick: () => onclick(), ...extra }, icon(ic), h('span', { class: 'tb-label' }, label));

    const nameInput = h('input', { class: 'project-name', 'data-testid': 'project-name', 'aria-label': t('project'), value: this.projectName, maxlength: 80 });
    nameInput.addEventListener('change', () => { this.projectName = nameInput.value.trim() || t('untitled'); nameInput.value = this.projectName; this.scheduleSave(); });

    const exportMenu = h('details', { class: 'menu', 'data-testid': 'export-menu' },
      h('summary', { class: 'tb', title: t('export'), 'aria-label': t('export') }, icon('download'), h('span', { class: 'tb-label' }, t('export'))),
      h('div', { class: 'menu-pop' },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-testid': 'export-selection-only', id: 'export-sel' }), t('onlySelection')),
        h('button', { 'data-testid': 'btn-export-stl', onclick: () => this.exportFile('stl') }, t('exportStl')),
        h('button', { 'data-testid': 'btn-export-stl-ascii', onclick: () => this.exportFile('stl-ascii') }, t('exportStlAscii')),
        h('button', { 'data-testid': 'btn-export-obj', onclick: () => this.exportFile('obj') }, t('exportObj')),
        h('button', { 'data-testid': 'btn-export-glb', onclick: () => this.exportFile('glb') }, t('exportGlb')),
        h('button', { 'data-testid': 'btn-export-svg', onclick: () => this.exportFile('svg') }, t('exportSvg')),
        h('button', { 'data-testid': 'btn-export-laser', onclick: () => this.x19.showLaser() }, t19('exportLaser')),
        h('button', { 'data-testid': 'btn-export-3mf', onclick: () => this.x19.export3mf() }, t19('export3mf')),
      ));
    const drawMenu = h('details', { class: 'menu', 'data-testid': 'draw-menu' },
      h('summary', { class: 'tb', title: `${t19('draw')} (P)`, 'aria-label': t19('draw'), 'data-testid': 'btn-draw' }, icon('pencil'), h('span', { class: 'tb-label' }, t19('draw'))),
      h('div', { class: 'menu-pop' },
        h('button', { 'data-testid': 'draw-free', onclick: () => this.x19.startDraw('free') }, icon('pencil', 16), ` ${t19('drawFreehand')} (P)`),
        h('button', { 'data-testid': 'draw-line', onclick: () => this.x19.startDraw('line') }, icon('measure', 16), ` ${t19('drawLine')}`),
        h('button', { 'data-testid': 'draw-curve', onclick: () => this.x19.startDraw('curve') }, icon('spline', 16), ` ${t19('drawCurve')}`)));

    const alignMenu = h('details', { class: 'menu', 'data-testid': 'align-menu' },
      h('summary', { class: 'tb', title: `${t('align')} (L)`, 'aria-label': t('align'), 'data-testid': 'btn-align' }, icon('alignCenter'), h('span', { class: 'tb-label' }, t('align'))),
      h('div', { class: 'menu-pop align-grid' },
        h('label', { class: 'align-pin' }, `${t('alignRef')}: `, this.els.alignPin = h('select', { 'data-testid': 'align-pin', 'aria-label': t('alignRef') })),
        ...(['X', 'Y', 'Z'] as const).flatMap((ax, i) =>
        (['min', 'center', 'max'] as const).map((m) => h('button', {
          'data-testid': `align-${ax.toLowerCase()}-${m}`, title: `${t(m)} ${ax}`,
          onclick: () => this.align(i as 0 | 1 | 2, m),
        }, `${t(m)} ${ax}`)))));
    alignMenu.addEventListener('toggle', () => {
      if (!alignMenu.open) return;
      const pinSel = this.els.alignPin as HTMLSelectElement;
      pinSel.replaceChildren(h('option', { value: '' }, t('alignSelection')),
        ...this.store.selection.map((id) => h('option', { value: id }, ops.findObject(this.store.doc.objects, id)?.name ?? id)));
    });

    const mirrorMenu = h('details', { class: 'menu', 'data-testid': 'mirror-menu' },
      h('summary', { class: 'tb', title: `${t('mirror')} (M)`, 'aria-label': t('mirror') }, icon('mirror'), h('span', { class: 'tb-label' }, t('mirror'))),
      h('div', { class: 'menu-pop' }, ...(['X', 'Y', 'Z'] as const).map((ax, i) => h('button', { 'data-testid': `mirror-${ax.toLowerCase()}`, onclick: () => this.mirror(i as 0 | 1 | 2) }, `${t('mirror')} ${ax}`))));

    const langSel = h('select', { 'data-testid': 'lang-select', 'aria-label': LANG_LABEL, class: 'lang' },
      ...LANG_OPTIONS.map(([v, name]) => h('option', { value: v, selected: getLang() === v }, name)));
    langSel.addEventListener('change', () => { setLang(langSel.value as Lang); safeSet(LANG_KEY, langSel.value); this.rerender(); });

    const header = h('header', { class: 'topbar' },
      h('div', { class: 'brand' }, brandLogo()),
      nameInput,
      (this.els.saveIndicator = h('span', { class: 'save-ind', 'data-testid': 'save-indicator', role: 'status' }, t('saved'))),
      h('div', { class: 'sep' }),
      btn('btn-new', 'newFile', t('newProject'), () => this.newProject()),
      btn('btn-projects', 'projects', t('projects'), () => void this.showProjects()),
      btn('btn-open', 'open', t('open'), () => this.els.openInput.click()),
      btn('btn-save', 'save', t('save'), () => this.saveFile()),
      btn('btn-import', 'upload', t('import'), () => this.els.importInput.click()),
      exportMenu,
      h('div', { class: 'sep' }),
      (this.els.undo = btn('btn-undo', 'undo', `${t('undo')} (Ctrl+Z)`, () => this.undo())),
      (this.els.redo = btn('btn-redo', 'redo', `${t('redo')} (Ctrl+Y)`, () => this.redo())),
      h('div', { class: 'sep' }),
      (this.els.dup = btn('btn-duplicate', 'copy', `${t('duplicate')} (Ctrl+D)`, () => this.duplicate())),
      (this.els.del = btn('btn-delete', 'trash', `${t('delete')} (${t('delKey')})`, () => this.remove())),
      h('div', { class: 'sep' }),
      (this.els.group = btn('btn-group', 'group', `${t('group')} (Ctrl+G)`, () => this.group('union'))),
      (this.els.bundle = btn('btn-bundle', 'layers', `${t('bundle')} (Ctrl+B)`, () => this.group('bundle'))),
      (this.els.ungroup = btn('btn-ungroup', 'ungroup', `${t('ungroup')} (Ctrl+Shift+G)`, () => this.ungroup())),
      alignMenu, mirrorMenu,
      (this.els.drop = btn('btn-drop', 'drop', `${t('drop')} (D)`, () => this.dropToPlane())),
      h('div', { class: 'sep' }),
      btn('btn-workplane', 'workplane', `${t('workplane')} (W)`, () => this.startWorkplane()),
      btn('btn-ruler', 'ruler', `${t('ruler')} (R)`, () => this.toggleRuler()),
      drawMenu,
      btn('btn-measure', 'measure', `${t19('measure')} (K)`, () => this.x19.toggleMeasure(), { 'aria-pressed': 'false' }),
      btn('btn-place-face', 'magnet', `${t19('placeOnFace')} (O)`, () => this.x19.startPlaceOnFace(), { 'aria-pressed': 'false' }),
      (this.els.editGroup = btn('btn-edit-group', 'editGroup', `${t19('editGroup')} (E)`, () => this.x19.editGroup())),
      btn('btn-versions', 'history', t19('versions'), () => void this.x19.showVersions()),
      btn('btn-blocks3d', 'code', t19('blocks3d'), () => void this.x19.showBlocks()),
      btn('btn-physics', 'physics', t111('physTitle'), () => this.phys.toggle()),
      (this.els.basePlane = btn('btn-base-plane', 'home', t('basePlane'), () => this.viewport.setWorkplane(null), { hidden: '' })),
      h('div', { class: 'grow' }),
      h('label', { class: 'lang-wrap', title: LANG_LABEL, 'data-testid': 'lang-picker' }, icon('globe', 16), langSel),
      btn('btn-help', 'help', t('help'), () => (this.els.help as HTMLDialogElement).showModal()),
    );
    this.els.alignMenu = alignMenu;

    // shapes panel: catalogue tabs + drawer (design v2)
    this.catalog?.closeDrawer(false);
    this.catalog = new Catalog({
      useItem: (item, o) => this.useCatalogItem(item, o.hole, o.keyboard),
      dragItem: (item, hole) => { this.pending = { item, hole }; },
      iconFor: (type) => shapeIcon(type, SHAPE_ICON[type]),
      pieces: () => this.piecesCache,
      insertPiece: (id) => void this.insertPiece(id),
      insertExample: (id) => this.insertExample(id),
      deletePiece: (id) => void this.deletePiece(id),
      savePiece: (name) => this.saveSelectionAsPiece(name),
      selectionName: () => this.selectionName(),
      toast: (m) => this.toast(m),
      thumbsUnavailable: () => { if (!this.thumbsWarned) { this.thumbsWarned = true; this.toast(t('thumbsFallback')); } },
    });
    const shapesBody = this.catalog.panelBody;
    const leftMount = mountPanel({
      side: 'left', title: t('shapes'), testId: 'shapes', ariaLabel: t('shapes'),
      body: shapesBody, state: this.panels, onChange: (st) => this.persistPanels(st),
    });
    const left = leftMount.aside;

    // viewport
    const vp = h('main', { class: 'viewport', 'data-testid': 'viewport' });
    this.els.emptyHint = h('div', { class: 'hint', 'data-testid': 'empty-hint' }, t('emptyScene'));
    this.els.placingHint = h('div', { class: 'hint top', hidden: true, 'data-testid': 'placing-hint' }, t('placing'));
    const modeBtn = (m: GizmoMode, ic: string, label: string) => h('button', { class: 'tb mode', 'data-testid': `mode-${m}`, title: label, 'aria-label': label, 'aria-pressed': 'false', onclick: () => this.setMode(m) }, icon(ic));
    this.els.modes = h('div', { class: 'overlay modes', role: 'toolbar', 'aria-label': t('mode'), 'data-testid': 'modes-toolbar' },
      modeBtn('translate', 'move', t('moveMode')), modeBtn('rotate', 'rotate', t('rotateMode')), modeBtn('scale', 'scale', t('scaleMode')));
    const viewBtn = (id: string, ic: string, label: string, fn: () => void) => h('button', { class: 'tb', 'data-testid': id, title: label, 'aria-label': label, onclick: fn }, icon(ic));
    const views = h('div', { class: 'overlay views', role: 'toolbar', 'aria-label': t('views'), 'data-testid': 'views-toolbar' },
      viewBtn('view-home', 'home', t('viewHome'), () => this.viewport.viewHome()),
      viewBtn('view-top', 'top', t('viewTop'), () => this.viewport.viewTop()),
      viewBtn('view-front', 'solid', t('viewFront'), () => this.viewport.viewFront()),
      viewBtn('view-fit', 'focus', t('fit'), () => this.viewport.fit()),
      viewBtn('view-zoom-in', 'plus', '+', () => this.viewport.zoomBy(0.8)),
      viewBtn('view-zoom-out', 'minus', '−', () => this.viewport.zoomBy(1.25)),
      viewBtn('view-notes', 'notes', t('toggleNotes'), () => { this.notesVisible = !this.notesVisible; this.renderNotes(); }),
      viewBtn('view-style-normal', 'solid', t19('viewNormal'), () => this.x19.setViewStyle('normal')),
      viewBtn('view-style-blocks', 'blocks', t19('viewBlocks'), () => this.x19.setViewStyle('blocks')),
      viewBtn('view-style-bricks', 'bricks', t19('viewBricks'), () => this.x19.setViewStyle('bricks')),
    );
    this.els.notes = h('div', { class: 'notes-layer', 'data-testid': 'notes-layer' });
    this.viewCube = new ViewCube({
      lang: getLang(), ariaLabel: t('viewCube'),
      onPick: (dir) => this.viewport.setViewDirection(dir),
      onOrbit: (dx, dy) => this.viewport.orbitBy(dx, dy),
      onHome: () => this.viewport.viewHome(),
    });
    tooltip(this.viewCube.el, t('viewCube'));
    this.els.toolHint = h('div', { class: 'hint top', hidden: true, 'data-testid': 'tool-hint' });
    const measureLabel = h('div', { class: 'measure-label', hidden: true, 'data-testid': 'measure-label' });
    const groupBar = h('div', { class: 'group-edit-bar', hidden: true, 'data-testid': 'group-edit-bar' });
    vp.append(this.els.notes, this.els.emptyHint, this.els.placingHint, this.els.toolHint, measureLabel, groupBar, this.els.modes, views, this.viewCube.el);

    // inspector
    const inspMount = mountPanel({
      side: 'right', title: t('inspector'), testId: 'inspector', ariaLabel: t('inspector'),
      state: this.panels, onChange: (st) => this.persistPanels(st),
    });
    inspMount.body.setAttribute('data-testid', 'inspector');
    this.els.inspector = inspMount.body;
    this.els.inspectorPanel = inspMount.aside;

    // status bar
    const snapSel = h('select', { 'data-testid': 'snap-select', 'aria-label': t('grid') },
      ...SNAPS.map((s) => h('option', { value: String(s) }, s === 0 ? t('free') : `${String(s).replace('.', getLang() === 'es' ? ',' : '.')} mm`)));
    snapSel.addEventListener('change', () => this.store.run('Rejilla', (d) => ops.setSettings(d, { snap: Number(snapSel.value) })));
    const unitSel = h('select', { 'data-testid': 'units-select', 'aria-label': t('units') }, h('option', { value: 'mm' }, 'mm'), h('option', { value: 'in' }, 'in'));
    unitSel.addEventListener('change', () => this.store.run('Unidades', (d) => ops.setSettings(d, { units: unitSel.value as 'mm' | 'in' })));
    const planeInput = h('input', { type: 'number', min: 10, max: 1000, step: 10, 'data-testid': 'plane-size', 'aria-label': `${t('plane')} (mm)`, class: 'num small' });
    planeInput.addEventListener('change', () => {
      const v = Number(planeInput.value);
      if (!Number.isFinite(v) || v < 10 || v > 1000) { this.toast(t('planeRange')); planeInput.value = String(this.store.doc.settings.planeSize); return; }
      this.store.run('Plano', (d) => ops.setSettings(d, { planeSize: v }));
    });
    const orthoBtn = h('button', { class: 'link', 'data-testid': 'btn-ortho', onclick: () => { const o = this.viewport.toggleOrtho(); orthoBtn.textContent = o ? t('orthographic') : t('perspective'); } }, t('perspective'));
    orthoBtn.title = t('ortho');
    this.els.counts = h('span', { class: 'v2-chip mono', 'data-testid': 'counts' });
    this.els.selChip = h('span', { class: 'v2-chip', 'data-testid': 'status-selection' });
    this.els.shadowChip = h('span', { class: 'v2-chip warn', 'data-testid': 'status-shadows', hidden: true }, t('shadowsOff'));
    tooltip(this.els.shadowChip, t('shadowsOffWhy').replace('{n}', String(SHADOW_MAX_SHAPES)));
    // Theme picker only for development (?dev=1); Taller de cobre is the product theme.
    const themeSel = h('select', { 'data-testid': 'theme-select', 'aria-label': t('theme') },
      ...listThemes().map((th) => h('option', { value: th.id, selected: th.id === currentTheme().id ? '' : undefined }, themeName(th.id, th.name)))) as HTMLSelectElement;
    themeSel.value = currentTheme().id;
    themeSel.addEventListener('change', () => setTheme(themeSel.value, true));
    const themeLabel = h('label', { class: 'theme-dev', 'data-testid': 'theme-label' }, `${t('theme')}: `, themeSel);
    if (!isThemeDevEnabled()) themeLabel.hidden = true;
    // Claro / Noche / Sistema segmented control.
    const schemeSeg = h('div', { class: 'v2-seg', role: 'radiogroup', 'aria-label': t('scheme'), 'data-testid': 'scheme-seg' });
    const schemeBtns = (['light', 'dark', 'system'] as SchemePreference[]).map((pref) => {
      const label = pref === 'light' ? t('schemeLight') : pref === 'dark' ? t('schemeNight') : t('schemeSystem');
      const b = h('button', { role: 'radio', 'data-testid': `scheme-${pref}`, 'aria-checked': String(currentSchemePref() === pref), class: currentSchemePref() === pref ? 'on' : '' }, label);
      b.addEventListener('click', () => {
        setScheme(pref, true);
        schemeBtns.forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
      });
      b.addEventListener('keydown', (e) => {
        const i = schemeBtns.indexOf(b);
        const j = e.key === 'ArrowRight' ? (i + 1) % 3 : e.key === 'ArrowLeft' ? (i + 2) % 3 : -1;
        if (j >= 0) { e.preventDefault(); e.stopPropagation(); schemeBtns[j].click(); schemeBtns[j].focus(); }
      });
      b.tabIndex = currentSchemePref() === pref ? 0 : -1;
      return b;
    });
    schemeSeg.append(...schemeBtns);
    // The scheme can also be changed from Circuit mode: keep this control in sync.
    onThemeChange(() => schemeBtns.forEach((x, i) => {
      const on = (['light', 'dark', 'system'] as SchemePreference[])[i] === currentSchemePref();
      x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1;
    }));
    const facesBox = h('input', { type: 'checkbox', 'data-testid': 'toggle-faces', checked: safeGet(FACES_KEY) === '1' }) as HTMLInputElement;
    facesBox.addEventListener('change', () => { this.viewport.placeOnFaces = facesBox.checked; safeSet(FACES_KEY, facesBox.checked ? '1' : '0'); });
    const facesLabel = h('label', { class: 'check', title: t19('onFacesTip') }, facesBox, t19('onFaces'));
    const voxelChip = h('span', { class: 'v2-chip mono', 'data-testid': 'voxel-chip', hidden: true });
    const status = h('footer', { class: 'statusbar' },
      h('label', {}, `${t('units')}: `, unitSel), h('label', {}, `${t('grid')}: `, snapSel), h('label', {}, `${t('plane')}: `, planeInput, ' mm'),
      orthoBtn, facesLabel, voxelChip, h('div', { class: 'grow' }), this.els.selChip, this.els.counts, this.els.shadowChip, themeLabel, schemeSeg);
    this.els.snapSel = snapSel; this.els.unitSel = unitSel; this.els.planeInput = planeInput;

    // hidden inputs, toast, help
    const openInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-testid': 'open-input' });
    openInput.addEventListener('change', () => { const f = openInput.files?.[0]; if (f) void this.openFile(f); openInput.value = ''; });
    const importInput = h('input', { type: 'file', accept: '.stl,.STL,.obj,.OBJ,.svg,.SVG', hidden: true, 'data-testid': 'import-input' });
    importInput.addEventListener('change', () => { const f = importInput.files?.[0]; if (f) void this.importFile(f); importInput.value = ''; });
    this.els.openInput = openInput; this.els.importInput = importInput;
    this.els.toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite', 'data-testid': 'toast' });
    this.els.help = helpDialog();

    const layout = h('div', { class: 'layout' }, header, left, vp, this.els.inspectorPanel, status);
    this.els.layout = layout;
    applyPanelLayout(layout, this.panels);
    this.root.append(layout, openInput, importInput, this.els.toast, this.els.help);
    this.unsubTheme?.();
    this.unsubTheme = onThemeChange(() => {
      this.syncBrandLogo();
      thumbs.clear();
      this.catalog.fill();
      this.renderInspector();
    });
    upgradeTitles(this.root);

    const prev = this.viewport;
    this.viewport = new Viewport(vp, this.store, {
      onPlace: (type, pos, rot) => {
        const p = this.pending && this.pending.item.type === type ? this.pending : null;
        this.pending = null;
        this.addShape(type as PrimitiveType, pos, rot, p ? { params: p.item.params, hole: p.hole, usageId: p.item.id } : {});
      },
      onWorkplaneChange: (custom) => { this.els.basePlane.hidden = !custom; },
      onRulerPlaced: (origin) => { this.ruler = origin; this.viewport.showRuler(origin); this.refresh(); },
      onTransformCommit: (u, mode, copy) => this.commitTransform(u, mode, copy),
      onPlacingChange: (type) => { this.els.placingHint.hidden = !type; if (!type) this.root.querySelectorAll('.shape.placing').forEach((x) => x.classList.remove('placing')); },
      onNotePlaced: (p) => {
        let id = '';
        this.store.run(t('note'), (d) => { const r = ops.addNote(d, p); id = r.id; return r.doc; }, this.store.selection);
        this.openNoteId = id;
        this.notesVisible = true;
        this.renderNotes();
        (this.noteEls.get(id)?.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
      },
      onRender: () => { this.positionNotes(); this.x19.positionMeasure(); if (this.viewport) this.viewCube.update(this.viewport.getViewDirection()); },
      onDoubleClick: (id) => { const o = ops.findObject(this.store.doc.objects, id); if (o?.kind === 'group' && !this.x19.groupEdit) this.x19.editGroup(id); },
    });
    this.viewport.placeOnFaces = safeGet(FACES_KEY) === '1';
    if (prev) {
      // Keep the 1.9.0 view style when the UI is rebuilt (language change).
      if (prev.viewStyle !== 'normal') this.x19.setViewStyle(prev.viewStyle);
      prev.renderer.dispose();
    }
    this.x19.renderGroupBar();
    this.x19.renderMeasure();
    this.setMode('translate');
    this.refresh();
  }

  private rerender() {
    hideTooltip();
    // The physics panel lives in the root and draws in the viewport, both rebuilt by render().
    const physOpen = this.phys?.isOpen;
    if (physOpen) this.phys.close();
    this.render();
    if (physOpen) this.phys.open();
    if (TEST_HOOKS) (window as unknown as { __elecvocad: { viewport: Viewport } }).__elecvocad.viewport = this.viewport;
  }

  // ---------------- refresh ----------------
  // ---------------- notes ----------------
  startNote() {
    this.viewport.setPickingNote(true);
    this.toast(t('notePlace'));
  }

  /** Rebuild the note pins; only one note is open at a time. */
  private renderNotes() {
    const layer = this.els.notes;
    if (!layer) return;
    const notes = this.store.doc.notes ?? [];
    layer.hidden = !this.notesVisible;
    layer.replaceChildren();
    this.noteEls.clear();
    if (this.openNoteId && !notes.some((n) => n.id === this.openNoteId)) this.openNoteId = null;
    notes.forEach((n, i) => {
      const open = n.id === this.openNoteId;
      const pin = h('button', { class: 'note-pin', 'data-testid': 'note-pin', 'aria-label': `${t('note')} ${i + 1}`, 'aria-expanded': String(open),
        onclick: () => { this.openNoteId = open ? null : n.id; this.renderNotes(); } }, String(i + 1));
      const el = h('div', { class: 'note', 'data-testid': 'note', 'data-id': n.id, 'data-open': String(open) }, pin);
      if (open) {
        const ta = h('textarea', { 'data-testid': 'note-text', rows: 5, maxlength: 140, 'aria-label': t('note'), placeholder: t('notePlaceholder') }) as HTMLTextAreaElement;
        ta.value = n.text;
        let last = n.text;
        ta.addEventListener('input', () => {
          if (!ops.isValidNoteText(ta.value)) { ta.value = last; this.toast(t('noteLimit')); return; }
          last = ta.value;
        });
        ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') ta.blur(); });
        ta.addEventListener('change', () => this.store.run(t('note'), (d) => ops.setNoteText(d, n.id, ta.value), this.store.selection));
        el.append(h('div', { class: 'note-body' }, ta, h('div', { class: 'note-foot' },
          h('span', { 'data-testid': 'note-count' }, `${n.text.length}/140`),
          h('button', { class: 'tb', 'data-testid': 'note-delete', title: t('delete'), 'aria-label': t('delete'),
            onclick: () => this.store.run(t('delete'), (d) => ops.removeNote(d, n.id), this.store.selection) }, icon('trash', 14)))));
        ta.addEventListener('input', () => { (el.querySelector('[data-testid=note-count]') as HTMLElement).textContent = `${ta.value.length}/140`; });
      }
      layer.append(el);
      this.noteEls.set(n.id, el);
    });
    this.positionNotes();
  }

  private positionNotes() {
    if (!this.notesVisible || this.noteEls.size === 0) return;
    const r = this.els.notes.getBoundingClientRect();
    for (const n of this.store.doc.notes ?? []) {
      const el = this.noteEls.get(n.id);
      if (!el) continue;
      const p = this.viewport.worldToScreen(n.position);
      el.style.transform = `translate(${Math.round(p.x - r.left)}px, ${Math.round(p.y - r.top)}px)`;
    }
  }

  private refresh() {
    const { doc, selection, history } = this.store;
    if (this.els.notes) {
      const sig = JSON.stringify(doc.notes ?? []);
      if (sig !== this.els.notes.dataset.sig) { this.els.notes.dataset.sig = sig; this.renderNotes(); }
    }
    (this.els.undo as HTMLButtonElement).disabled = !history.canUndo;
    (this.els.redo as HTMLButtonElement).disabled = !history.canRedo;
    const editable = ops.editableIds(doc, selection);
    (this.els.dup as HTMLButtonElement).disabled = selection.length === 0;
    (this.els.del as HTMLButtonElement).disabled = editable.length === 0;
    (this.els.group as HTMLButtonElement).disabled = selection.length < 2;
    (this.els.bundle as HTMLButtonElement).disabled = selection.length < 2;
    tip(this.els.group, selection.length < 2 ? t('groupNeedsTwo') : `${t('group')} (Ctrl+G)`);
    const one = selection.length === 1 ? ops.findObject(doc.objects, selection[0]) : undefined;
    (this.els.ungroup as HTMLButtonElement).disabled = !(one && one.kind === 'group');
    (this.els.editGroup as HTMLButtonElement).disabled = !this.x19.groupEdit && !(one && one.kind === 'group' && !one.locked);
    this.els.editGroup.setAttribute('aria-pressed', String(!!this.x19.groupEdit));
    (this.els.drop as HTMLButtonElement).disabled = editable.length === 0;
    const alignSummary = this.els.alignMenu.querySelector('summary')!;
    this.els.alignMenu.classList.toggle('disabled', selection.length < 2);
    tip(alignSummary, selection.length < 2 ? t('alignNeedsTwo') : `${t('align')} (L)`);
    this.els.emptyHint.hidden = doc.objects.length > 0;
    (this.els.snapSel as HTMLSelectElement).value = String(doc.settings.snap);
    (this.els.unitSel as HTMLSelectElement).value = doc.settings.units;
    if (document.activeElement !== this.els.planeInput) (this.els.planeInput as HTMLInputElement).value = String(doc.settings.planeSize);
    let tris = 0;
    for (const o of doc.objects) {
      if (o.hidden) continue;
      let n = this.triCache.get(o);
      if (n === undefined) {
        try { n = triangleCount(exportGeometry([{ ...o, hole: false }])); } catch { n = 0; }
        this.triCache.set(o, n);
      }
      tris += n;
    }
    this.els.counts.textContent = `${doc.objects.length} ${t('shapesCount')} · ${tris.toLocaleString()} ${t('triangles')}`;
    this.renderSelectionChip();
    const shadowsOff = this.viewport ? !this.viewport.shadowsActive : false;
    this.els.shadowChip.hidden = !shadowsOff;
    this.renderInspector();
  }

  private unitFactor() { return this.store.doc.settings.units === 'in' ? 25.4 : 1; }
  private fmt(mm: number) { return String(Math.round((mm / this.unitFactor()) * 1000) / 1000); }

  private renderInspector() {
    const insp = this.els.inspector;
    const active = document.activeElement;
    if (active && insp.contains(active) && (active as HTMLElement).dataset.keep === '1') return;
    const { doc, selection } = this.store;
    insp.replaceChildren();
    const objs = selection.map((id) => ops.findObject(doc.objects, id)).filter((o): o is SceneObject => !!o);
    if (objs.length === 0) { insp.append(h('p', { class: 'muted' }, t('emptySelection'))); return; }
    const ids = objs.map((o) => o.id);
    const sec: SecFn = (id, title, count) => {
      const b = h('div', { class: 'v2-body' });
      const d = h('details', { class: 'v2-sec', 'data-testid': `insp-sec-${id}`, open: this.sectionsOpen[id] !== false },
        h('summary', {}, title, count ? h('span', { class: 'v2-count' }, count) : null), b);
      // Persist synchronously on the summary click (the `toggle` event is async and would race with a quick reload).
      d.querySelector('summary')!.addEventListener('click', () => { this.sectionsOpen[id] = !d.open; safeSet(SECTIONS_KEY, JSON.stringify(this.sectionsOpen)); });
      insp.append(d);
      return b;
    };
    insp.append(this.inspectorHeader(objs));
    const objBody = sec('object', t('secObject'));

    // Solid / hole + color + flags (single or multi)
    const allHole = objs.every((o) => o.hole);
    const anyHole = objs.some((o) => o.hole);
    const seg = h('div', { class: 'segmented', role: 'group', 'aria-label': `${t('solid')} / ${t('hole')}` },
      h('button', { 'data-testid': 'insp-solid', 'aria-pressed': String(!anyHole), class: !anyHole ? 'on' : '', onclick: () => this.setHole(false) }, icon('solid', 16), t('solid')),
      h('button', { 'data-testid': 'insp-hole', 'aria-pressed': String(allHole), class: allHole ? 'on' : '', onclick: () => this.setHole(true) }, icon('hole', 16), t('hole')));
    if (objs.length > 1) objBody.append(h('p', { class: 'muted', 'data-testid': 'multi-count' }, `${objs.length} ${t('multiSelection')}`));
    else {
      const o = objs[0];
      const nameIn = h('input', { 'data-testid': 'insp-name', value: o.name, 'aria-label': t('name'), maxlength: 80 });
      nameIn.addEventListener('change', () => this.store.run('Renombrar', (d) => ops.rename(d, o.id, nameIn.value)));
      objBody.append(field(t('name'), nameIn));
    }
    objBody.append(seg);
    const colors = new Set(objs.map((o) => o.color));
    const mixed = colors.size > 1;
    const colorIn = h('input', { type: 'color', 'data-testid': 'insp-color', value: objs[0].color, 'aria-label': t('color') });
    const hexIn = h('input', { class: 'hex', 'data-testid': 'insp-color-hex', value: mixed ? '' : objs[0].color.toUpperCase(), placeholder: mixed ? t('mixed') : '', 'aria-label': `${t('color')} hex` });
    colorIn.addEventListener('change', () => this.store.run('Color', (d) => ops.setColor(d, ids, colorIn.value)));
    hexIn.addEventListener('change', () => {
      const v = hexIn.value.trim();
      if (!/^#[0-9a-fA-F]{6}$/.test(v)) { this.toast(t('invalidHex')); hexIn.value = mixed ? '' : objs[0].color.toUpperCase(); return; }
      this.store.run('Color', (d) => ops.setColor(d, ids, v.toLowerCase()));
    });
    objBody.append(field(t('color'), h('div', { class: 'row' }, colorIn, hexIn)));
    const flag = (f: 'transparent' | 'locked' | 'hidden', label: string, tid: string) => {
      const cb = h('input', { type: 'checkbox', 'data-testid': tid, checked: objs.every((o) => !!o[f]) });
      cb.addEventListener('change', () => this.store.run(label, (d) => ops.setFlag(d, ids, f, cb.checked)));
      return h('label', { class: 'check' }, cb, label);
    };
    objBody.append(h('div', { class: 'flags' }, flag('transparent', t('transparent'), 'insp-transparent'), flag('locked', t('lock'), 'insp-lock'), flag('hidden', t('hide'), 'insp-hide')));
    if (objs.length === 1) this.renderSingleSections(objs[0], sec);
    this.renderAlignSection(objs, sec);
    this.renderNotesSection(sec);
  }

  private renderSingleSections(o: SceneObject, sec: SecFn) {
    const trBody = sec('transform', t('secTransform'));
    const dims = objectDimensions(o);
    const u = this.store.doc.settings.units;
    const numIn = (tid: string, value: number, label: string, commit: (v: number, input: HTMLInputElement) => void, step = 1) => {
      const input = h('input', { type: 'text', inputmode: 'decimal', class: 'num', 'data-testid': tid, value: this.fmt(value), 'aria-label': label, 'data-step': step });
      const orig = input.value;
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { input.blur(); }
        if (e.key === 'Escape') { input.value = orig; input.blur(); }
      });
      input.addEventListener('change', () => {
        const v = Number(input.value.replace(',', '.'));
        if (input.value.trim() === '' || !Number.isFinite(v)) { this.toast(t('invalidNumber')); input.value = orig; return; }
        commit(v, input);
      });
      return input;
    };
    const axisLabel = ['X', 'Y', 'Z'];
    const dimLabels = [t('width'), t('depth'), t('height')];
    trBody.append(h('h3', {}, `${t('dimensions')} (${u})`), h('div', { class: 'grid3' }, ...[0, 1, 2].map((i) =>
      axisField(i, dimLabels[i], numIn(`insp-dim-${'xyz'[i]}`, dims[i], dimLabels[i], (v, input) => {
        const mm = v * this.unitFactor();
        if (mm < 0.01 || mm > 1000) { this.toast(t('dimRange')); input.value = this.fmt(dims[i]); return; }
        if (!this.guardLocked([o.id])) return;
        this.store.run('Dimensiones', (d) => {
          let next = ops.setDimensions(d, o.id, { [i]: mm } as Record<0 | 1 | 2, number>);
          if (this.symmetric && i === 2) {
            // Symmetric mode: keep the vertical centre fixed as well.
            const before = exactWorldBounds(o).getCenter(new Vector3()).z;
            const after = exactWorldBounds(ops.findObject(next.objects, o.id)!).getCenter(new Vector3()).z;
            next = ops.translate(next, [o.id], [0, 0, before - after]);
          }
          return next;
        });
      })))));
    trBody.append(h('h3', {}, `${t('position')} (${u})`), h('div', { class: 'grid3' }, ...[0, 1, 2].map((i) =>
      axisField(i, '', numIn(`insp-pos-${'xyz'[i]}`, o.transform.position[i], `${t('position')} ${axisLabel[i]}`, (v) => {
        if (!this.guardLocked([o.id])) return;
        const p = [...o.transform.position] as Vec3; p[i] = v * this.unitFactor();
        this.store.run('Mover', (d) => ops.setTransform(d, o.id, { position: p }));
      })))));
    if (this.ruler) {
      const r = this.ruler;
      const b = exactWorldBounds(o);
      const mins = [b.min.x, b.min.y, b.min.z];
      const sym = h('input', { type: 'checkbox', 'data-testid': 'ruler-symmetric', checked: this.symmetric });
      sym.addEventListener('change', () => { this.symmetric = sym.checked; });
      trBody.append(h('h3', { 'data-testid': 'ruler-section' }, `${t('ruler')}: ${t('offset')} (${u})`), h('div', { class: 'grid3' }, ...[0, 1, 2].map((i) =>
        field(axisLabel[i], numIn(`ruler-off-${'xyz'[i]}`, mins[i] - r[i], `${t('offset')} ${axisLabel[i]}`, (v) => {
          if (!this.guardLocked([o.id])) return;
          const delta: Vec3 = [0, 0, 0];
          delta[i] = v * this.unitFactor() + r[i] - mins[i];
          this.store.run('Mover', (d) => ops.translate(d, [o.id], delta));
        })))), h('label', { class: 'check' }, sym, t('symmetric')));
    }
    trBody.append(h('h3', {}, t('rotation')), h('div', { class: 'grid3' }, ...[0, 1, 2].map((i) => {
      const input = numIn(`insp-rot-${'xyz'[i]}`, o.transform.rotation[i], `${t('rotation')} ${axisLabel[i]}`, (v) => {
        if (!this.guardLocked([o.id])) return;
        const r = [...o.transform.rotation] as Vec3; r[i] = ((v % 360) + 540) % 360 - 180;
        if (Math.abs(r[i] + 180) < 1e-9 && v % 360 !== 180 && v % 360 !== -180) r[i] = 180;
        this.store.run('Rotar', (d) => ops.setTransform(d, o.id, { rotation: r }));
      });
      input.value = String(Math.round(o.transform.rotation[i] * 100) / 100);
      return axisField(i, '', input);
    })));

    if (o.kind === 'primitive') {
      const p = o.params;
      const rows: HTMLElement[] = [];
      if (['cylinder', 'cone', 'sphere', 'polygon', 'torus', 'tube', 'halfsphere', 'paraboloid', 'capsule', 'nut'].includes(o.primitive)) {
        const sIn = h('input', { type: 'number', min: 3, max: 64, step: 1, class: 'num', 'data-testid': 'insp-sides', value: String(p.segments ?? 32), 'aria-label': t('sides') });
        sIn.addEventListener('change', () => {
          const v = Number(sIn.value);
          if (!Number.isInteger(v) || v < 3 || v > 64) { this.toast(t('sidesRange')); sIn.value = String(p.segments ?? 32); return; }
          this.store.run('Parámetros', (d) => ops.setParams(d, o.id, { segments: v }));
        });
        rows.push(field(t('sides'), sIn));
      }
      if (o.primitive === 'box') {
        const rIn = h('input', { type: 'number', min: 0, step: 0.5, class: 'num', 'data-testid': 'insp-radius', value: String(p.radius ?? 0), 'aria-label': t('bevel') });
        rIn.addEventListener('change', () => {
          const v = Number(rIn.value);
          if (!Number.isFinite(v) || v < 0) { this.toast(t('invalidNumber')); rIn.value = String(p.radius ?? 0); return; }
          const max = Math.floor((Math.min(...dims) / 2) * 1000) / 1000;
          const val = Math.min(v, max);
          if (val < v) this.toast(`${t('bevelClamped')} ${val} mm`);
          this.store.run('Parámetros', (d) => ops.setParams(d, o.id, { radius: val }));
        });
        rows.push(field(t('bevel'), rIn));
      }
      if (o.primitive === 'star') {
        const sIn = h('input', { type: 'number', min: 3, max: 32, step: 1, class: 'num', 'data-testid': 'insp-points', value: String(p.sides ?? 5), 'aria-label': t('points') });
        sIn.addEventListener('change', () => {
          const v = Number(sIn.value);
          if (!Number.isInteger(v) || v < 3 || v > 32) { this.toast('3–32'); sIn.value = String(p.sides ?? 5); return; }
          this.store.run('Parámetros', (d) => ops.setParams(d, o.id, { sides: v }));
        });
        rows.push(field(t('points'), sIn));
      }
      if (o.primitive === 'gear') {
        const z = gearTeeth(p.sides);
        const tIn = h('input', { type: 'number', min: 6, max: 60, step: 1, class: 'num', 'data-testid': 'insp-teeth', value: String(z), 'aria-label': t('teeth') });
        const mod = Math.round((dims[0] / (z + 2)) * 1000) / 1000;
        const mIn = h('input', { type: 'number', min: 0.2, max: 20, step: 0.1, class: 'num', 'data-testid': 'insp-module', value: String(mod), 'aria-label': t('module') });
        const apply = (teeth: number, m: number) => this.store.run('Parámetros', (d) => {
          const d2 = ops.setParams(d, o.id, { sides: teeth });
          return ops.setDimensions(d2, o.id, { 0: m * (teeth + 2), 1: m * (teeth + 2) });
        });
        tIn.addEventListener('change', () => {
          const v = Math.round(Number(tIn.value));
          const c = gearTeeth(Number.isFinite(v) ? v : z);
          if (c !== v) { this.toast(`${t('teethRange')} → ${c}`); tIn.value = String(c); }
          apply(c, mod);
        });
        mIn.addEventListener('change', () => {
          const v = Number(mIn.value);
          const c = Math.max(0.2, Math.min(20, Number.isFinite(v) ? v : mod));
          if (c !== v) { this.toast(`${t('moduleRange')} → ${c}`); mIn.value = String(c); }
          apply(z, c);
        });
        rows.push(field(t('teeth'), tIn), field(t('module'), mIn));
      }
      if (o.primitive === 'sketch') rows.push(...this.x19.sketchSection(o, field));
      if (['nut', 'arrow', 'cross'].includes(o.primitive)) {
        const label = o.primitive === 'nut' ? t19('hollowRatio') : o.primitive === 'arrow' ? t19('shaftWidth') : t19('armWidth');
        const rIn = h('input', { type: 'number', min: 0.05, max: 0.95, step: 0.05, class: 'num', 'data-testid': 'insp-ratio', value: String(p.ratio ?? 0.4), 'aria-label': label });
        rIn.addEventListener('change', () => {
          const v = Number(rIn.value);
          if (!Number.isFinite(v) || v < 0.05 || v > 0.95) { this.toast('0,05–0,95'); rIn.value = String(p.ratio ?? 0.4); return; }
          this.store.run('Parámetros', (d) => ops.setParams(d, o.id, { ratio: v }));
        });
        rows.push(field(label, rIn));
      }
      if (['torus', 'tube', 'star'].includes(o.primitive)) {
        const rIn = h('input', { type: 'number', min: 0.05, max: 0.95, step: 0.05, class: 'num', 'data-testid': 'insp-ratio', value: String(p.ratio ?? 0.5), 'aria-label': t('ratio') });
        rIn.addEventListener('change', () => {
          const v = Number(rIn.value);
          if (!Number.isFinite(v) || v < 0.05 || v > 0.95) { this.toast('0,05–0,95'); rIn.value = String(p.ratio ?? 0.5); return; }
          this.store.run('Parámetros', (d) => ops.setParams(d, o.id, { ratio: v }));
        });
        rows.push(field(t('ratio'), rIn));
      }
      if (o.primitive === 'text') {
        const tIn = h('input', { 'data-testid': 'insp-text', value: p.text ?? '', maxlength: 60, 'aria-label': t('text') });
        tIn.addEventListener('change', () => this.store.run('Texto', (d) => ops.setParams(d, o.id, { text: tIn.value || '?' })));
        rows.push(field(t('text'), tIn));
      }
      if (rows.length) sec('params', t('secParams')).append(...rows);
    }
    if (o.kind === 'group') {
      const sel = h('select', { 'data-testid': 'insp-group-mode', 'aria-label': t('groupType') },
        h('option', { value: 'union' }, t('union')), h('option', { value: 'bundle' }, t('bundle')), h('option', { value: 'intersect' }, t('intersect')));
      sel.value = o.mode ?? 'union';
      sel.addEventListener('change', () => this.safeCsg(() => {
        const mode = sel.value as 'union' | 'bundle' | 'intersect';
        this.store.run('Tipo de grupo', (d) => ops.setGroupMode(d, o.id, mode));
        this.warnIfEmptyGroup(o.id, mode);
      }));
      sec('params', t('secParams')).append(field(t('groupType'), sel));
    }
  }

  private inspectorHeader(objs: SceneObject[]): HTMLElement {
    const ids = objs.map((o) => o.id);
    const one = objs.length === 1 ? objs[0] : null;
    const img = h('span', { class: 'hdr-thumb', 'aria-hidden': 'true' });
    if (one && one.kind === 'primitive') img.append(shapeIcon(one.primitive, SHAPE_ICON[one.primitive]));
    else img.append(icon('layers', 20));
    if (one && one.kind !== 'mesh' && !thumbs.failed) {
      const key = `obj:${one.id}:${hashString(JSON.stringify(one))}`;
      thumbs.request(key, () => [{ ...one, hole: false, transform: { ...one.transform, position: [0, 0, 0] } }], (url) => {
        if (url && img.isConnected) img.replaceChildren(h('img', { src: url, alt: '', width: 40, height: 40 }));
      });
    }
    const kind = !one ? `${objs.length} ${t('multiSelection')}`
      : one.kind === 'primitive' ? `${shapeName(one.primitive)} · ${one.hole ? t('hole') : t('solid')}`
      : one.kind === 'group' ? `${t('kindGroup')} · ${t(one.mode === 'bundle' ? 'bundle' : one.mode === 'intersect' ? 'intersect' : 'union')}`
      : t('kindMesh');
    const locked = objs.every((o) => o.locked);
    const hidden = objs.every((o) => o.hidden);
    const act = (tid: string, ic: string, label: string, pressed: boolean | null, fn: () => void) => {
      const b = h('button', { class: `v2-iconbtn${pressed ? ' on' : ''}`, 'data-testid': tid, 'aria-label': label, ...(pressed === null ? {} : { 'aria-pressed': String(pressed) }), onclick: fn }, icon(ic, 16));
      tooltip(b, label);
      return b;
    };
    return h('div', { class: 'insp-hdr', 'data-testid': 'insp-header' }, img,
      h('div', { class: 'hdr-text' }, h('div', { class: 't' }, one ? one.name : t('secObject')), h('div', { class: 's' }, kind)),
      h('div', { class: 'act' },
        act('insp-hdr-lock', locked ? 'lock' : 'unlock', t('lock'), locked, () => this.store.run(t('lock'), (d) => ops.setFlag(d, ids, 'locked', !locked))),
        act('insp-hdr-hide', hidden ? 'eyeOff' : 'eye', t('hide'), hidden, () => this.store.run(t('hide'), (d) => ops.setFlag(d, ids, 'hidden', !hidden))),
        act('insp-save-piece', 'piece', t('saveAsPiece'), null, () => void this.saveSelectionAsPiece(this.selectionName() ?? t('piece')).then((ok) => { if (ok) this.toast(t('pieceSaved')); })),
      ));
  }

  private renderAlignSection(objs: SceneObject[], sec: SecFn) {
    const body = sec('align', t('secAlign'));
    if (objs.length >= 2) {
      body.append(h('div', { class: 'insp-align' }, ...(['X', 'Y', 'Z'] as const).flatMap((ax, i) =>
        (['min', 'center', 'max'] as const).map((m) => {
          const b = h('button', { class: 'tb small', 'data-testid': `insp-align-${ax.toLowerCase()}-${m}`, onclick: () => this.align(i as 0 | 1 | 2, m) },
            h('b', { class: `axis ${ax.toLowerCase()}` }, ax), ` ${t(m)}`);
          return b;
        }))));
    } else {
      body.append(h('p', { class: 'muted' }, t('alignNeedsTwo')));
    }
    const drop = h('button', { class: 'tb small', 'data-testid': 'insp-drop', onclick: () => this.dropToPlane() }, icon('drop', 16), ` ${t('drop')}`);
    tip(drop, `${t('drop')} (D)`);
    body.append(h('div', { class: 'row' }, drop));
  }

  private renderNotesSection(sec: SecFn) {
    const notes = this.store.doc.notes ?? [];
    const body = sec('notes', t('secNotes'), notes.length ? String(notes.length) : undefined);
    if (!notes.length) body.append(h('p', { class: 'muted' }, t('notesNone')));
    for (const n of notes) {
      const txt = n.text.trim() || '…';
      body.append(h('button', { class: 'insp-note', 'data-testid': 'insp-note', onclick: () => { this.notesVisible = true; this.openNoteId = n.id; this.renderNotes(); } },
        icon('notes', 14), h('span', {}, txt.length > 42 ? `${txt.slice(0, 42)}…` : txt)));
    }
    const add = h('button', { class: 'tb small', 'data-testid': 'insp-add-note', onclick: () => this.startNote() }, icon('plus', 16), ` ${t('addNote')}`);
    tip(add, `${t('addNote')} (N)`);
    body.append(h('div', { class: 'row' }, add));
  }

  // ---------------- actions ----------------
  toast(msg: string, holdMs = 3200) {
    const el = this.els.toast;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout((el as unknown as { _t: number })._t);
    if (holdMs > 0) (el as unknown as { _t: number })._t = window.setTimeout(() => el.classList.remove('show'), holdMs);
  }

  /** Warn when a CSG group has no solid volume left (union or intersection). */
  private warnIfEmptyGroup(id: string, mode: string) {
    if (mode === 'bundle') return;
    const g = ops.findObject(this.store.doc.objects, id);
    if (g && triangleCount(exportGeometry([{ ...g, hole: false }])) === 0) this.toast(t('emptyGroup'));
  }

  private guardLocked(ids: string[]): boolean {
    const editable = ops.editableIds(this.store.doc, ids);
    if (editable.length < ids.length) { this.toast(t('locked')); }
    return editable.length > 0;
  }

  private safeCsg(fn: () => void) {
    try { fn(); } catch (e) { console.error(e); this.toast(t('csgFailed')); }
  }

  addShape(type: PrimitiveType, pos: Vec3, rotation: Vec3 = [0, 0, 0], opts: { params?: PrimitiveParams; hole?: boolean; usageId?: string } = {}) {
    if (!ops.SHAPE_DEFAULTS[type]) return;
    let id = '';
    this.catalog?.noteUse(opts.usageId ?? type);
    this.store.run(`Añadir ${shapeName(type)}`, (d) => {
      const params = type === 'text' && !opts.params?.text ? { ...opts.params, text: t('helloText') } : opts.params;
      const r = ops.addPrimitive(d, type, { position: pos, params, hole: opts.hole, name: shapeName(type) });
      id = r.id;
      return rotation.some((v) => v !== 0) ? ops.setTransform(r.doc, id, { rotation }) : r.doc;
    });
    this.store.select([id]);
    this.lastDup = null;
  }

  /** Catalogue card activated: keyboard adds at the centre, mouse enters placement mode (⇧ = hole). */
  private useCatalogItem(item: CatalogItem, hole: boolean, keyboard: boolean) {
    if (keyboard) { this.pending = null; this.addShape(item.type, [0, 0, 0], [0, 0, 0], { params: item.params, hole, usageId: item.id }); return; }
    const same = this.viewport.placing === item.type && this.pending?.item.id === item.id && this.pending.hole === hole;
    this.pending = same ? null : { item, hole };
    this.viewport.setPlacing(same ? null : item.type);
    if (!same) this.toast(hole ? `${itemLabel(item)}: ${t('hole')}` : itemLabel(item));
  }

  // ---------------- Mis piezas ----------------
  private async reloadPieces() {
    try { this.piecesCache = await this.pieceLib.list(); } catch { this.piecesCache = []; }
    this.catalog?.fill();
  }

  private selectedTopObjects(): SceneObject[] {
    return this.store.selection.map((id) => this.store.doc.objects.find((o) => o.id === id)).filter((o): o is SceneObject => !!o);
  }

  private selectionName(): string | null {
    const objs = this.selectedTopObjects();
    if (!objs.length) return null;
    return objs.length === 1 ? objs[0].name : t('piece');
  }

  private async saveSelectionAsPiece(name: string): Promise<boolean> {
    const objs = this.selectedTopObjects();
    if (!objs.length) { this.toast(t('selectToSave')); return false; }
    let thumb: string | undefined;
    try { thumb = thumbs.renderNow(objs) ?? undefined; } catch { thumb = undefined; }
    try {
      await this.pieceLib.save(objs, name, thumb);
    } catch (e) { console.error(e); this.toast(t('saveFailed')); return false; }
    await this.reloadPieces();
    this.catalog.setTab('piezas');
    return true;
  }

  private async insertPiece(id: string) {
    const piece = await this.pieceLib.get(id);
    if (!piece) return;
    let ids: string[] = [];
    this.safeCsg(() => this.store.run(`${t('add')} ${piece.name}`, (d) => { const r = instantiatePiece(d, piece, [0, 0, 0]); ids = r.ids; return r.doc; }));
    this.store.select(ids);
    this.catalog.noteUse(`piece:${id}`);
    this.toast(`${t('pieceInserted')}: ${piece.name}`);
  }

  /** Insert a built-in 3D example as one undo step, beside what is already on the plane, and frame it. */
  insertExample(id: string) {
    const ex = EXAMPLES_3D.find((e) => e.id === id);
    if (!ex) return;
    const name = ex.name[getLang() === 'en' ? 'en' : 'es'];
    let ids: string[] = [];
    this.safeCsg(() => this.store.run(`${t('add')} ${name}`, (d) => {
      let r = ex.build({ ...d, objects: [] }, (ty) => shapeName(ty));
      ids = r.ids;
      // Beside what is already on the plane, never inside it.
      if (d.objects.length) {
        const old = ops.selectionBounds(d.objects, d.objects.map((o) => o.id));
        const box = ops.selectionBounds(r.doc.objects, ids);
        const dx = old.max.x - box.min.x + 15;
        let nd = r.doc;
        for (const o of r.doc.objects) nd = ops.setTransform(nd, o.id, { position: [o.transform.position[0] + dx, o.transform.position[1], o.transform.position[2]] });
        r = { doc: nd, ids };
      }
      return { ...d, objects: [...d.objects, ...r.doc.objects] };
    }));
    this.store.select(ids);
    this.viewport.fit();
    this.catalog?.noteUse(`example:${id}`);
    this.toast(`${t('exampleInserted')}: ${name}`);
  }

  private async deletePiece(id: string) {
    await this.pieceLib.remove(id);
    await this.reloadPieces();
    this.toast(t('pieceDeleted'));
  }

  private renderSelectionChip() {
    const chip = this.els.selChip;
    if (!chip) return;
    const objs = this.selectedTopObjects();
    const u = this.store.doc.settings.units;
    chip.replaceChildren();
    chip.classList.toggle('idle', objs.length === 0);
    if (!objs.length) { chip.append(t('noSelection')); return; }
    let dims: Vec3;
    if (objs.length === 1) dims = objectDimensions(objs[0]);
    else { const b = ops.selectionBounds(this.store.doc.objects, objs.map((o) => o.id)); const sz = b.getSize(new Vector3()); dims = [sz.x, sz.y, sz.z]; }
    const label = objs.length === 1 ? objs[0].name : `${objs.length} ${t('multiSelection')}`;
    chip.append(h('span', { class: 'dot', 'aria-hidden': 'true' }), h('span', {}, label), h('span', { class: 'mono' }, `${dims.map((v) => this.fmt(v)).join(' × ')} ${u}`));
  }

  setMode(m: GizmoMode) {
    this.viewport.setMode(m);
    this.els.modes.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.testid === `mode-${m}`)));
  }

  undo() { if (this.store.undo()) this.toast(t('undone')); }
  redo() { if (this.store.redo()) this.toast(t('redone')); }

  remove() {
    const ids = this.store.selection;
    if (!ids.length) return;
    if (!this.guardLocked(ids)) return;
    const editable = ops.editableIds(this.store.doc, ids);
    this.store.run(t('delete'), (d) => ops.remove(d, editable), []);
  }

  duplicate() {
    const sel = this.store.selection;
    if (!sel.length) return;
    let newIds: string[] = [];
    const sameAsLast = this.lastDup && this.lastDup.pairs.length === sel.length && this.lastDup.pairs.every((p) => sel.includes(p.id));
    if (sameAsLast) {
      const pairs = this.lastDup!.pairs;
      const before = Object.fromEntries(sel.map((id) => [id, ops.findObject(this.store.doc.objects, id)!.transform]));
      this.store.run(t('duplicate'), (d) => { const r = ops.repeatTransform(d, pairs); newIds = r.ids; return r.doc; }, undefined);
      this.lastDup = { pairs: newIds.map((id, i) => ({ id, from: before[pairs[i].id] })) };
    } else {
      const origs = sel.map((id) => ops.findObject(this.store.doc.objects, id)!).filter(Boolean);
      this.store.run(t('duplicate'), (d) => { const r = ops.duplicate(d, sel); newIds = r.ids; return r.doc; });
      this.lastDup = { pairs: newIds.map((id, i) => ({ id, from: origs[i].transform })) };
    }
    this.store.select(newIds);
  }

  copy(cut = false) {
    const objs = this.store.selection.map((id) => ops.findObject(this.store.doc.objects, id)).filter((o): o is SceneObject => !!o);
    if (!objs.length) return;
    this.clipboard = objs;
    if (cut) this.remove(); else this.toast(t('copied'));
  }

  pasteClipboard() {
    if (!this.clipboard.length) return;
    let ids: string[] = [];
    this.store.run('Pegar', (d) => { const r = ops.paste(d, this.clipboard); ids = r.ids; return r.doc; });
    this.store.select(ids);
  }

  group(mode: 'union' | 'bundle') {
    const sel = this.store.selection;
    if (sel.length < 2) { this.toast(t('groupNeedsTwo')); return; }
    this.safeCsg(() => {
      let id: string | null = null;
      this.store.run(mode === 'bundle' ? t('bundle') : t('group'), (d) => { const r = ops.group(d, sel, mode); id = r.id; return r.doc; });
      if (id) {
        this.store.select([id]);
        this.warnIfEmptyGroup(id, mode);
      }
    });
    this.lastDup = null;
  }

  ungroup() {
    const sel = this.store.selection;
    const g = sel.length === 1 ? ops.findObject(this.store.doc.objects, sel[0]) : undefined;
    if (!g || g.kind !== 'group') return;
    let ids: string[] = [];
    this.store.run(t('ungroup'), (d) => { const r = ops.ungroup(d, g.id); ids = r.ids; return r.doc; });
    this.store.select(ids);
  }

  align(axis: 0 | 1 | 2, mode: ops.AlignMode) {
    (this.els.alignMenu as HTMLDetailsElement).open = false;
    const sel = this.store.selection;
    if (sel.length < 2) { this.toast(t('alignNeedsTwo')); return; }
    const pin = (this.els.alignPin as HTMLSelectElement | undefined)?.value || undefined;
    this.store.run(t('align'), (d) => ops.align(d, pin ? [...new Set([...ops.editableIds(d, sel), pin])] : ops.editableIds(d, sel), axis, mode, pin));
  }

  mirror(axis: 0 | 1 | 2) {
    this.root.querySelectorAll('details.menu').forEach((m) => ((m as HTMLDetailsElement).open = false));
    const sel = this.store.selection;
    if (!sel.length || !this.guardLocked(sel)) return;
    this.store.run(t('mirror'), (d) => ops.mirror(d, ops.editableIds(d, sel), axis));
  }

  dropToPlane() {
    const sel = this.store.selection;
    if (!sel.length || !this.guardLocked(sel)) return;
    // Drop onto the active workplane when it is horizontal; otherwise onto the base plane.
    const wp = this.viewport.workplane;
    let z = 0;
    if (wp) {
      const e = wp.elements;
      if (Math.abs(e[10] - 1) < 1e-6) z = e[14];
      else this.toast(t('dropBase'));
    }
    this.store.run(t('drop'), (d) => ops.dropToPlane(d, ops.editableIds(d, sel), z));
  }

  toggleRuler() {
    if (this.ruler || this.viewport.pickingRuler) {
      this.ruler = null;
      this.viewport.setPickingRuler(false);
      this.viewport.showRuler(null);
      this.refresh();
      return;
    }
    this.viewport.setPlacing(null);
    this.viewport.setPickingRuler(true);
    this.toast(t('rulerHint'));
  }

  startWorkplane() {
    this.viewport.setPlacing(null);
    this.viewport.setPickingWorkplane(true);
    this.toast(t('workplaneHint'));
  }

  /** Shift+W: put the workplane on top of the selected shape. */
  workplaneOnSelection() {
    const sel = this.store.selection;
    if (!sel.length) return;
    const b = ops.selectionBounds(this.store.doc.objects, sel);
    const c = b.getCenter(new Vector3());
    this.viewport.setWorkplane(new Matrix4().makeTranslation(c.x, c.y, b.max.z));
  }

  setHole(hole: boolean) {
    const sel = this.store.selection;
    if (!sel.length) return;
    this.safeCsg(() => this.store.run(hole ? t('hole') : t('solid'), (d) => {
      let next = ops.setHole(d, sel, hole);
      if (!hole) next = ops.setFlag(next, sel, 'transparent', false);
      return next;
    }));
  }

  nudge(delta: Vec3) {
    const sel = this.store.selection;
    if (!sel.length) return;
    const editable = ops.editableIds(this.store.doc, sel);
    if (editable.length < sel.length) this.toast(t('locked'));
    if (!editable.length) return;
    this.store.run('Mover', (d) => ops.translate(d, editable, delta));
  }

  private commitTransform(updates: Record<string, Transform>, mode: GizmoMode, copy: boolean) {
    const label = mode === 'translate' ? 'Mover' : mode === 'rotate' ? 'Rotar' : 'Escalar';
    if (copy && mode === 'translate') {
      let ids: string[] = [];
      this.store.run('Copiar al arrastrar', (d) => {
        const src = Object.keys(updates).map((id) => ({ ...ops.findObject(d.objects, id)!, transform: updates[id] }));
        const r = ops.paste(d, src); ids = r.ids; return r.doc;
      });
      this.store.select(ids);
      return;
    }
    this.store.run(label, (d) => ops.setTransforms(d, updates));
  }

  newProject() {
    this.flushSave();
    this.projectId = newProjectId();
    safeSet(CURRENT_KEY, this.projectId);
    resetProjectExtensions();
    this.store.run(t('newProject'), (d) => ({ ...d, objects: [], notes: [] }), []);
    this.setProjectName(t('untitled'));
    // Circuits focus (C3D-US-06.1/06.2): «Nuevo» goes back to Circuit mode with the ready-to-simulate example.
    window.dispatchEvent(new CustomEvent('elecvocad:new-project'));
  }

  private setProjectName(name: string) {
    this.projectName = name;
    const el = this.root.querySelector('[data-testid=project-name]') as HTMLInputElement | null;
    if (el) el.value = name;
  }

  /** Switch to a project stored in the local library. */
  async openFromLibrary(id: string) {
    try {
      this.flushSave();
      const rec = await this.library.get(id);
      if (!rec) throw new Error('?');
      const { doc } = parseProject(rec.data);
      this.projectId = id;
      safeSet(CURRENT_KEY, id);
      this.store.load(doc);
      this.setProjectName(rec.name);
      this.flushSave();
    } catch (e) {
      this.toast(`${t('openFailed')}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** Projects dialog: open, create, rename, duplicate and delete local projects. */
  async showProjects() {
    this.flushSave();
    await this.pendingLibrarySave;
    this.root.querySelector('[data-testid=projects-dialog]')?.remove();
    const list = h('ul', { class: 'projects', 'data-testid': 'projects-list' });
    const d = h('dialog', { class: 'help', 'data-testid': 'projects-dialog', 'aria-label': t('projects') },
      h('h2', {}, t('projects')), list,
      h('div', { class: 'row' },
        h('button', { class: 'primary', 'data-testid': 'projects-new', onclick: () => { d.close(); d.remove(); this.newProject(); } }, t('newProject')),
        h('button', { class: 'primary secondary', 'data-testid': 'projects-close', onclick: () => { d.close(); d.remove(); } }, t('close'))));
    d.addEventListener('close', () => d.remove());
    const fill = async () => {
      const items = await this.library.list();
      list.replaceChildren(...items.map((p) => {
        const name = h('input', { value: p.name, 'aria-label': t('rename'), 'data-testid': 'project-rename', maxlength: 80 });
        name.addEventListener('change', async () => {
          const final = await this.library.rename(p.id, name.value);
          name.value = final;
          if (p.id === this.projectId) { this.setProjectName(final); this.flushSave(); }
        });
        return h('li', { 'data-testid': 'project-item', 'data-current': String(p.id === this.projectId) },
          name,
          h('span', { class: 'when' }, new Date(p.updated).toLocaleString()),
          h('button', { class: 'tb', 'data-testid': 'project-open', title: t('open'), 'aria-label': t('open'), onclick: async () => { d.close(); await this.openFromLibrary(p.id); } }, icon('open', 16)),
          h('button', { class: 'tb', 'data-testid': 'project-duplicate', title: t('duplicate'), 'aria-label': t('duplicate'), onclick: async () => { await this.library.duplicate(p.id); await fill(); } }, icon('copy', 16)),
          h('button', { class: 'tb', 'data-testid': 'project-delete', title: t('delete'), 'aria-label': t('delete'), disabled: p.id === this.projectId ? '' : undefined,
            onclick: async () => { if (!window.confirm(`${t('confirmDelete')} "${p.name}"?`)) return; await this.library.remove(p.id); await fill(); } }, icon('trash', 16)));
      }));
    };
    await fill();
    this.root.append(d);
    d.showModal();
  }

  selectAll() {
    this.store.select(this.store.doc.objects.filter((o) => !o.hidden && !o.locked).map((o) => o.id));
  }

  // ---------------- files ----------------
  saveFile() {
    download(`${sanitizeFileName(this.projectName)}${PROJECT_EXTENSION}`, serializeProject(this.store.doc, this.projectName), 'application/json');
  }

  async openFile(f: File) {
    try {
      const text = await f.text();
      const { doc, name } = parseProject(text);
      this.store.load(doc);
      this.projectName = name;
      (this.root.querySelector('[data-testid=project-name]') as HTMLInputElement).value = name;
      this.toast(`${t('open')}: ${name}`);
    } catch (e) {
      this.toast(`${t('openFailed')}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** Ask which units a mesh file uses (mm or inches). Resolves null if cancelled. */
  private askUnits(name: string): Promise<number | null> {
    return new Promise((resolve) => {
      const sel = h('select', { 'data-testid': 'import-units', 'aria-label': t('units') }, h('option', { value: '1' }, 'mm'), h('option', { value: '25.4' }, t('inches')));
      const d = h('dialog', { class: 'help', 'data-testid': 'import-dialog', 'aria-label': t('import') },
        h('h2', {}, `${t('import')}: ${name}`), field(t('fileUnits'), sel),
        h('div', { class: 'row' },
          h('button', { class: 'primary', 'data-testid': 'import-confirm', onclick: () => { d.close(); d.remove(); resolve(Number(sel.value)); } }, t('import')),
          h('button', { class: 'primary secondary', 'data-testid': 'import-cancel', onclick: () => { d.close(); d.remove(); resolve(null); } }, t('cancel'))));
      d.addEventListener('cancel', () => { d.remove(); resolve(null); });
      this.root.append(d);
      d.showModal();
    });
  }

  async importFile(f: File) {
    try {
      if (f.size > MAX_IMPORT_BYTES) throw new Error(t('fileTooBig'));
      const ext = (/\.([a-z0-9]+)$/i.exec(f.name)?.[1] ?? '').toLowerCase();
      if (!['stl', 'obj', 'svg'].includes(ext)) throw new Error(t('unsupportedFormat'));
      if (f.size === 0) throw new Error(t('emptyFile'));
      let positions: Float32Array;
      if (ext === 'svg') {
        positions = svgToPositions(await f.text(), 10);
      } else {
        const k = await this.askUnits(f.name);
        if (k === null) return;
        if (ext === 'stl') {
          this.toast(`${t('importing')} 0%`, 0);
          positions = await parseSTLAsync(await f.arrayBuffer(), (done, total) => {
            const pct = total ? Math.min(99, Math.round((done / total) * 100)) : 0;
            this.toast(`${t('importing')} ${pct}%`, 0);
          });
        } else {
          positions = parseOBJ(await f.text());
        }
        positions = scalePositions(positions, k);
      }
      const baseName = f.name.replace(/\.[a-z0-9]+$/i, '');
      let id = '';
      this.store.run(t('import'), (d) => { const r = ops.importMesh(d, positions, baseName); id = r.id; return r.doc; });
      this.store.select([id]);
      const tris = positions.length / 9;
      // Topology on very large meshes can stall the tab; skip the closed-mesh check above 80k triangles.
      if (tris > 80_000) {
        this.toast(`${t('importedMm')}: ${f.name}`);
      } else {
        const obj = ops.findObject(this.store.doc.objects, id)!;
        const topo = meshTopology(exportGeometry([obj]));
        this.toast(topo.closed ? `${t('importedMm')}: ${f.name}` : t('openMesh'));
      }
    } catch (e) {
      this.toast(`${t('importFailed')}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  exportFile(kind: 'stl' | 'stl-ascii' | 'obj' | 'glb' | 'svg') {
    this.root.querySelectorAll('details.menu').forEach((m) => ((m as HTMLDetailsElement).open = false));
    const onlySel = (this.root.querySelector('#export-sel') as HTMLInputElement).checked;
    const { doc, selection } = this.store;
    const objs = onlySel ? doc.objects.filter((o) => selection.includes(o.id)) : doc.objects;
    const geo = exportGeometry(objs);
    if (!geo.getAttribute('position') || triangleCount(geo) === 0) { this.toast(t('nothingToExport')); return; }
    const base = sanitizeFileName(this.projectName);
    if (kind === 'stl') download(`${base}.stl`, exportSTLBinary(geo), 'model/stl');
    else if (kind === 'stl-ascii') download(`${base}.stl`, exportSTLAscii(geo), 'model/stl');
    else if (kind === 'obj') download(`${base}.obj`, exportOBJ(geo, base), 'model/obj');
    else if (kind === 'svg') {
      const polys = projectOutline(geo);
      if (!polys || polys.length === 0) { this.toast(t('nothingToExport')); return; }
      download(`${base}.svg`, outlineToSVG(polys), 'image/svg+xml');
    } else {
      // glTF keeps each solid as its own coloured mesh (holes and hidden shapes excluded).
      const scene = new Scene();
      for (const o of objs) {
        if (o.hole || o.hidden) continue;
        const m = new Mesh(worldGeometry(o), new MeshStandardMaterial({ color: o.color }));
        m.name = o.name;
        scene.add(m);
      }
      new GLTFExporter().parse(scene, (res) => download(`${base}.glb`, res as ArrayBuffer, 'model/gltf-binary'),
        (err) => this.toast(String(err)), { binary: true });
    }
  }

  // ---------------- autosave ----------------
  private scheduleSave() {
    this.setSaveState('saving');
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushSave(), 400);
  }

  private pendingLibrarySave: Promise<void> = Promise.resolve();

  private flushSave() {
    clearTimeout(this.saveTimer);
    const doc = this.store.doc as DocumentState;
    const id = this.projectId;
    const name = this.projectName;
    this.pendingLibrarySave = this.pendingLibrarySave.then(async () => {
      try {
        const final = await this.library.save(id, name, serializeProject(doc, name));
        if (final !== name && id === this.projectId && name === this.projectName) { this.setProjectName(final); saveToStorage(window.localStorage, doc, final); }
      } catch { /* the localStorage copy below is still kept */ }
    });
    const r = saveToStorage(window.localStorage, doc, name);
    if (doc.objects.length) void this.x19.autoSnapshot(serializeProject(doc, name));
    this.setSaveState(r.ok ? 'saved' : 'error');
    if (!r.ok) this.toast(t('storageFull'));
  }

  private setSaveState(s: 'saved' | 'saving' | 'error') {
    this.saveState = s;
    const el = this.els.saveIndicator;
    el.textContent = s === 'saved' ? `● ${t('saved')}` : s === 'saving' ? t('saving') : t('saveFailed');
    el.dataset.state = s;
  }


  private persistPanels(state: PanelsState) {
    this.panels = state;
    if (this.els.layout) applyPanelLayout(this.els.layout, state);
    savePanels(state, typeof localStorage === 'undefined' ? null : localStorage);
  }

  private togglePanel(side: 'left' | 'right') {
    this.panels[side].collapsed = !this.panels[side].collapsed;
    this.persistPanels(this.panels);
    const toggle = this.root.querySelector<HTMLButtonElement>(`[data-testid="${side === 'left' ? 'shapes' : 'inspector'}-toggle"]`);
    if (toggle) {
      const expanded = !this.panels[side].collapsed;
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', expanded ? t('collapsePanel') : t('expandPanel'));
      toggle.title = toggle.getAttribute('aria-label') ?? '';
      toggle.textContent = side === 'left' ? (expanded ? '«' : '»') : (expanded ? '»' : '«');
      const aside = toggle.closest('.panel');
      aside?.classList.toggle('is-collapsed', this.panels[side].collapsed);
      const resizer = aside?.querySelector<HTMLElement>('.panel-resizer');
      if (resizer) resizer.hidden = this.panels[side].collapsed;
    }
  }

  private syncBrandLogo() {
    const img = this.root.querySelector<HTMLImageElement>('[data-testid=brand-logo]');
    if (img) img.src = brandLogoSrc(currentTheme().scheme);
  }

  // ---------------- keyboard ----------------
  private onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
    if ((this.els.help as HTMLDialogElement).open) return;
    if (this.catalog.drawerOpen) { if (e.key === 'Escape') this.catalog.closeDrawer(); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (!mod && e.key === '/') { e.preventDefault(); this.catalog.openDrawer(); return; }
    const k = e.key.toLowerCase();
    const step = this.store.doc.settings.snap > 0 ? this.store.doc.settings.snap : 1;
    const mult = e.shiftKey ? 10 : 1;
    const handled = () => e.preventDefault();
    if (mod && k === 'z' && !e.shiftKey) { handled(); this.undo(); return; }
    if ((mod && k === 'y') || (mod && k === 'z' && e.shiftKey)) { handled(); this.redo(); return; }
    if (mod && k === 'd') { handled(); this.duplicate(); return; }
    if (mod && k === 'g' && e.shiftKey) { handled(); this.ungroup(); return; }
    if (mod && k === 'g') { handled(); this.group('union'); return; }
    if (mod && k === 'b') { handled(); this.group('bundle'); return; }
    if (mod && k === 'a') { handled(); this.selectAll(); return; }
    if (mod && k === 'c') { handled(); this.copy(); return; }
    if (mod && k === 'x') { handled(); this.copy(true); return; }
    if (mod && k === 'v') { handled(); this.pasteClipboard(); return; }
    if (mod && k === 's') { handled(); this.saveFile(); return; }
    if (mod && k === 'o') { handled(); this.els.openInput.click(); return; }
    if (mod && k === 'l') { handled(); const sel = this.store.selection; const lock = !sel.every((id) => ops.findObject(this.store.doc.objects, id)?.locked); this.store.run(t('lock'), (d) => ops.setFlag(d, sel, 'locked', lock)); return; }
    if (mod && k === 'h' && e.shiftKey) { handled(); this.store.run(t('showAll'), (d) => ops.showAll(d)); return; }
    if (mod && k === 'h') { handled(); const sel = this.store.selection; this.store.run(t('hide'), (d) => ops.setFlag(d, sel, 'hidden', true), []); return; }
    if (mod && e.key === 'ArrowUp') { handled(); this.nudge([0, 0, step * mult]); return; }
    if (mod && e.key === 'ArrowDown') { handled(); this.nudge([0, 0, -step * mult]); return; }
    if (!mod && (e.code === 'BracketLeft' || e.code === 'BracketRight')) {
      handled();
      this.togglePanel(e.code === 'BracketLeft' ? 'left' : 'right');
      return;
    }
    if (mod) return;
    switch (e.key) {
      case 'Delete': case 'Backspace': handled(); this.remove(); return;
      case 'Enter': if (this.x19.finishDrawing()) handled(); return;
      case 'Escape': if (this.x19.cancelTool()) return; this.viewport.setPlacing(null); this.viewport.setPickingWorkplane(false); this.viewport.setPickingRuler(false); this.viewport.setPickingNote(false); this.store.select([]); this.root.querySelectorAll('details.menu').forEach((m) => ((m as HTMLDetailsElement).open = false)); return;
      case 'ArrowRight': handled(); this.nudge([step * mult, 0, 0]); return;
      case 'ArrowLeft': handled(); this.nudge([-step * mult, 0, 0]); return;
      case 'ArrowUp': handled(); this.nudge([0, step * mult, 0]); return;
      case 'ArrowDown': handled(); this.nudge([0, -step * mult, 0]); return;
      case '+': case '=': this.viewport.zoomBy(0.8); return;
      case '-': this.viewport.zoomBy(1.25); return;
    }
    switch (k) {
      case 'w': if (e.shiftKey) this.workplaneOnSelection(); else this.startWorkplane(); return;
      case 'r': this.toggleRuler(); return;
      case 'k': this.x19.toggleMeasure(); return;
      case 'p': this.x19.startDraw('free'); return;
      case 'o': this.x19.startPlaceOnFace(); return;
      case 'e': this.x19.editGroup(); return;
      case 'n': this.startNote(); return;
      case '1': this.setMode('translate'); return;
      case '2': this.setMode('rotate'); return;
      case '3': this.setMode('scale'); return;
      case 'h': this.setHole(true); return;
      case 's': this.setHole(false); return;
      case 't': { const sel = this.store.selection; if (!sel.length) return; const v = !sel.every((id) => ops.findObject(this.store.doc.objects, id)?.transparent); this.store.run(t('transparent'), (d) => ops.setFlag(d, sel, 'transparent', v)); return; }
      case 'd': this.dropToPlane(); return;
      case 'f': this.viewport.fit(); return;
      case 'l': if (this.store.selection.length >= 2) (this.els.alignMenu as HTMLDetailsElement).open = true; else this.toast(t('alignNeedsTwo')); return;
      case 'm': (this.root.querySelector('[data-testid=mirror-menu]') as HTMLDetailsElement).open = true; return;
      case 'home': this.viewport.viewHome(); return;
    }
    if (e.key === 'Home') this.viewport.viewHome();
  }
}

type SecFn = (id: string, title: string, count?: string) => HTMLElement;

function hashString(str: string): string {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
  return (x >>> 0).toString(36);
}

/** Field with a coloured axis badge that can be dragged to scrub the value (⇧ ×10). */
function axisField(axis: number, label: string, input: HTMLInputElement, step = 1): HTMLElement {
  const id = `f-${Math.random().toString(36).slice(2, 8)}`;
  input.id = id;
  const ax = 'XYZ'[axis];
  const badge = h('b', { class: `axis ${ax.toLowerCase()}`, 'aria-hidden': 'true', 'data-testid': `${input.dataset.testid}-scrub` }, ax);
  tooltip(badge, t('scrubHint'));
  let drag: { x: number; start: number; moved: boolean } | null = null;
  badge.addEventListener('pointerdown', (e) => {
    const v = Number(input.value.replace(',', '.'));
    if (!Number.isFinite(v) || input.disabled) return;
    e.preventDefault();
    drag = { x: e.clientX, start: v, moved: false };
    badge.setPointerCapture?.(e.pointerId);
    badge.classList.add('scrubbing');
  });
  badge.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 2) return;
    drag.moved = true;
    const mult = e.shiftKey ? 10 : 1;
    const v = drag.start + Math.round(dx / 3) * step * mult;
    input.value = String(Math.round(v * 1000) / 1000);
  });
  const end = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    badge.classList.remove('scrubbing');
    if (moved) input.dispatchEvent(new Event('change'));
  };
  badge.addEventListener('pointerup', end);
  badge.addEventListener('pointercancel', end);
  return h('div', { class: 'field axis-field' }, h('label', { for: id }, badge, label ? h('span', {}, label) : null), input);
}

function itemLabel(item: CatalogItem): string { return item.name ?? shapeName(item.type); }

function field(label: string, input: HTMLElement): HTMLElement {
  const id = `f-${Math.random().toString(36).slice(2, 8)}`;
  input.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), input);
}

function safeGet(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }

function brandLogo(): HTMLImageElement {
  const img = document.createElement('img');
  img.className = 'brand-logo';
  img.src = brandLogoSrc(currentTheme().scheme);
  img.alt = APP_NAME;
  img.width = 120;
  img.height = 32;
  img.dataset.testid = 'brand-logo';
  return img;
}

function shapeIcon(type: PrimitiveType, ic: string): Element {
  if (type === 'star' || type === 'heart' || type === 'gear') {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22'); svg.setAttribute('height', '22');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = type === 'gear'
      ? '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/>'
      : type === 'star'
      ? '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'
      : '<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>';
    return svg;
  }
  return icon(ic, 22);
}

function helpDialog(): HTMLDialogElement {
  const rows: [string, string][] = getLang() === 'en'
    ? [['Ruler (show / remove)', 'R'], ['Note', 'N'], ['Workplane / on shape / base plane', 'W (Shift-click flips) / Shift+W / Base plane button'], ['Undo / Redo', 'Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z)'], ['Copy / Cut / Paste', 'Ctrl+C / X / V'], ['Duplicate and repeat', 'Ctrl+D'], ['Delete', 'Del / Backspace'], ['Select all / none', 'Ctrl+A / Esc'], ['Add to selection', 'Shift+click or drag a box'], ['Merge / Bundle / Split', 'Ctrl+G / Ctrl+B / Ctrl+Shift+G'], ['Hole / Solid / See-through', 'H / S / T'], ['Lock / Hide / Show all', 'Ctrl+L / Ctrl+H / Ctrl+Shift+H'], ['Align / Mirror', 'L / M'], ['Drop to plane', 'D'], ['Fit view', 'F'], ['Move / Rotate / Scale handles', '1 / 2 / 3'], ['Nudge 1 step / 10 steps / Z', 'Arrows / Shift+arrows / Ctrl+↑↓'], ['Rotate in 45° steps', 'Shift while rotating'], ['Copy while dragging', 'Alt+drag'], ['Orbit / Pan / Zoom', 'Right drag / Middle drag (Shift+right) / Wheel or + −'], ['Show / hide shapes panel / inspector', '[ / ]'], ['Draw freehand / finish lines', 'P / Enter (double-click)'], ['Measure', 'K'], ['Put the selection on a face', 'O'], ['Edit a group in place', 'E or double-click the group']]
    : [['Regla (mostrar / quitar)', 'R'], ['Nota', 'N'], ['Plano de trabajo / sobre la forma / plano base', 'W (Shift al hacer clic invierte) / Shift+W / botón Plano base'], ['Deshacer / Rehacer', 'Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z)'], ['Copiar / Cortar / Pegar', 'Ctrl+C / X / V'], ['Duplicar y repetir', 'Ctrl+D'], ['Borrar', 'Supr / Retroceso'], ['Seleccionar todo / nada', 'Ctrl+A / Esc'], ['Añadir a la selección', 'Shift+clic o arrastrar un recuadro'], ['Unir / Haz / Separar', 'Ctrl+G / Ctrl+B / Ctrl+Shift+G'], ['Hueco / Sólido / Transparente', 'H / S / T'], ['Bloquear / Ocultar / Mostrar todo', 'Ctrl+L / Ctrl+H / Ctrl+Shift+H'], ['Alinear / Reflejar', 'L / M'], ['Bajar al plano', 'D'], ['Encuadrar', 'F'], ['Manijas mover / rotar / escalar', '1 / 2 / 3'], ['Mover 1 paso / 10 pasos / en Z', 'Flechas / Shift+flechas / Ctrl+↑↓'], ['Rotar de 45° en 45°', 'Shift al rotar'], ['Copiar al arrastrar', 'Alt+arrastrar'], ['Orbitar / Desplazar / Zoom', 'Arrastre derecho / central (Shift+derecho) / rueda o + −'], ['Mostrar / ocultar panel de formas / inspector', '[ / ]'], ['Dibujar a mano alzada / terminar líneas', 'P / Intro (doble clic)'], ['Medir', 'K'], ['Poner la selección sobre una cara', 'O'], ['Editar un grupo en su sitio', 'E o doble clic en el grupo']];
  const d = h('dialog', { class: 'help', 'data-testid': 'help-dialog', 'aria-label': t('shortcuts') },
    h('h2', {}, t('shortcuts')),
    h('table', {}, h('tbody', {}, ...rows.map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, h('kbd', {}, b)))))),
    h('p', { class: 'about', 'data-testid': 'about' }, `${APP_NAME} ${APP_VERSION} · ${getLang() === 'en' ? 'Circuit simulator with the EV-1 board and a 3D view, open source, in your browser' : 'Simulador de circuitos con placa EV-1 y vista 3D, open source, en tu navegador'} · Apache-2.0`),
    h('form', { method: 'dialog' }, h('button', { class: 'primary', 'data-testid': 'help-close' }, t('close'))));
  return d;
}
