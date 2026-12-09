/** Circuits workspace: palette, SVG canvas, inspector, code drawer, serial monitor and simulation loop. */
import { defOf, depsOf, makeSubckt, mergeSheet, outerId, portsOf, sheetDoc, type SubcktDef } from '../subckt';
import { BOM_COLUMNS, bomCell, bomCsv, bomHeader, buildBom, loadBomOptions, saveBomOptions, type BomColumn, type BomOptions } from '../bom';
import { exportSpice, importSpice } from '../spice';
import { openAnalysisDialog } from './analysis-panel';
import { APP_ID } from '../../config';
import { CATALOG, LED_COLORS, PALETTE_GROUPS, parseOhms, parseQty, partBox, partPins, formatSi, formatValue } from '../catalog';
import { TDIV_STEPS } from '../sim/transient';
import { COUNTER_GATES, counterGate, ENC_PPR, encPpr, ENC_RATIOS, encRatio, EXPANDER_CHIPS, expanderAddr, LCD_I2C_ADDRS, LOGIC_TDIVS, logicTdiv, parsePattern, PATTERN_RATES, patternRate } from '../variants';
import type { Breakpoint } from '../mcu/interp';
import { mountOf, mountsOf, BJT_PINOUTS, BULBS, LED_SIZES, ledSize, CAP_KINDS, CAP_VOLTS, capVolts, DIP_SWITCH_N, dipSwitchN, FRUITS, GEAR_RATIOS, gearRatio, HEADER_N, headerN, IC_REF, MOS_PINOUTS, pinoutOf, pkgOf, PKGS, RELAY_COILS, relayCoil, REGULATORS, regulatorOf, RES_WATTS, resWatts, SEG7_COMMON, seg7Common, SOLAR, STRIP_N, stripN, wattsLabel, ZENER_VOLTS, zenerVolts } from '../variants';
import { IR_KEYS } from '../sim/peripherals';
import { C, WIRE_COLORS } from '../colors';
import { EXAMPLES, sketches } from '../examples';
import { TUTORIALS, tutorialSteps, tutorialText, type Tutorial } from '../tutorials';
import { ct, errText, ledName, partName, pinLabel, type CKey } from '../i18n';
import type { CircuitDoc, CPart, CWire, PartType, Pt, Rot } from '../model';
import { newId, ptKey, samePt } from '../model';
import { isBreadboard, stripOf } from '../sim/netlist';
import { SimEngine, type BoardError, type FrameView } from '../sim/engine';
import { evaluateCircuit, type Alert } from '../sim/circuit';
import { SUPPORTED_FUNCTIONS } from '../mcu/interp';
import type { CircuitStore } from '../store';
import { CodeEditor } from './code-panel';
import { drawPart, type Drawn } from './draw';
import { buildSchematic } from './schematic';
import { SerialPlotter } from './plotter';
import { LCD_SIZES } from '../sim/hd44780';
import { s } from './svg';
import { partDefs } from './shade';
import { h, download, sanitizeFileName } from '../../ui/dom';
import { getLang } from '../../ui/i18n';
import type { CameraPreset, Circuit3DView } from '../../circuit3d';
import { PcbView } from '../pcb/view';

const VIEW_KEY = 'elecvocad:circuit-view';
export type CircuitView = '2d' | '3d' | 'sch' | 'pcb';

type DragState =
  | { kind: 'parts'; ids: string[]; start: Pt; dx: number; dy: number; ends: { wire: string; end: 'a' | 'b' }[]; moved: boolean }
  | { kind: 'pan'; sx: number; sy: number; tx: number; ty: number }
  | { kind: 'wireEnd'; wire: string; end: 'a' | 'b' | number; moved: boolean }
  | { kind: 'press'; id: string };

const SNAP = (v: number) => Math.round(v);

export class CircuitWorkspace {
  readonly el: HTMLElement;
  private svg!: SVGSVGElement;
  private world!: SVGGElement;
  private partsLayer!: SVGGElement;
  private wiresLayer!: SVGGElement;
  private overlay!: SVGGElement;
  private drawn = new Map<string, Drawn & { setPos?: (p: number) => void }>();
  private els: Record<string, HTMLElement> = {};
  private view = { s: 16, tx: 60, ty: 50 };
  private placing: PartType | null = null;
  private ghost: SVGGElement | null = null;
  private wiring: { from: Pt; bends: Pt[]; drag: boolean; moved: boolean; sx: number; sy: number } | null = null;
  private drag: DragState | null = null;
  private mouseWorld: Pt = [0, 0];
  engine: SimEngine | null = null;
  lastView: FrameView | null = null;
  private raf = 0;
  private lastT = 0;
  /** Serial monitor lines and plotter of each board (the monitor shows the selected board, else the first). */
  private serialBy = new Map<string, string[]>();
  private plotters = new Map<string, SerialPlotter>();
  private plotSvg!: SVGSVGElement;
  private get serialKey(): string { return this.board()?.id ?? ''; }
  private get serialLines(): string[] { let l = this.serialBy.get(this.serialKey); if (!l) { l = ['']; this.serialBy.set(this.serialKey, l); } return l; }
  private plotterOf(id: string): SerialPlotter { let pl = this.plotters.get(id); if (!pl) { pl = new SerialPlotter(); this.plotters.set(id, pl); } return pl; }
  private autoscroll = true;
  private codeOpen = false;
  /** Breakpoints of each board (kept while the program is edited; not saved in the file). */
  private bpsBy = new Map<string, Breakpoint[]>();
  private debugging = false;
  private dbgShown = '';
  private dbgVarsAt = 0;
  /** Live part of the inspector (instrument readouts), repainted with the simulation. */
  private instrPaint: ((v: FrameView) => void) | null = null;
  private instrAt = 0;
  private code!: CodeEditor;
  private codeTimer = 0;
  private errors: BoardError[] = [];
  private muted = false;
  private audio: { ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null = null;
  private visible = false;
  private v3d: Circuit3DView | null = null;
  private v3dLoading: Promise<Circuit3DView | null> | null = null;
  private viewMode: CircuitView = '2d';
  private schSvg!: SVGSVGElement;
  pcb!: PcbView;
  onSaved: (() => void) | null = null;

  constructor(readonly store: CircuitStore) {
    this.el = h('div', { class: 'cx-root', 'data-testid': 'circuits' });
    this.build();
    this.unsub = store.subscribe((why) => { if (why === 'doc') { this.renderDoc(); this.syncCode(); this.v3d?.setDoc(store.doc); this.pcb.render(); } this.v3d?.setSelection(store.sel.parts); this.renderSel(); this.renderInspector(); this.renderStatus(); });
    window.addEventListener('keydown', this.keyH, true);
    window.addEventListener('keyup', this.keyUpH, true);
    window.addEventListener('pointerup', this.upH);

    this.renderDoc();
    this.renderInspector();
    this.renderStatus();
  }
  private spaceDown = false;
  private unsub: () => void;
  private keyH = (e: KeyboardEvent) => this.onKey(e);
  private keyUpH = (e: KeyboardEvent) => { if (this.visible && e.key === ' ') this.spaceDown = false; };
  private upH = (e: PointerEvent) => this.onUp(e);
  dispose() {
    this.stopSim();
    this.v3d?.dispose();
    this.v3d = null;
    this.unsub();
    window.removeEventListener('keydown', this.keyH, true);
    window.removeEventListener('keyup', this.keyUpH, true);
    window.removeEventListener('pointerup', this.upH);
    this.audio?.ctx.close().catch(() => undefined);
    this.el.remove();
  }

  setVisible(v: boolean) {
    this.visible = v;
    this.el.hidden = !v;
    if (v) { this.syncCode(); requestAnimationFrame(() => { if (!this.store.doc.parts.length) this.fit(); }); }
    if (v && this.viewMode === '2d') { let saved: string | null = null; try { saved = localStorage.getItem(VIEW_KEY); } catch { /* private mode */ } if (saved === '3d' || saved === 'sch' || saved === 'pcb') void this.setView(saved); }
  }
  get isVisible() { return this.visible; }
  /** The theme or scheme changed: repaint everything that was drawn with literal colours (grid, parts, wires). */
  refreshTheme() {
    this.el.querySelectorAll('#cx-grid circle').forEach((c) => c.setAttribute('fill', C.canvasGrid));
    const defs = this.svg.querySelector('defs');
    if (defs) { defs.querySelectorAll('[id^=cx-sh-]').forEach((d) => d.remove()); defs.append(...partDefs()); }
    this.renderDoc();
    this.v3d?.refreshTheme();
    this.pcb.render();
  }
  get running() { return !!this.engine; }

  // ---------------------------------------------------------------- layout
  private build() {
    const btn = (id: string, label: string, title: string, onclick: () => void, extra: Record<string, string> = {}) =>
      h('button', { class: 'cx-btn', 'data-testid': `cx-${id}`, title, 'aria-label': title, onclick, ...extra }, label);
    const exportMenu = h('details', { class: 'cx-menu' },
      h('summary', { class: 'cx-btn', 'data-testid': 'cx-export' }, ct('export') + ' ▾'),
      h('div', { class: 'cx-menu-pop' },
        h('button', { 'data-testid': 'cx-export-ino', onclick: () => this.exportIno() }, ct('exportIno')),
        h('button', { 'data-testid': 'cx-export-csv', onclick: () => this.exportCsv() }, ct('exportCsv')),
        h('button', { 'data-testid': 'cx-bom', onclick: () => this.showBom() }, ct('bom')),
        h('button', { 'data-testid': 'cx-export-spice', onclick: () => this.exportSpiceFile() }, ct('exportSpice')),
        h('button', { 'data-testid': 'cx-import-spice', onclick: () => { this.closeMenus(); this.els.spiceInput.click(); } }, ct('importSpice'))));
    this.els.spiceInput = h('input', { type: 'file', accept: '.cir,.net,.sp,.spice,.txt,text/plain', hidden: true, 'data-testid': 'spice-input' });
    this.els.spiceInput.addEventListener('change', async () => {
      const f = (this.els.spiceInput as HTMLInputElement).files?.[0];
      (this.els.spiceInput as HTMLInputElement).value = '';
      if (f) this.importSpiceText(await f.text());
    });
    this.els.analysis = btn('analysis', `∿ ${ct('analysis')}`, ct('analysisHint'), () => this.openAnalysis());
    this.els.start = btn('start', `▶ ${ct('start')}`, ct('startHint'), () => this.toggleSim(), { class: 'cx-btn cx-primary' });
    this.els.debug = btn('debug', `⏯ ${ct('debug')}`, ct('debugHint'), () => { if (this.running) this.stopSim(); else this.startSim(true); });
    this.els.time = h('span', { class: 'cx-time', 'data-testid': 'cx-time' }, fmtTime(0));
    this.els.saved = h('span', { class: 'cx-saved', 'data-testid': 'cx-saved' }, `● ${ct('saved')}`);
    const muteBtn = btn('mute', '🔊', ct('mute'), () => { this.muted = !this.muted; muteBtn.textContent = this.muted ? '🔇' : '🔊'; muteBtn.title = ct(this.muted ? 'unmute' : 'mute'); this.updateAudio(); });
    const toolbar = h('header', { class: 'cx-toolbar' },
      btn('undo', '↶', ct('undo'), () => this.undo()), btn('redo', '↷', ct('redo'), () => this.redo()),
      h('span', { class: 'cx-sep' }),
      btn('rotate', '⟳', ct('rotate'), () => this.rotateSel()), btn('duplicate', '⧉', ct('duplicate'), () => this.duplicateSel()), btn('delete', '🗑', ct('delete'), () => this.deleteSel()),
      h('span', { class: 'cx-sep' }),
      btn('new', ct('newCircuit'), ct('newCircuit'), () => this.newCircuit()),
      exportMenu, this.els.spiceInput, this.els.analysis, btn('library', `▦ ${ct('library')}`, ct('library'), () => this.openLibrary()), this.els.saved,
      h('span', { class: 'cx-grow' }),
      this.buildViewSeg(),
      btn('fit', '⤢', ct('fit'), () => this.fit()), btn('zoom-out', '−', ct('zoomOut'), () => this.zoomBy(1 / 1.25)), btn('zoom-in', '+', ct('zoomIn'), () => this.zoomBy(1.25)),
      muteBtn,
      btn('code-toggle', `</> ${ct('code')}`, ct('codeHint'), () => this.toggleCode()),
      this.els.debug, this.els.start, this.els.time);

    // Palette
    const search = h('input', { class: 'cx-search', type: 'search', placeholder: ct('searchParts'), 'aria-label': ct('searchParts'), 'data-testid': 'cx-search' }) as HTMLInputElement;
    const list = h('div', { class: 'cx-plist' });
    const fill = () => {
      const q = search.value.trim().toLowerCase();
      list.replaceChildren();
      let n = 0;
      for (const g of PALETTE_GROUPS) {
        const types = g.types.filter((t) => !q || `${partName(t)} ${CATALOG[t].tags}`.toLowerCase().includes(q));
        if (!types.length) continue;
        list.append(h('h3', { 'data-testid': `grp-${g.id}` }, ct(`grp_${g.id}` as CKey)));
        for (const t of types) {
          n++;
          const b = h('button', { class: 'cx-pitem', 'data-testid': `part-${t}`, draggable: 'true', title: partName(t), onclick: () => this.startPlacing(t) }, h('span', { class: 'cx-pdot', 'data-cat': CATALOG[t].category }), partName(t));
          b.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/x-elecvocad-part', t); });
          list.append(b);
        }
      }
      // Cases / accessories: «Generar caja» for the EV-1 (preview + STL).
      if (!q || `${ct('grp_cases')} ${ct('genCase')} caja case`.toLowerCase().includes(q)) {
        n++;
        list.append(h('h3', { 'data-testid': 'grp-cases' }, ct('grp_cases')),
          h('button', { class: 'cx-pitem', 'data-testid': 'part-gencase', title: ct('caseIntro'), onclick: () => void this.openCase() }, h('span', { class: 'cx-pdot', 'data-cat': 'board' }), ct('genCase')));
      }
      if (!n) list.append(h('p', { class: 'cx-muted' }, ct('noResults')));
    };
    search.addEventListener('input', fill);
    fill();
    const exList = h('div', { class: 'cx-plist' }, ...EXAMPLES.map((ex) => h('button', { class: 'cx-pitem', 'data-testid': `example-${ex.id}`, onclick: () => this.insertExample(ex.id) }, h('span', { class: 'cx-pdot', 'data-cat': 'example' }), ct(ex.name))));
    const tutList = h('div', { class: 'cx-plist' }, ...TUTORIALS.map((t) => h('button', { class: 'cx-pitem', 'data-testid': `tutorial-${t.id}`, onclick: () => this.openTutorial(t.id) }, h('span', { class: 'cx-pdot', 'data-cat': 'tutorial' }), tutorialText(t.title))));
    const palette = h('aside', { class: 'cx-panel cx-left', 'aria-label': ct('parts') }, h('h2', {}, ct('parts')), search, list,
      h('h2', { 'data-testid': 'grp-tutorials' }, ct('tutorials')), tutList, h('h2', {}, ct('examples')), exList);

    // Canvas
    this.svg = s('svg', { class: 'cx-svg', 'data-testid': 'cx-canvas', tabindex: 0, role: 'application', 'aria-label': ct('modeCircuit') });
    const defs = s('defs', {}, s('pattern', { id: 'cx-grid', width: 1, height: 1, patternUnits: 'userSpaceOnUse' }, s('circle', { cx: 0, cy: 0, r: 0.06, fill: C.canvasGrid })), ...partDefs());
    this.world = s('g', {});
    this.world.append(s('rect', { x: -2000, y: -2000, width: 4000, height: 4000, fill: 'url(#cx-grid)', class: 'cx-bg' }));
    this.partsLayer = s('g', {}); this.wiresLayer = s('g', {}); this.overlay = s('g', {});
    this.world.append(this.partsLayer, this.wiresLayer, this.overlay);
    this.svg.append(defs, this.world);
    this.els.hint = h('div', { class: 'cx-hint', 'data-testid': 'cx-hint' });
    this.els.tip = h('div', { class: 'cx-tip', 'data-testid': 'cx-tip', hidden: true });
    this.els.tut = h('section', { class: 'cx-tut', 'data-testid': 'tutorial-panel', hidden: true, 'aria-live': 'polite' });
    const cam = (id: CameraPreset | 'fit', label: string) => h('button', { class: 'cx-btn', 'data-testid': `cx3d-${id}`, title: label, 'aria-label': label, onclick: () => { if (id === 'fit') this.v3d?.fit(); else this.v3d?.setPreset(id); } }, label);
    this.els.host3d = h('div', { class: 'cx-3d', 'data-testid': 'cx-3d', hidden: true, role: 'img', 'aria-label': ct('view3dLabel') },
      h('div', { class: 'cx-3d-tools', role: 'toolbar', 'aria-label': ct('camera') }, cam('top', ct('camTop')), cam('iso', ct('camIso')), cam('front', ct('camFront')), cam('fit', ct('fit'))),
      h('div', { class: 'cx-3d-note', 'data-testid': 'cx-3d-note' }, ct('view3dNote')));
    this.schSvg = s('svg', { class: 'cx-sch-svg', 'data-testid': 'cx-sch-svg', role: 'img', 'aria-label': ct('viewSchematic') }) as SVGSVGElement;
    this.els.hostSch = h('div', { class: 'cx-schhost', 'data-testid': 'cx-sch', hidden: true },
      this.schSvg as unknown as Node,
      h('div', { class: 'cx-3d-tools', role: 'toolbar' }, h('button', { class: 'cx-btn', 'data-testid': 'sch-export', onclick: () => this.exportSchematic() }, ct('exportSvg'))),
      h('div', { class: 'cx-3d-note', 'data-testid': 'cx-sch-note' }, ct('schematicHelp')));
    this.pcb = new PcbView(this.store, { guard: () => this.guard(), toast: (m) => this.toast(m), fileBase: () => this.fileBase() });
    this.els.sheetBar = h('nav', { class: 'cx-sheetbar', 'data-testid': 'sheet-bar', hidden: true, 'aria-label': ct('subckt') });
    const canvas = h('div', { class: 'cx-canvas' }, this.svg as unknown as Node, this.els.host3d, this.els.hostSch, this.pcb.el, this.els.hint, this.els.tip, this.els.tut, this.els.sheetBar);
    canvas.addEventListener('dragover', (e) => e.preventDefault());
    canvas.addEventListener('drop', (e) => { const t = e.dataTransfer?.getData('text/x-elecvocad-part') as PartType; if (t && CATALOG[t]) { e.preventDefault(); this.placeAt(t, this.toWorld(e.clientX, e.clientY)); } });
    this.bindCanvas();

    // Inspector + code drawer
    this.els.inspector = h('aside', { class: 'cx-panel cx-right', 'data-testid': 'cx-inspector', 'aria-label': ct('inspector') });
    this.els.code = h('section', { class: 'cx-code', 'data-testid': 'cx-code', hidden: true });
    this.buildCode();

    this.els.status = h('footer', { class: 'cx-status', 'data-testid': 'cx-status' });
    this.els.toast = h('div', { class: 'cx-toast', role: 'status', 'data-testid': 'cx-toast' });
    this.el.append(toolbar, h('div', { class: 'cx-main' }, palette, canvas, this.els.inspector, this.els.code), this.els.status, this.els.toast);
    this.applyView();
  }

  private buildCode() {
    const sel = h('select', { 'data-testid': 'code-examples', 'aria-label': ct('examples') }, h('option', { value: '' }, `${ct('examples')}…`),
      ...(['blink', 'button', 'pot', 'servo', 'traffic', 'melody'] as const).map((k) => h('option', { value: k }, ct(`ex_${k}` as CKey)))) as HTMLSelectElement;
    sel.addEventListener('change', () => { const k = sel.value as keyof ReturnType<typeof sketches>; sel.value = ''; if (k) this.setBoardProps({ code: sketches()[k], program: 'code', editMode: 'text' }, ct('code')); });
    const hexInput = h('input', { type: 'file', accept: '.hex,.ihx,text/plain', hidden: true, 'data-testid': 'hex-input' }) as HTMLInputElement;
    hexInput.addEventListener('change', async () => {
      const f = hexInput.files?.[0];
      hexInput.value = '';
      if (!f) return;
      const text = await f.text();
      this.setBoardProps({ hex: text, program: 'hex', hexName: f.name }, ct('loadHex'));
      this.toast(`${ct('hexLoaded')}: ${f.name}`);
    });
    this.els.progInfo = h('div', { class: 'cx-proginfo', 'data-testid': 'prog-info' });
    const modes = h('div', { class: 'cx-seg cx-editmode', role: 'radiogroup', 'aria-label': ct('editMode') },
      ...(['blocks', 'blocksText', 'text'] as const).map((m) => h('button', { 'data-testid': `code-mode-${m}`, 'data-mode': m, role: 'radio', onclick: () => void this.setEditMode(m) },
        ct(m === 'blocks' ? 'modeBlocks' : m === 'blocksText' ? 'modeBlocksText' : 'modeText'))));
    this.els.modes = modes;
    this.els.blocks = h('div', { class: 'cx-blocks', 'data-testid': 'blocks-area', 'aria-label': ct('blocksArea'), hidden: true });
    const editorHost = h('div', { class: 'cx-editor' });
    this.els.editorHost = editorHost;
    this.code = new CodeEditor(editorHost, (t) => this.onCodeTyped(t), ct('code'));
    this.els.console = h('div', { class: 'cx-console', 'data-testid': 'cx-console', role: 'log' }, ct('noErrors'));
    this.els.serialOut = h('pre', { class: 'cx-serial-out', 'data-testid': 'serial-out', 'aria-live': 'polite' });
    this.els.serialState = h('div', { class: 'cx-muted', 'data-testid': 'serial-state' }, ct('serialEmpty'));
    this.els.serialBoard = h('div', { class: 'cx-muted cx-small', 'data-testid': 'serial-board', hidden: true });
    const sIn = h('input', { class: 'cx-serial-in', 'data-testid': 'serial-input', 'aria-label': ct('send') }) as HTMLInputElement;
    const send = () => { if (this.engine && sIn.value) { const b = this.board(); if (b) this.engine.serialSend(b.id, sIn.value); sIn.value = ''; } };
    sIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    const auto = h('input', { type: 'checkbox', checked: true, 'data-testid': 'serial-autoscroll' }) as HTMLInputElement;
    auto.addEventListener('change', () => { this.autoscroll = auto.checked; });
    const tabC = h('button', { class: 'cx-tab', 'data-testid': 'tab-console', onclick: () => this.showTab('console') }, ct('console'));
    const tabS = h('button', { class: 'cx-tab on', 'data-testid': 'tab-serial', onclick: () => this.showTab('serial') }, ct('serial'));
    const tabP = h('button', { class: 'cx-tab', 'data-testid': 'tab-plotter', onclick: () => this.showTab('plotter') }, ct('plotter'));
    this.els.tabC = tabC; this.els.tabS = tabS; this.els.tabP = tabP;
    this.plotSvg = s('svg', { class: 'cx-plot', 'data-testid': 'plotter-svg', role: 'img', 'aria-label': ct('plotter'), preserveAspectRatio: 'none' }) as SVGSVGElement;
    this.els.panePlot = h('div', { class: 'cx-pane', hidden: true }, this.plotSvg,
      h('div', { class: 'cx-row' }, h('p', { class: 'cx-muted cx-small' }, ct('plotterHelp')),
        h('button', { class: 'cx-btn', 'data-testid': 'plotter-clear', onclick: () => { this.plotterOf(this.serialKey).clear(); this.renderPlot(); } }, ct('clear'))));
    this.els.paneConsole = h('div', { class: 'cx-pane', hidden: true }, this.els.console);
    this.els.paneSerial = h('div', { class: 'cx-pane' }, this.els.serialBoard, this.els.serialState, this.els.serialOut,
      h('div', { class: 'cx-row' }, sIn, h('button', { class: 'cx-btn', 'data-testid': 'serial-send', onclick: send }, ct('send')),
        h('button', { class: 'cx-btn', 'data-testid': 'serial-clear', onclick: () => { this.serialBy.set(this.serialKey, ['']); this.renderSerial(); } }, ct('clear')),
        h('label', { class: 'cx-check' }, auto, ct('autoscroll'))));
    this.els.dbg = h('section', { class: 'cx-dbg', 'data-testid': 'dbg-panel', 'aria-label': ct('debug') });
    this.code.onBreakpoints = (list) => this.setBreakpoints(list.map((b) => ({ line: b.line, cond: b.cond || undefined })));
    const help = h('details', { class: 'cx-help' }, h('summary', {}, ct('supported')), h('p', {}, ct('supportedHelp')), h('p', { class: 'cx-mono' }, SUPPORTED_FUNCTIONS.join(', ')));
    this.els.code.append(
      h('div', { class: 'cx-row' }, sel, h('button', { class: 'cx-btn', 'data-testid': 'load-hex', onclick: () => hexInput.click() }, ct('loadHex')),
        h('button', { class: 'cx-btn', 'data-testid': 'clear-hex', onclick: () => this.setBoardProps({ program: 'code' }, ct('clearHex')) }, ct('clearHex')), hexInput),
      modes, this.els.progInfo, this.els.blocks, editorHost, this.els.dbg, help,
      h('div', { class: 'cx-tabs' }, tabS, tabP, tabC), this.els.paneSerial, this.els.panePlot, this.els.paneConsole);
  }

  // ---------------------------------------------------------------- debugger
  private setBreakpoints(list: Breakpoint[]) {
    const b = this.board();
    if (!b) return;
    const clean = [...new Map(list.filter((x) => x.line >= 1).map((x) => [x.line, x])).values()].sort((a, c) => a.line - c.line);
    this.bpsBy.set(b.id, clean);
    this.code.setBreakpoints(clean.map((x) => ({ line: x.line, cond: x.cond ?? '' })));
    this.pushBreakpoints();
    this.renderDebug(true);
  }
  /** Send the breakpoints to the running debuggers; returns error keys by board and line. */
  private bpErrors = new Map<string, string>();
  private pushBreakpoints() {
    this.bpErrors.clear();
    for (const { partId, dbg } of this.engine?.debuggers ?? []) {
      const list = this.bpsBy.get(partId) ?? [];
      dbg.setBreakpoints(list).forEach((err, i) => { if (err) this.bpErrors.set(`${partId}:${list[i].line}`, err); });
    }
  }
  private renderDebug(force = false) {
    const box = this.els.dbg;
    if (!box) return;
    const b = this.board();
    const dbg = this.engine?.debuggers.find((x) => x.partId === b?.id)?.dbg;
    const key = `${this.debugging}|${b?.id}|${dbg?.paused}|${dbg?.line}|${dbg?.reason}|${JSON.stringify(b ? this.bpsBy.get(b.id) : [])}|${[...this.bpErrors]}`;
    const now = performance.now();
    if (!force && key === this.dbgShown && !(this.debugging && now - this.dbgVarsAt > 250)) return;
    this.dbgShown = key; this.dbgVarsAt = now;
    box.replaceChildren(h('h3', {}, ct('debug')));
    if (b && b.props.program === 'hex') { box.append(h('p', { class: 'cx-muted cx-small' }, ct('dbgHex'))); return; }
    if (this.debugging && dbg) {
      const status = dbg.paused ? `${ct('dbgStopped', dbg.line)} · ${ct(`dbg_${dbg.reason || 'pause'}` as CKey)}` : ct('dbgRunning');
      box.append(h('div', { class: 'cx-row cx-dbg-ctl', role: 'toolbar' },
        h('button', { class: 'cx-btn', 'data-testid': 'dbg-continue', disabled: !dbg.paused, onclick: () => { dbg.resume(); this.code.markDebugLine(null); this.renderDebug(true); } }, `▶ ${ct('dbgContinue')}`),
        h('button', { class: 'cx-btn', 'data-testid': 'dbg-pause', disabled: dbg.paused, onclick: () => { dbg.pause(); this.renderDebug(true); } }, `⏸ ${ct('dbgPause')}`),
        h('button', { class: 'cx-btn', 'data-testid': 'dbg-step', onclick: () => { dbg.step(); this.renderDebug(true); } }, `↧ ${ct('dbgStep')}`)),
      h('div', { class: `cx-dbg-status${dbg.paused ? ' paused' : ''}`, 'data-testid': 'dbg-status', 'data-line': dbg.paused ? dbg.line : 0, role: 'status' }, status));
      const vars = dbg.vars();
      box.append(h('h4', {}, ct('dbgVars')), h('table', { class: 'cx-dbg-vars', 'data-testid': 'dbg-vars' },
        ...vars.map((v) => h('tr', { 'data-name': v.name }, h('td', { class: 'cx-mono' }, v.name), h('td', { class: 'cx-muted cx-small' }, `${v.type} · ${ct(v.local ? 'dbgLocal' : 'dbgGlobal')}`), h('td', { class: 'cx-mono', 'data-testid': `dbg-var-${v.name}` }, v.value)))));
    }
    const list = b ? this.bpsBy.get(b.id) ?? [] : [];
    box.append(h('h4', {}, ct('dbgBps')));
    if (!list.length) box.append(h('p', { class: 'cx-muted cx-small' }, ct('dbgNoBps')));
    const ul = h('ul', { class: 'cx-dbg-bps', 'data-testid': 'dbg-bps' });
    for (const bp of list) {
      const cond = h('input', { class: 'cx-mono', value: bp.cond ?? '', placeholder: ct('dbgCond'), 'aria-label': `${ct('dbgCond')} · ${ct('dbgLine')} ${bp.line}`, 'data-testid': `dbg-cond-${bp.line}` }) as HTMLInputElement;
      cond.addEventListener('change', () => this.setBreakpoints(list.map((x) => (x.line === bp.line ? { line: x.line, cond: cond.value.trim() || undefined } : x))));
      const err = b ? this.bpErrors.get(`${b.id}:${bp.line}`) : '';
      ul.append(h('li', { 'data-line': bp.line }, h('span', { class: 'cx-mono' }, `${ct('dbgLine')} ${bp.line}`), cond,
        h('button', { class: 'cx-btn', 'data-testid': `dbg-remove-${bp.line}`, 'aria-label': `${ct('dbgRemove')} ${bp.line}`, onclick: () => this.setBreakpoints(list.filter((x) => x.line !== bp.line)) }, '✕'),
        err ? h('div', { class: 'cx-error', 'data-testid': `dbg-err-${bp.line}` }, errText(err, [String(bp.line)])) : ''));
    }
    const add = h('input', { type: 'number', min: 1, class: 'cx-dbg-line-in', 'data-testid': 'dbg-add-line', 'aria-label': ct('dbgLine') }) as HTMLInputElement;
    const doAdd = () => { const n = Math.round(Number(add.value)); if (n >= 1) this.setBreakpoints([...list, { line: n }]); };
    add.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });
    box.append(ul, h('div', { class: 'cx-row' }, h('label', { class: 'cx-small' }, ct('dbgLine')), add, h('button', { class: 'cx-btn', 'data-testid': 'dbg-add', onclick: doAdd }, ct('dbgAdd'))),
      h('p', { class: 'cx-muted cx-small' }, ct('dbgHelp')));
    if (this.debugging && dbg?.paused) this.code.markDebugLine(dbg.line); else this.code.markDebugLine(null);
  }

  private showTab(t: 'console' | 'serial' | 'plotter') {
    this.els.paneConsole.hidden = t !== 'console';
    this.els.paneSerial.hidden = t !== 'serial';
    this.els.panePlot.hidden = t !== 'plotter';
    this.els.tabC.classList.toggle('on', t === 'console');
    this.els.tabS.classList.toggle('on', t === 'serial');
    this.els.tabP.classList.toggle('on', t === 'plotter');
    if (t === 'plotter') this.renderPlot();
  }

  // ---------------------------------------------------------------- view transform
  private applyView() { this.world.setAttribute('transform', `translate(${this.view.tx},${this.view.ty}) scale(${this.view.s})`); this.renderStatus(); }
  toWorld(cx: number, cy: number): Pt {
    const r = this.svg.getBoundingClientRect();
    return [(cx - r.left - this.view.tx) / this.view.s, (cy - r.top - this.view.ty) / this.view.s];
  }
  toScreen(x: number, y: number): { x: number; y: number } {
    const r = this.svg.getBoundingClientRect();
    return { x: r.left + this.view.tx + x * this.view.s, y: r.top + this.view.ty + y * this.view.s };
  }
  get zoomPct() { return this.viewMode === '3d' && this.v3d ? this.v3d.zoomPct : this.viewMode === 'pcb' ? this.pcb.zoomPct : Math.round((this.view.s / 16) * 100); }
  zoomBy(f: number, cx?: number, cy?: number) {
    if (this.viewMode === 'pcb') { this.pcb.zoomBy(f, cx, cy); this.renderStatus(); return; }
    if (this.viewMode === '3d') { this.v3d?.zoomBy(f); this.renderStatus(); return; }
    const r = this.svg.getBoundingClientRect();
    const px = cx ?? r.left + r.width / 2, py = cy ?? r.top + r.height / 2;
    const [wx, wy] = this.toWorld(px, py);
    this.view.s = Math.min(16 * 8, Math.max(16 * 0.1, this.view.s * f));
    this.view.tx = px - r.left - wx * this.view.s;
    this.view.ty = py - r.top - wy * this.view.s;
    this.applyView();
  }
  fit() {
    if (this.viewMode === '3d') { this.v3d?.fit(); return; }
    if (this.viewMode === 'pcb') { this.pcb.fit(); return; }
    const r = this.svg.getBoundingClientRect();
    const parts = this.store.doc.parts;
    if (!parts.length || !r.width) { this.view = { s: 16, tx: r.width / 2 || 60, ty: r.height / 2 || 50 }; this.applyView(); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of parts) { const b = partBox(p); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    for (const w of this.store.doc.wires) for (const q of [w.a, w.b, ...w.bends]) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    const m = 3;
    // An open tutorial card covers the left of the canvas: fit into the space beside it.
    const left = this.tut && !this.els.tut.hidden ? Math.min(this.els.tut.getBoundingClientRect().width + 24, r.width / 2) : 0;
    const w = r.width - left;
    const sc = Math.min(16 * 8, Math.max(1.6, Math.min(w / (x1 - x0 + 2 * m), r.height / (y1 - y0 + 2 * m))));
    this.view = { s: sc, tx: left + w / 2 - ((x0 + x1) / 2) * sc, ty: r.height / 2 - ((y0 + y1) / 2) * sc };
    this.applyView();
  }

  // ---------------------------------------------------------------- 2D / 3D view
  private buildViewSeg(): HTMLElement {
    const mk = (m: CircuitView, label: string, title: string) => h('button', { type: 'button', class: m === this.viewMode ? 'on' : '', 'data-testid': `circuit-view-${m}`, 'data-view': m, role: 'radio', 'aria-checked': String(m === this.viewMode), title, 'aria-label': title, onclick: () => void this.setView(m) }, label);
    this.els.viewSeg = h('div', { class: 'cx-viewseg', role: 'radiogroup', 'aria-label': ct('viewSwitch'), 'data-testid': 'circuit-view' }, mk('2d', '2D', ct('view2dHint')), mk('3d', '3D', ct('view3dHint')), mk('sch', ct('viewSchematic'), ct('schematicHelp')), mk('pcb', ct('viewPcb'), ct('pcbHelp')));
    return this.els.viewSeg;
  }
  get canvasView(): CircuitView { return this.viewMode; }
  get view3d() { return this.v3d; }
  /** Switch the canvas between the 2D editor and the 3D view of the same document (selection, simulation and code are kept). */
  async setView(m: CircuitView): Promise<void> {
    if (m === '3d' && !this.v3d) {
      this.v3dLoading ??= import('../../circuit3d').then((mod) => {
        try { return mod.createCircuit3DView(this.els.host3d); } catch { this.toast(ct('no3d')); return null; }
      }).catch(() => { this.toast(ct('no3d')); return null; });
      const v = await this.v3dLoading;
      this.v3dLoading = null;
      if (!v) return;
      this.v3d = v;
      v.onPress = (id, down) => { const p = this.store.doc.parts.find((x) => x.id === id); if (p?.type === 'button' && this.engine) this.engine.press(id, down); };
      v.onCamera = () => { const z = this.els.status?.querySelector('[data-testid=cx-zoom]'); if (z) z.textContent = `${ct('zoom')} ${this.zoomPct} %`; };
      v.setDoc(this.store.doc);
      v.setSelection(this.store.sel.parts);
      v.applyFrame(this.engine ? this.lastView : null, { live: this.engine?.live });
    }
    this.viewMode = m;
    try { localStorage.setItem(VIEW_KEY, m); } catch { /* private mode */ }
    this.els.host3d.hidden = m !== '3d';
    this.els.hostSch.hidden = m !== 'sch';
    this.pcb.setVisible(m === 'pcb');
    this.svg.style.visibility = m === '2d' ? '' : 'hidden';
    this.el.classList.toggle('view-3d', m !== '2d');
    if (m === 'sch') this.renderSchematic();
    for (const b of this.els.viewSeg.querySelectorAll<HTMLButtonElement>('button')) { const on = b.dataset.view === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    if (m === '3d') { this.v3d?.requestRender(); requestAnimationFrame(() => this.v3d?.fit()); }
    this.renderStatus();
  }

  /** Schematic view (F2-US-20.3): rebuilt from the netlist each time it is shown or the document changes. */
  private renderSchematic() {
    const sch = buildSchematic(this.store.doc, partName);
    const [x0, y0, x1, y1] = sch.bounds;
    this.schSvg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
    this.schSvg.dataset.symbols = String(sch.symbols);
    this.schSvg.dataset.nets = String(sch.nets);
    this.schSvg.replaceChildren(sch.svg);
  }
  private exportSchematic() {
    this.renderSchematic();
    const c = this.schSvg.cloneNode(true) as SVGSVGElement;
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const [, , w, hh] = (c.getAttribute('viewBox') ?? '0 0 10 10').split(' ').map(Number);
    c.setAttribute('width', `${(w * 2.54).toFixed(1)}mm`); c.setAttribute('height', `${(hh * 2.54).toFixed(1)}mm`);
    c.insertBefore(s('rect', { x: c.viewBox.baseVal.x, y: c.viewBox.baseVal.y, width: w, height: hh, fill: C.surface }), c.firstChild);
    download(`${this.fileBase()}-schematic.svg`, new XMLSerializer().serializeToString(c), 'image/svg+xml');
  }
  /** Project name for exported files. Accents folded to ASCII: some browsers drop a non-ASCII download name and save the file as "download". */
  private fileBase(): string {
    const name = String(document.querySelector<HTMLInputElement>('[data-testid=project-name]')?.value || 'circuit');
    const ascii = sanitizeFileName(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '');
    return ascii || 'circuit';
  }

  // ---------------------------------------------------------------- rendering
  private renderDoc() {
    const doc = this.store.doc;
    this.partsLayer.replaceChildren();
    this.drawn.clear();
    const order = [...doc.parts].sort((a, b) => Number(isBreadboard(b)) - Number(isBreadboard(a)));
    for (const p of order) { const d = drawPart(p); this.drawn.set(p.id, d); this.partsLayer.append(d.g); }
    this.renderWires(doc);
    if (this.viewMode === 'sch') this.renderSchematic();
    this.renderSel();
    this.els.hint.textContent = this.placing ? ct('placing') : this.wiring ? ct('wiring') : doc.parts.length ? '' : ct('emptyCanvas');
    this.els.hint.hidden = !this.els.hint.textContent;
    if (this.lastView && this.engine) this.paintSim(this.lastView);
  }

  private wirePath(w: { a: Pt; b: Pt; bends: Pt[] }) { return [w.a, ...w.bends, w.b].map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' '); }

  private renderWires(doc: CircuitDoc, shorts: Set<string> = new Set()) {
    this.wiresLayer.replaceChildren();
    for (const w of doc.wires) {
      const col = WIRE_COLORS[w.color % 10].hex;
      const sel = this.store.sel.wires.includes(w.id);
      const g = s('g', { class: `cx-wire${sel ? ' sel' : ''}${shorts.has(w.id) ? ' short' : ''}`, 'data-wire': w.id, 'data-color': w.color });
      const d = this.wirePath(w);
      g.append(s('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 0.7, class: 'cx-wire-hit' }));
      g.append(s('path', { d, fill: 'none', stroke: C.wireHalo, 'stroke-width': sel ? 0.5 : 0.42, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none', opacity: 0.85 }));
      g.append(s('path', { d, fill: 'none', stroke: sel ? C.select : C.wireBorder, 'stroke-width': sel ? 0.42 : 0.34, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }));
      g.append(s('path', { class: 'cx-wire-core', d, fill: 'none', stroke: col, 'stroke-width': 0.22, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }));
      if (sel) {
        g.append(s('circle', { class: 'cx-wend', 'data-end': 'a', cx: w.a[0], cy: w.a[1], r: 0.32, fill: C.surface, stroke: C.select, 'stroke-width': 0.1 }));
        g.append(s('circle', { class: 'cx-wend', 'data-end': 'b', cx: w.b[0], cy: w.b[1], r: 0.32, fill: C.surface, stroke: C.select, 'stroke-width': 0.1 }));
        w.bends.forEach((q, i) => g.append(s('circle', { class: 'cx-wend', 'data-end': String(i), cx: q[0], cy: q[1], r: 0.25, fill: C.select })));
      }
      this.wiresLayer.append(g);
    }
    if (this.wiring) {
      const pts = [this.wiring.from, ...this.wiring.bends, this.snapToPin(this.mouseWorld)];
      this.wiresLayer.append(s('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' '), fill: 'none', stroke: C.select, 'stroke-width': 0.2, 'stroke-dasharray': '0.4 0.3', 'pointer-events': 'none', 'data-testid': 'wire-preview' }));
    }
  }

  private renderSel() {
    const sel = new Set(this.store.sel.parts);
    for (const [id, d] of this.drawn) d.g.classList.toggle('sel', sel.has(id));
    for (const g of this.wiresLayer.querySelectorAll<SVGGElement>('[data-wire]')) {
      const on = this.store.sel.wires.includes(g.dataset.wire!);
      if (on !== g.classList.contains('sel')) { this.renderWires(this.store.doc); break; }
    }
  }

  // ---------------------------------------------------------------- canvas interaction
  private bindCanvas() {
    const svg = this.svg;
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    svg.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener('pointermove', (e) => this.onMove(e));
    svg.addEventListener('pointerdown', (e) => this.onDown(e));
    svg.addEventListener('dblclick', (e) => this.onDbl(e));
    svg.addEventListener('pointerover', (e) => this.onHover(e));
    svg.addEventListener('pointerleave', () => { this.els.tip.hidden = true; this.clearHighlight(); });
  }

  /** Pin under a screen point, even when a wire end lies on top of it. */
  private pinUnder(cx: number, cy: number) {
    for (const el of document.elementsFromPoint(cx, cy)) { if (el.classList.contains('cx-pin')) return this.pinAt(el); if (el === this.svg) break; }
    return null;
  }
  private pinAt(target: EventTarget | null): { part: CPart; pinId: string; at: Pt } | null {
    const el = (target as Element | null)?.closest?.('.cx-pin');
    const pg = el?.closest('[data-part]') as SVGGElement | null;
    if (!el || !pg) return null;
    const part = this.store.doc.parts.find((p) => p.id === pg.dataset.part);
    if (!part) return null;
    const pinId = (el as SVGElement).dataset.pin!;
    const at = partPins(part).find((x) => x.pin.id === pinId)?.at;
    return at ? { part, pinId, at } : null;
  }

  /** All terminal points (pins + holes) for snapping wire ends. */
  private snapToPin(p: Pt): Pt {
    const q: Pt = [SNAP(p[0]), SNAP(p[1])];
    return q;
  }

  private onHover(e: PointerEvent) {
    const pin = this.pinAt(e.target);
    this.clearHighlight();
    if (!pin) { this.els.tip.hidden = true; return; }
    const name = CATALOG[pin.part.type].pins.find((x) => x.id === pin.pinId)?.name ?? pin.pinId;
    this.els.tip.textContent = pinLabel(name);
    this.els.tip.hidden = false;
    const r = this.svg.getBoundingClientRect();
    this.els.tip.style.left = `${e.clientX - r.left + 12}px`;
    this.els.tip.style.top = `${e.clientY - r.top - 26}px`;
    if (isBreadboard(pin.part)) {
      const g = this.drawn.get(pin.part.id)!.g;
      for (const id of stripOf(pin.part, pin.pinId)) g.querySelector(`[data-pin="${id}"]`)?.classList.add('hl');
    } else (e.target as Element).classList.add('hl');
  }
  private clearHighlight() { this.svg.querySelectorAll('.hl').forEach((x) => x.classList.remove('hl')); }

  private onDown(e: PointerEvent) {
    this.svg.focus();
    const w = this.toWorld(e.clientX, e.clientY);
    this.mouseWorld = w;
    if (e.button === 1 || e.button === 2 || this.spaceDown) { this.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, tx: this.view.tx, ty: this.view.ty }; return; }
    if (this.placing) { this.placeAt(this.placing, w); return; }
    const onEnd = !!(e.target as Element).closest?.('.cx-wend');
    const pin = onEnd && !this.wiring ? null : this.pinUnder(e.clientX, e.clientY);
    if (this.wiring) {
      if (pin) this.finishWire(pin.at);
      else { this.wiring.bends.push([SNAP(w[0]), SNAP(w[1])]); this.renderWires(this.store.doc); }
      return;
    }
    const wireEl = (e.target as Element).closest?.('[data-wire]') as SVGGElement | null;
    const endEl = (e.target as Element).closest?.('.cx-wend') as SVGElement | null;
    const partEl = (e.target as Element).closest?.('[data-part]') as SVGGElement | null;
    if (this.running) {
      if (partEl) this.simInteract(partEl.dataset.part!, true, e);
      return;
    }
    if (endEl && wireEl) {
      const end = endEl.dataset.end!;
      this.drag = { kind: 'wireEnd', wire: wireEl.dataset.wire!, end: end === 'a' || end === 'b' ? end : Number(end), moved: false };
      return;
    }
    if (pin) {
      this.wiring = { from: pin.at, bends: [], drag: true, moved: false, sx: e.clientX, sy: e.clientY };
      this.renderDoc();
      return;
    }
    if (wireEl) {
      const id = wireEl.dataset.wire!;
      this.store.select(e.shiftKey ? { parts: this.store.sel.parts, wires: [...this.store.sel.wires, id] } : { parts: [], wires: [id] });
      return;
    }
    if (partEl) {
      const id = partEl.dataset.part!;
      let sel = this.store.sel.parts;
      if (e.shiftKey) sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
      else if (!sel.includes(id)) sel = [id];
      this.store.select({ parts: sel, wires: e.shiftKey ? this.store.sel.wires : [] });
      if (sel.includes(id)) this.beginPartDrag(sel, w);
      return;
    }
    this.store.select({ parts: [], wires: [] });
    this.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, tx: this.view.tx, ty: this.view.ty };
  }

  private beginPartDrag(ids: string[], start: Pt) {
    const doc = this.store.doc;
    const moving = new Set(ids);
    // A breadboard carries the parts plugged into it.
    for (const id of ids) {
      const bb = doc.parts.find((p) => p.id === id);
      if (!bb || !isBreadboard(bb)) continue;
      const holes = new Set(partPins(bb).map((x) => ptKey(x.at)));
      for (const p of doc.parts) if (!isBreadboard(p) && partPins(p).every((x) => holes.has(ptKey(x.at)))) moving.add(p.id);
    }
    const pts = new Set<string>();
    for (const p of doc.parts) if (moving.has(p.id)) for (const x of partPins(p)) pts.add(ptKey(x.at));
    const ends: { wire: string; end: 'a' | 'b' }[] = [];
    for (const wv of doc.wires) { if (pts.has(ptKey(wv.a))) ends.push({ wire: wv.id, end: 'a' }); if (pts.has(ptKey(wv.b))) ends.push({ wire: wv.id, end: 'b' }); }
    this.drag = { kind: 'parts', ids: [...moving], start, dx: 0, dy: 0, ends, moved: false };
  }

  private onMove(e: PointerEvent) {
    const w = this.toWorld(e.clientX, e.clientY);
    this.mouseWorld = w;
    if (this.placing && this.ghost) { this.ghost.setAttribute('transform', `translate(${SNAP(w[0])},${SNAP(w[1])})`); return; }
    if (this.wiring) { if (Math.hypot(e.clientX - this.wiring.sx, e.clientY - this.wiring.sy) > 4) this.wiring.moved = true; this.renderWires(this.store.doc); return; }
    const d = this.drag;
    if (!d) return;
    if (d.kind === 'pan') { this.view.tx = d.tx + e.clientX - d.sx; this.view.ty = d.ty + e.clientY - d.sy; this.applyView(); return; }
    if (d.kind === 'parts') {
      const dx = SNAP(w[0] - d.start[0]), dy = SNAP(w[1] - d.start[1]);
      if (dx === d.dx && dy === d.dy) return;
      d.dx = dx; d.dy = dy; d.moved = true;
      const doc = this.store.doc;
      for (const id of d.ids) { const p = doc.parts.find((x) => x.id === id)!; this.drawn.get(id)?.g.setAttribute('transform', `translate(${p.x + dx},${p.y + dy}) rotate(${p.rot})`); }
      this.renderWires(this.movedDoc(d));
      return;
    }
    if (d.kind === 'wireEnd') {
      d.moved = true;
      const q: Pt = [SNAP(w[0]), SNAP(w[1])];
      this.renderWires(this.withWireEnd(this.store.doc, d.wire, d.end, q));
    }
  }

  private movedDoc(d: Extract<DragState, { kind: 'parts' }>): CircuitDoc {
    const doc = this.store.doc;
    const ids = new Set(d.ids);
    const ends = new Map<string, Set<string>>();
    for (const x of d.ends) ends.set(x.wire, new Set([...(ends.get(x.wire) ?? []), x.end]));
    return {
      ...doc,
      parts: doc.parts.map((p) => (ids.has(p.id) ? { ...p, x: p.x + d.dx, y: p.y + d.dy } : p)),
      wires: doc.wires.map((w) => {
        const e = ends.get(w.id);
        if (!e) return w;
        const both = e.has('a') && e.has('b');
        return { ...w, a: e.has('a') ? [w.a[0] + d.dx, w.a[1] + d.dy] : w.a, b: e.has('b') ? [w.b[0] + d.dx, w.b[1] + d.dy] : w.b, bends: both ? w.bends.map((q) => [q[0] + d.dx, q[1] + d.dy] as Pt) : w.bends };
      }),
    };
  }
  private withWireEnd(doc: CircuitDoc, id: string, end: 'a' | 'b' | number, q: Pt): CircuitDoc {
    return { ...doc, wires: doc.wires.map((w) => (w.id !== id ? w : typeof end === 'number' ? { ...w, bends: w.bends.map((b, i) => (i === end ? q : b)) } : { ...w, [end]: q })) };
  }

  private onUp(e: PointerEvent) {
    if (this.wiring && this.wiring.drag) {
      const pin = this.pinUnder(e.clientX, e.clientY);
      if (pin && !samePt(pin.at, this.wiring.from)) { this.finishWire(pin.at); return; }
      if (!pin && this.wiring.moved && (e.target as Element)?.closest?.('.cx-svg')) { const w = this.toWorld(e.clientX, e.clientY); this.finishWire([SNAP(w[0]), SNAP(w[1])]); return; }
      this.wiring.drag = false; // click mode: wait for the next click
      this.renderDoc();
      return;
    }
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === 'press') { this.simInteract(d.id, false, e); return; }
    if (d.kind === 'parts' && d.moved) { const next = this.movedDoc(d); this.store.run(ct('position'), () => next); return; }
    if (d.kind === 'parts') return;
    if (d.kind === 'wireEnd' && d.moved) {
      const w = this.toWorld(e.clientX, e.clientY);
      const pin = this.pinUnder(e.clientX, e.clientY);
      const q: Pt = pin ? pin.at : [SNAP(w[0]), SNAP(w[1])];
      const wire = this.store.doc.wires.find((x) => x.id === d.wire)!;
      const other = d.end === 'a' ? wire.b : d.end === 'b' ? wire.a : null;
      if (other && samePt(other, q)) { this.renderWires(this.store.doc); return; }
      this.store.run(ct('wireColor'), (doc) => this.withWireEnd(doc, d.wire, d.end, q));
    }
  }

  private onDbl(e: MouseEvent) {
    if (this.running) return;
    const wireEl = (e.target as Element).closest?.('[data-wire]') as SVGGElement | null;
    if (!wireEl) return;
    const id = wireEl.dataset.wire!;
    const w = this.toWorld(e.clientX, e.clientY);
    const q: Pt = [SNAP(w[0]), SNAP(w[1])];
    this.store.run('bend', (doc) => ({ ...doc, wires: doc.wires.map((x) => {
      if (x.id !== id) return x;
      const pts = [x.a, ...x.bends, x.b];
      let best = 0, bd = Infinity;
      for (let i = 0; i < pts.length - 1; i++) { const m: Pt = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; const dd = Math.hypot(m[0] - q[0], m[1] - q[1]); if (dd < bd) { bd = dd; best = i; } }
      const bends = [...x.bends]; bends.splice(best, 0, q);
      return { ...x, bends };
    }) }), { sel: { parts: [], wires: [id] } });
  }

  private finishWire(to: Pt) {
    const wv = this.wiring!;
    this.wiring = null;
    if (samePt(to, wv.from) && !wv.bends.length) { this.renderDoc(); return; }
    const w: CWire = { id: newId('w'), a: wv.from, b: to, bends: wv.bends, color: this.autoColor(wv.from, to) };
    this.store.run(ct('wireColor'), (d) => ({ ...d, wires: [...d.wires, w] }), { sel: { parts: [], wires: [w.id] } });
    this.renderDoc();
  }
  /** Red for 5 V / +, black for GND / −, otherwise cycle through the remaining colours. */
  private autoColor(a: Pt, b: Pt): number {
    for (const p of this.store.doc.parts) for (const x of partPins(p)) {
      if (!samePt(x.at, a) && !samePt(x.at, b)) continue;
      const id = x.pin.id;
      if (/^(GND|neg|com|tn|bn|gnd)/.test(id)) return 0;
      if (/^(5V|pos|tp|bp|VIN)$/.test(id) || /^(tp|bp)\d+$/.test(id)) return 1;
    }
    return [2, 4, 5, 3, 6, 7][this.store.doc.wires.length % 6];
  }

  // ---------------------------------------------------------------- editing commands
  private guard(): boolean { if (this.running) { this.toast(ct('lockedSim')); return false; } return true; }
  startPlacing(t: PartType) {
    if (!this.guard()) return;
    this.cancelModes();
    this.placing = t;
    const g = drawPart({ id: 'ghost', type: t, x: 0, y: 0, rot: 0, props: { ...CATALOG[t].defaults } }).g;
    g.setAttribute('opacity', '0.55');
    g.setAttribute('pointer-events', 'none');
    this.ghost = g;
    this.overlay.append(g);
    this.svg.classList.add('placing');
    this.renderDoc();
  }
  placeAt(t: PartType, w: Pt) {
    if (!this.guard()) return;
    const props: CPart['props'] = { ...CATALOG[t].defaults };
    if (t === 'ev1') props.code = sketches().blink;
    const p: CPart = { id: newId('p'), type: t, x: SNAP(w[0]), y: SNAP(w[1]), rot: 0, props };
    this.cancelModes();
    this.store.run(partName(t), (d) => ({ ...d, parts: [...d.parts, p] }), { sel: { parts: [p.id], wires: [] } });
  }
  private cancelModes() {
    this.placing = null;
    this.ghost?.remove(); this.ghost = null;
    this.svg.classList.remove('placing');
    if (this.wiring) { this.wiring = null; this.renderDoc(); }
  }
  rotateSel() {
    if (!this.guard()) return;
    const ids = new Set(this.store.sel.parts);
    if (!ids.size) return;
    this.store.run(ct('rotate'), (d) => ({ ...d, parts: d.parts.map((p) => (ids.has(p.id) ? { ...p, rot: (((p.rot + 90) % 360) as Rot) } : p)) }));
  }
  deleteSel() {
    if (!this.guard()) return;
    const ids = new Set(this.store.sel.parts), wids = new Set(this.store.sel.wires);
    if (!ids.size && !wids.size) return;
    const doc = this.store.doc;
    const pts = new Set<string>();
    for (const p of doc.parts) if (ids.has(p.id) && !isBreadboard(p)) for (const x of partPins(p)) pts.add(ptKey(x.at));
    // Wires of a deleted component go with it (unless the end is also on a breadboard hole that stays).
    const holes = new Set<string>();
    for (const p of doc.parts) if (!ids.has(p.id) && isBreadboard(p)) for (const x of partPins(p)) holes.add(ptKey(x.at));
    for (const w of doc.wires) for (const e of [w.a, w.b]) if (pts.has(ptKey(e)) && !holes.has(ptKey(e))) wids.add(w.id);
    this.store.run(ct('delete'), (d) => ({ ...d, parts: d.parts.filter((p) => !ids.has(p.id)), wires: d.wires.filter((w) => !wids.has(w.id)) }), { sel: { parts: [], wires: [] } });
  }
  duplicateSel() {
    if (!this.guard()) return;
    const ids = new Set(this.store.sel.parts);
    if (!ids.size) return;
    const copies = this.store.doc.parts.filter((p) => ids.has(p.id)).map((p) => ({ ...p, id: newId('p'), x: p.x + 2, y: p.y + 2, props: { ...p.props } }));
    this.store.run(ct('duplicate'), (d) => ({ ...d, parts: [...d.parts, ...copies] }), { sel: { parts: copies.map((c) => c.id), wires: [] } });
  }
  newCircuit() {
    if (!this.guard()) return;
    this.exitAllSheets();
    if (this.store.doc.parts.length && !window.confirm(ct('confirmNew'))) return;
    this.store.run(ct('newCircuit'), () => ({ v: 1, parts: [], wires: [] }), { sel: { parts: [], wires: [] } });
    this.fit();
  }
  // ---------------------------------------------------------------- tutorials
  private tut: { t: Tutorial; step: number; mem: Record<string, boolean>; done: boolean } | null = null;
  /** Load a tutorial circuit (it replaces the document; Ctrl+Z brings the previous one back) and show its steps. */
  openTutorial(id: string) {
    if (!this.guard()) return;
    const t = TUTORIALS.find((x) => x.id === id);
    if (!t) return;
    this.exitAllSheets();
    const doc = t.build();
    const had = this.store.doc.parts.length > 0;
    this.store.run(tutorialText(t.title), () => doc, { sel: { parts: [], wires: [] } });
    this.tut = { t, step: 0, mem: {}, done: false };
    this.renderTutorial();
    this.fit();
    if (had) this.toast(ct('tutReplaced'));
  }
  private renderTutorial() {
    const box = this.els.tut;
    const st = this.tut;
    box.hidden = !st;
    if (!st) { box.replaceChildren(); return; }
    const steps = tutorialSteps(st.t);
    const go = (d: number) => { st.step = Math.max(0, Math.min(steps.length - 1, st.step + d)); this.renderTutorial(); };
    box.dataset.tutorial = st.t.id;
    box.replaceChildren(
      h('div', { class: 'cx-row cx-tut-head' }, h('h3', {}, tutorialText(st.t.title)),
        h('button', { class: 'cx-btn', 'data-testid': 'tutorial-close', 'aria-label': ct('close'), onclick: () => { this.tut = null; this.renderTutorial(); } }, '✕')),
      h('p', { class: `cx-tut-goal ${st.done ? 'done' : ''}`, 'data-testid': 'tutorial-goal', 'data-done': st.done ? '1' : '' }, `${st.done ? '✓' : '◎'} ${ct('tutGoal')}: ${tutorialText(st.t.goal)}`),
      h('ol', { class: 'cx-tut-steps' }, ...steps.map((txt, i) => h('li', { class: i === st.step ? 'on' : i < st.step ? 'past' : '', 'data-testid': `tutorial-step-${i + 1}`, 'aria-current': i === st.step ? 'step' : undefined }, txt))),
      h('div', { class: 'cx-row' },
        h('button', { class: 'cx-btn', 'data-testid': 'tutorial-prev', disabled: st.step === 0, onclick: () => go(-1) }, `◀ ${ct('tutPrev')}`),
        h('span', { class: 'cx-muted cx-small', 'data-testid': 'tutorial-count' }, ct('tutStepOf', String(st.step + 1), String(steps.length))),
        h('button', { class: 'cx-btn', 'data-testid': 'tutorial-next', disabled: st.step === steps.length - 1, onclick: () => go(1) }, `${ct('tutNext')} ▶`)));
  }
  private checkTutorial(v: FrameView) {
    const st = this.tut;
    if (!st || st.done) return;
    const serial = [...this.serialBy.values()].map((l) => l.join('\n')).join('\n');
    if (st.t.check({ doc: this.store.doc, parts: v.parts, serial }, st.mem)) { st.done = true; this.renderTutorial(); this.toast(ct('tutDone')); }
  }
  insertExample(id: string) {
    if (!this.guard()) return;
    const ex = EXAMPLES.find((x) => x.id === id);
    if (!ex) return;
    this.exitAllSheets();
    const doc = ex.build();
    let dx = 0;
    if (this.store.doc.parts.length) dx = Math.ceil(Math.max(...this.store.doc.parts.map((p) => partBox(p)[2]))) + 6 - Math.floor(Math.min(...doc.parts.map((p) => partBox(p)[0])));
    const parts = doc.parts.map((p) => ({ ...p, x: p.x + dx }));
    const wires = doc.wires.map((w) => ({ ...w, a: [w.a[0] + dx, w.a[1]] as Pt, b: [w.b[0] + dx, w.b[1]] as Pt, bends: w.bends.map((q) => [q[0] + dx, q[1]] as Pt) }));
    // An example with a board keeps it only on an empty canvas; otherwise its footprints join the current board.
    const pcb = doc.pcb && !this.store.doc.parts.length ? doc.pcb : this.store.doc.pcb;
    const subckts = mergeDefs(this.store.doc.subckts, doc.subckts);
    this.store.run(ct(ex.name), (d) => ({ ...d, parts: [...d.parts, ...parts], wires: [...d.wires, ...wires], ...(pcb ? { pcb } : {}), ...(subckts ? { subckts } : {}) }), { sel: { parts: [], wires: [] } });
    if (doc.pcb) void this.setView('pcb');
    this.fit();
  }
  private setProp(id: string, key: string, v: string | number | boolean, label: string, merge = false) {
    this.store.run(label, (d) => ({ ...d, parts: d.parts.map((p) => (p.id === id ? { ...p, props: { ...p.props, [key]: v } } : p)) }), { merge });
  }
  private setWireColor(c: number) {
    const ids = new Set(this.store.sel.wires);
    if (!ids.size) return;
    this.store.run(ct('wireColor'), (d) => ({ ...d, wires: d.wires.map((w) => (ids.has(w.id) ? { ...w, color: c } : w)) }));
  }
  undo() { if (!this.guard()) return; const l = this.store.undo(); if (l) this.toast(`${ct('undo')}: ${l}`); }
  redo() { if (!this.guard()) return; const l = this.store.redo(); if (l) this.toast(`${ct('redo')}: ${l}`); }

  // ---------------------------------------------------------------- board program
  board(): CPart | undefined { const sel = this.store.doc.parts.find((p) => p.type === 'ev1' && this.store.sel.parts.includes(p.id)); return sel ?? this.store.doc.parts.find((p) => p.type === 'ev1'); }
  private setBoardProps(props: Record<string, string>, label: string) {
    const b = this.board();
    if (!b) { this.toast(ct('noBoard')); return; }
    if (!this.guard()) return;
    this.store.run(label, (d) => ({ ...d, parts: d.parts.map((p) => (p.id === b.id ? { ...p, props: { ...p.props, ...props } } : p)) }));
  }
  private editMode(b = this.board()): 'blocks' | 'blocksText' | 'text' {
    const m = b?.props.editMode;
    return m === 'blocks' || m === 'blocksText' ? m : 'text';
  }
  private blocksEd: import('./blocks').BlocksEditor | null = null;
  private blocksMod: typeof import('./blocks') | null = null;
  private blocksJson = '';
  private async loadBlocks() {
    if (!this.blocksMod) this.blocksMod = await import('./blocks');
    if (!this.blocksEd) {
      this.blocksEd = this.blocksMod.createBlocksEditor(this.els.blocks, (state, code) => {
        const b = this.board();
        if (!b || this.editMode(b) === 'text') return;
        const json = JSON.stringify(state);
        if (json === this.blocksJson && code === b.props.code) return;
        this.blocksJson = json;
        this.store.run(ct('modeBlocks'), (d) => ({ ...d, parts: d.parts.map((p) => (p.id === b.id ? { ...p, props: { ...p.props, blocks: this.blocksJson, code } } : p)) }), { merge: true });
      });
      new ResizeObserver(() => this.blocksEd?.resize()).observe(this.els.blocks);
    }
    return this.blocksMod;
  }
  async setEditMode(m: 'blocks' | 'blocksText' | 'text') {
    const b = this.board();
    if (!b) { this.toast(ct('noBoard')); return; }
    if (!this.guard()) return;
    const cur = this.editMode(b);
    if (cur === m) return;
    if (m === 'text') {
      if (!window.confirm(ct('confirmToText'))) return;
      this.setBoardProps({ editMode: 'text' }, ct('modeText'));
      return;
    }
    if (cur === 'text' && !window.confirm(ct('confirmToBlocks'))) return;
    const mod = await this.loadBlocks();
    const state = typeof b.props.blocks === 'string' && b.props.blocks ? JSON.parse(b.props.blocks) : mod.defaultBlocks();
    const json = JSON.stringify(state);
    this.blocksJson = '';
    this.setBoardProps({ editMode: m, blocks: json, code: mod.generateFromState(state), program: 'code' }, ct(m === 'blocks' ? 'modeBlocks' : 'modeBlocksText'));
  }
  private syncBlocks() {
    const b = this.board();
    const m = b ? this.editMode(b) : 'text';
    for (const btn of this.els.modes.querySelectorAll<HTMLButtonElement>('button')) { const on = btn.dataset.mode === m; btn.classList.toggle('on', on); btn.setAttribute('aria-checked', String(on)); btn.disabled = !b || this.running; }
    this.els.blocks.hidden = m === 'text' || !this.codeOpen;
    this.els.editorHost.hidden = m === 'blocks';
    this.el.dataset.editMode = m;
    if (m === 'text' || !b || !this.codeOpen) return;
    const json = String(b.props.blocks ?? '');
    void this.loadBlocks().then(() => {
      if (json && json !== this.blocksJson) { this.blocksJson = json; this.blocksEd!.load(JSON.parse(json)); }
      this.blocksEd!.setReadOnly(this.running);
      this.blocksEd!.resize();
    });
  }
  private onCodeTyped(text: string) {
    // Breakpoint marks move with the edited lines: keep the board's list in step.
    const cb = this.board();
    if (cb) { const prev = this.bpsBy.get(cb.id) ?? []; this.bpsBy.set(cb.id, this.code.breakpoints().map((x, i) => ({ line: x.line, cond: x.cond || prev[i]?.cond }))); }
    if (this.editMode() !== 'text') return;
    clearTimeout(this.codeTimer);
    this.codeTimer = window.setTimeout(() => {
      const b = this.board();
      if (!b || b.props.code === text) return;
      this.store.run(ct('code'), (d) => ({ ...d, parts: d.parts.map((p) => (p.id === b.id ? { ...p, props: { ...p.props, code: text } } : p)) }), { merge: true });
    }, 250);
  }
  private flushCode() {
    if (!this.codeTimer) return;
    clearTimeout(this.codeTimer);
    this.codeTimer = 0;
    const b = this.board();
    if (b && b.props.code !== this.code.text && this.codeOpen) this.store.run(ct('code'), (d) => ({ ...d, parts: d.parts.map((p) => (p.id === b.id ? { ...p, props: { ...p.props, code: this.code.text } } : p)) }), { merge: true });
  }
  private syncCode() {
    const b = this.board();
    this.code.setText(b ? String(b.props.code ?? '') : '');
    this.code.setBreakpoints((b ? this.bpsBy.get(b.id) ?? [] : []).map((x) => ({ line: x.line, cond: x.cond ?? '' })));
    this.code.setReadOnly(!b || this.running || this.editMode(b) !== 'text');
    this.renderDebug(true);
    this.syncBlocks();
    const hex = b?.props.program === 'hex';
    this.els.progInfo.textContent = !b ? ct('noBoard') : hex ? `${ct('program')}: ${ct('programHex')} (${String(b.props.hexName ?? '.hex')})` : `${ct('program')}: ${ct('programCode')}`;
    this.els.progInfo.dataset.mode = hex ? 'hex' : 'code';
  }
  toggleCode(force?: boolean) {
    this.codeOpen = force ?? !this.codeOpen;
    this.els.code.hidden = !this.codeOpen;
    this.el.classList.toggle('code-open', this.codeOpen);
    this.syncCode();
  }

  // ---------------------------------------------------------------- simulation
  toggleSim() { if (this.running) this.stopSim(); else this.startSim(); }
  startSim(debug = false) {
    this.flushCode();
    this.exitAllSheets();
    this.cancelModes();
    const eng = new SimEngine(this.store.doc);
    this.serialBy.clear();
    this.plotters.clear();
    eng.onSerial = (id, t) => this.appendSerial(id, t);
    eng.onError = (e) => { this.errors = [e]; this.renderConsole(); this.stopSim(); };
    const errs = eng.start({ debug });
    const fatal = errs.filter((x) => x.kind !== 'extraBoard');
    this.errors = errs;
    this.renderConsole();
    if (fatal.length) {
      this.toggleCode(true);
      this.showTab('console');
      this.toast(ct('compileFailed'));
      const first = fatal[0];
      if (first.line) this.code.markError(first.line);
      return;
    }
    this.code.markError(null);
    this.engine = eng;
    this.debugging = debug;
    this.pushBreakpoints();
    if (debug) this.toggleCode(true);
    this.el.classList.add('running');
    this.el.classList.toggle('debugging', debug);
    this.els.debug.textContent = debug ? `■ ${ct('stop')}` : `⏯ ${ct('debug')}`;
    this.els.start.textContent = `■ ${ct('stop')}`;
    this.els.start.classList.add('stop');
    this.code.setReadOnly(true);
    this.lastT = performance.now();
    this.lastView = eng.frame(0);
    this.paintSim(this.lastView);
    this.renderSerial();
    const tick = (t: number) => {
      if (!this.engine) return;
      const dt = t - this.lastT;
      this.lastT = t;
      this.lastView = this.engine.frame(dt);
      this.paintSim(this.lastView);
      if (this.debugging) this.renderDebug();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    this.renderInspector();
    this.renderStatus();
    this.renderDebug(true);
  }
  stopSim() {
    cancelAnimationFrame(this.raf);
    this.engine = null;
    this.lastView = null;
    this.debugging = false;
    this.bpErrors.clear();
    this.el.classList.remove('running', 'debugging');
    if (this.els.debug) this.els.debug.textContent = `⏯ ${ct('debug')}`;
    this.code.markDebugLine(null);
    this.renderDebug(true);
    this.els.start.textContent = `▶ ${ct('start')}`;
    this.els.start.classList.remove('stop');
    for (const [, d] of this.drawn) d.update(undefined, false);
    this.v3d?.applyFrame(null);
    this.els.time.textContent = fmtTime(0);
    this.els.time.dataset.us = '0';
    this.overlay.replaceChildren();
    if (this.ghost) this.overlay.append(this.ghost);
    this.renderWires(this.store.doc);
    this.updateAudio();
    this.syncCode();
    this.renderInspector();
    this.renderStatus();
  }
  private simInteract(id: string, down: boolean, e: PointerEvent) {
    if (id.includes(':') && this.engine) { this.engine.press(id, down); return; } // keypad key released
    const p = this.store.doc.parts.find((x) => x.id === id);
    if (!p || !this.engine) return;
    const target = e.target instanceof Element ? e.target : null;
    if (p.type === 'keypad') {
      const key = target?.closest<SVGElement>('[data-key]')?.dataset.key;
      if (key && down) { const kid = `${id}:${key}`; this.engine.press(kid, true); this.drag = { kind: 'press', id: kid }; e.preventDefault(); }
      else if (down) this.store.select({ parts: [id], wires: [] });
    } else if (p.type === 'dip_switch' && down) {
      const sw = Number(target?.closest<SVGElement>('[data-sw]')?.dataset.sw ?? 0);
      if (sw) { const cur = Number(this.engine.live.get(id)?.sw ?? p.props.sw ?? 0); this.engine.setLive(id, 'sw', cur ^ (1 << (sw - 1))); }
      else this.store.select({ parts: [id], wires: [] });
    } else if ((p.type === 'tilt' || p.type === 'pir') && down) {
      const key = p.type === 'tilt' ? 'tilted' : 'motion';
      this.engine.setLive(id, key, Number(this.engine.live.get(id)?.[key] ?? p.props[key] ?? 0) ? 0 : 1);
      this.renderInspector();
    } else if (p.type === 'button') {
      this.engine.press(id, down);
      if (down) this.drag = { kind: 'press', id };
      e.preventDefault();
    } else if (p.type === 'switch_slide' && down) {
      const cur = this.engine.live.get(id)?.pos ?? p.props.pos ?? 'l';
      this.engine.setLive(id, 'pos', cur === 'r' ? 'l' : 'r');
      const knob = this.drawn.get(id)?.g.querySelector('rect.cx-toggle:last-of-type');
      knob?.setAttribute('x', cur === 'r' ? '-0.15' : '1.15');
    } else if (down) {
      this.store.select({ parts: [id], wires: [] });
    }
  }

  private paintSim(v: FrameView) {
    const doc = this.store.doc;
    const pinOver = new Set(v.alerts.filter((a) => a.kind === 'pinOver').map((a) => a.partId));
    for (const p of doc.parts) {
      const d = this.drawn.get(p.id);
      if (!d) continue;
      if (p.type === 'ev1') d.update({ volts: v.result.pinVoltage(p.id, 'D13') / 5, over: pinOver.has(p.id), tx: performance.now() - this.lastSerialAt < 120 }, true);
      else d.update(v.parts.get(p.id), true);
      if (p.type === 'pot') d.setPos?.(Number(this.engine?.live.get(p.id)?.pos ?? p.props.pos ?? 0.5));
    }
    this.renderAlerts(v.alerts);
    this.checkTutorial(v);
    this.v3d?.applyFrame(v, { boardTx: performance.now() - this.lastSerialAt < 120, live: this.engine?.live });
    this.els.time.textContent = fmtTime(v.timeUs);
    this.els.time.dataset.us = String(Math.round(v.timeUs));
    this.els.status.dataset.realtime = v.realtime.toFixed(2);
    this.updateAudio(v);
    const b = this.board();
    if (b && this.engine) this.els.serialState.textContent = this.engine.serialOpen(b.id) ? '' : ct('serialClosed');
    const ids = this.engine?.boardIds ?? [];
    this.els.serialBoard.hidden = ids.length < 2;
    if (b && ids.length > 1) {
      const t = `${ct('monitorOf')}: EV-1 #${ids.indexOf(b.id) + 1}`;
      if (this.els.serialBoard.textContent !== t) { this.els.serialBoard.textContent = t; this.renderSerial(); }
    }
    this.renderStatusSim(v);
    if (this.instrPaint && performance.now() - this.instrAt > 100) { this.instrAt = performance.now(); this.instrPaint(v); }
  }

  private alertKey = '';
  private renderAlerts(alerts: Alert[]) {
    const key = alerts.map((a) => `${a.kind}:${a.partId}:${a.pins?.join('.')}`).join('|');
    if (key === this.alertKey) return;
    this.alertKey = key;
    this.overlay.replaceChildren();
    if (this.ghost) this.overlay.append(this.ghost);
    const shorts = new Set<string>();
    const doc = this.store.doc;
    const byPart = new Map<string, Alert[]>();
    // Parts inside a subcircuit (ids `instance/part`) are shown on their instance (1.8.0).
    for (const a of alerts) { const id = outerId(a.partId); byPart.set(id, [...(byPart.get(id) ?? []), a]); for (const w of a.wires ?? []) shorts.add(w); }
    for (const [id, list] of byPart) {
      const part = doc.parts.find((p) => p.id === id);
      const wire = doc.wires.find((w) => w.id === id);
      let x: number, y: number;
      if (part) { const bb = partBox(part); x = bb[2] + 0.2; y = bb[1] - 0.2; } else if (wire) { x = wire.b[0] + 0.5; y = wire.b[1] - 0.5; } else continue;
      const danger = list.some((a) => a.kind === 'short' || a.kind === 'ledDamaged');
      const msg = list.map((a) => this.alertText(a)).join('\n');
      const g = s('g', { class: `cx-alert ${danger ? 'danger' : 'warn'}`, 'data-alert': list.map((a) => a.kind).join(' '), 'data-for': id, transform: `translate(${x},${y})`, role: 'button', tabindex: 0, 'aria-label': msg },
        s('circle', { r: 0.7, fill: danger ? C.simDanger : C.simWarn }), s('text', { y: 0.32, 'font-size': 0.95, 'text-anchor': 'middle', fill: C.onPrimary, 'font-weight': 700, 'pointer-events': 'none' }, danger ? '✕' : '!'),
        s('title', {}, msg));
      g.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.toast(msg, 6000); });
      // Mark loose terminals.
      for (const a of list) if (a.kind === 'unconnected' && part) for (const pid of a.pins ?? []) {
        const at = partPins(part).find((q) => q.pin.id === pid)?.at;
        if (at) this.overlay.append(s('circle', { cx: at[0], cy: at[1], r: 0.42, fill: 'none', stroke: C.simDisconnected, 'stroke-width': 0.1, 'stroke-dasharray': '0.2 0.12', 'pointer-events': 'none', class: 'cx-loose' }));
      }
      this.overlay.append(g);
    }
    this.renderWires(doc, shorts);
    this.els.alertCount = this.els.alertCount ?? h('span');
  }
  alertText(a: Alert): string {
    const lang = getLang();
    const name = (id: string) => { const p = this.store.doc.parts.find((x) => x.id === id); return p ? partName(p.type) : ''; };
    const pinNames = (a.pins ?? []).map((pid) => { const p = this.store.doc.parts.find((x) => x.id === a.partId); return p ? pinLabel(CATALOG[p.type].pins.find((q) => q.id === pid)?.name ?? pid) : pid; }).join(', ');
    switch (a.kind) {
      case 'short': return ct('a_short');
      case 'unconnected': return `${name(a.partId)}: ${ct('a_unconnected', pinNames)}`;
      case 'wireOpen': return ct('a_wireOpen');
      case 'ledOver': return ct('a_ledOver', formatSi(a.value ?? 0, 'A', lang));
      case 'ledDamaged': return ct('a_ledDamaged', formatSi(a.value ?? 0, 'A', lang));
      case 'polarity': return ct('a_polarity');
      case 'pinOver': return ct('a_pinOver', pinNames, formatSi(a.value ?? 0, 'A', lang));
      case 'floating': return ct('a_floating', pinNames);
      case 'ohmPowered': return ct('a_ohmPowered');
      case 'capReverse': return `${name(a.partId)}: ${ct('a_capReverse', formatSi(a.value ?? 0, 'V', lang))}`;
      case 'overCurrent': return `${name(a.partId)}: ${ct('a_overCurrent', formatSi(a.value ?? 0, 'A', lang), formatSi(a.limit ?? 0, 'A', lang))}`;
      case 'overPower': return `${name(a.partId)}: ${ct('a_overPower', formatSi(a.value ?? 0, 'W', lang), wattsLabel(a.limit ?? 0))}`;
      case 'overVoltage': return `${name(a.partId)}: ${ct('a_overVoltage', formatSi(a.value ?? 0, 'V', lang), formatValue(a.limit ?? 0, 'V', lang))}`;
      default: return a.kind;
    }
  }

  private updateAudio(v?: FrameView) {
    let f = 0;
    if (v && !this.muted) for (const p of this.store.doc.parts) if (p.type === 'piezo') f = Math.max(f, v.parts.get(p.id)?.freq ?? 0);
    if (!f) { if (this.audio) this.audio.gain.gain.value = 0; return; }
    try {
      if (!this.audio) {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = 'square'; gain.gain.value = 0; osc.connect(gain).connect(ctx.destination); osc.start();
        this.audio = { ctx, osc, gain };
      }
      this.audio.osc.frequency.value = f;
      this.audio.gain.gain.value = 0.04;
    } catch { /* audio not available */ }
  }

  // ---------------------------------------------------------------- serial & console
  private lastSerialAt = -1e9;
  private appendSerial(id: string, t: string) {
    this.lastSerialAt = performance.now();
    this.plotterOf(id).feed(t);
    let lines = this.serialBy.get(id);
    if (!lines) { lines = ['']; this.serialBy.set(id, lines); }
    for (const ch of t) {
      if (ch === '\r') continue;
      if (ch === '\n') { lines.push(''); if (lines.length > 1001) lines.shift(); }
      else lines[lines.length - 1] += ch;
    }
    this.renderSerial();
  }
  private serialRaf = 0;
  private renderSerial() {
    if (this.serialRaf) return;
    this.serialRaf = requestAnimationFrame(() => {
      this.serialRaf = 0;
      const out = this.els.serialOut;
      out.textContent = this.serialLines.join('\n');
      if (this.autoscroll) out.scrollTop = out.scrollHeight;
      if (!this.engine) this.els.serialState.textContent = this.serialLines.join('') ? '' : ct('serialEmpty');
      if (!this.els.panePlot.hidden) this.renderPlotNow();
    });
  }
  private renderPlot() { this.renderSerial(); }
  private renderPlotNow() {
    this.plotterOf(this.serialKey).render(this.plotSvg, [C.scopeTrace1, C.scopeTrace2, WIRE_COLORS[1].hex, WIRE_COLORS[4].hex, WIRE_COLORS[7].hex, WIRE_COLORS[2].hex]);
  }
  get serialText() { return this.serialLines.join('\n'); }
  private renderConsole() {
    const c = this.els.console;
    c.replaceChildren();
    const errs = this.errors.filter((e) => e.kind !== 'extraBoard');
    if (!this.errors.length) { c.textContent = ct('noErrors'); return; }
    for (const e of this.errors) {
      const msg = errText(e.key, e.args);
      const item = h('button', { class: `cx-err ${e.kind === 'extraBoard' ? 'warn' : ''}`, 'data-testid': 'console-error', 'data-line': e.line, onclick: () => { if (e.line) { this.toggleCode(true); this.code.focusLine(e.line); } } },
        e.line ? `${ct('line')} ${e.line}: ${msg}` : msg);
      c.append(item);
    }
    if (errs.length) this.showTab('console');
  }

  // ---------------------------------------------------------------- inspector & status
  private renderInspector() {
    this.instrPaint = null;
    const box = this.els.inspector;
    box.replaceChildren(h('h2', {}, ct('inspector')));
    const { parts, wires } = this.store.sel;
    if (parts.length + wires.length > 1) {
      box.append(h('p', { class: 'cx-muted' }, `${parts.length + wires.length} ${ct('multiSel')}`));
      if (parts.length) box.append(h('button', { class: 'cx-btn', 'data-testid': 'sel-make-subckt', title: ct('makeSubcktHint'), disabled: this.running, onclick: () => this.makeSubcktFromSel() }, `▣ ${ct('makeSubckt')}`),
        h('p', { class: 'cx-muted cx-small' }, ct('makeSubcktHint')));
      return;
    }
    if (wires.length === 1) {
      const w = this.store.doc.wires.find((x) => x.id === wires[0]);
      if (!w) return;
      box.append(h('label', { class: 'cx-label' }, ct('wireColor')), h('div', { class: 'cx-swatches', 'data-testid': 'wire-colors' }, ...WIRE_COLORS.map((c, i) => {
        const b = h('button', { class: `cx-swatch${w.color === i ? ' on' : ''}`, 'data-testid': `wire-color-${i}`, title: `${i} · ${getLang() === 'en' ? c.en : c.es}`, 'aria-label': getLang() === 'en' ? c.en : c.es, onclick: () => { if (this.guard()) this.setWireColor(i); } });
        b.style.background = c.hex;
        return b;
      })));
      return;
    }
    const p = this.store.doc.parts.find((x) => x.id === parts[0]);
    if (!p) { box.append(h('p', { class: 'cx-muted' }, ct('emptySel'))); this.renderCheck(box); box.append(h('p', { class: 'cx-muted cx-small' }, ct('disclaimer'))); return; }
    box.append(h('div', { class: 'cx-pname', 'data-testid': 'inspector-name' }, partName(p.type)));
    const running = this.running;
    const field = (label: string, ...kids: Node[]) => h('div', { class: 'cx-field' }, h('label', {}, label), ...kids);
    const live = (key: string, v: number | string) => { if (this.engine) this.engine.setLive(p.id, key, v); else this.setProp(p.id, key, v, ct('value'), true); };
    /** Select for a variant (rating, package, pin order). Not live: it can move pins and change the part's size. */
    const choice = <T extends number | string>(key: string, labelText: string, opts: [string, string][], cur: string, conv: (x: string) => T): Node => {
      const sel = h('select', { 'data-testid': `${key}-select`, disabled: running, 'aria-label': labelText }, ...opts.map(([v, t]) => h('option', { value: v, selected: v === cur }, t))) as HTMLSelectElement;
      sel.addEventListener('change', () => this.setProp(p.id, key, conv(sel.value), labelText));
      return field(labelText, sel);
    };
    /** Text field for a quantity with SI prefixes ("100 nF", "4,7k"); `liveOk` = editable while the simulation runs. */
    const qty = (key: string, labelText: string, unit: string, min: number, max: number, defPrefix: string, liveOk: boolean): Node[] => {
      const v = Number(this.engine?.live.get(p.id)?.[key] ?? p.props[key] ?? CATALOG[p.type].defaults[key]);
      const lang = getLang();
      const shown = unit ? formatValue(v, unit, lang) : String(v).replace('.', lang === 'es' ? ',' : '.');
      const inp = h('input', { 'data-testid': `${key}-value`, value: shown, disabled: running && !liveOk, 'aria-label': labelText }) as HTMLInputElement;
      const err = h('div', { class: 'cx-error', 'data-testid': `${key}-error` });
      const apply = () => {
        const x = parseQty(inp.value, unit || '#', min, max, defPrefix);
        if (x === null) { err.textContent = ct('invalidValue', unit ? `${formatValue(min, unit, lang)} – ${formatValue(max, unit, lang)}` : `${min} – ${max}`); return; }
        err.textContent = '';
        if (liveOk) live(key, x); else this.setProp(p.id, key, x, labelText);
      };
      inp.addEventListener('change', apply); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
      return [field(labelText, inp), err];
    };
    /** Live slider (sensor inputs): value shown with its unit; works stopped (saved) and while simulating (live). */
    const slider = (key: string, labelText: string, min: number, max: number, step: number, unit: string): Node => {
      const cur = Number(this.engine?.live.get(p.id)?.[key] ?? p.props[key] ?? CATALOG[p.type].defaults[key]);
      const txt = (v: number) => `${String(v).replace('.', getLang() === 'es' ? ',' : '.')} ${unit}`;
      const out = h('output', { 'data-testid': `${key}-out` }, txt(cur));
      const r = h('input', { type: 'range', min, max, step, value: cur, 'data-testid': `${key}-slider`, 'aria-label': labelText }) as HTMLInputElement;
      r.addEventListener('input', () => { out.textContent = txt(Number(r.value)); live(key, Number(r.value)); });
      return field(labelText, h('div', { class: 'cx-row' }, r, out));
    };
    switch (p.type) {
      case 'resistor': {
        const ohms = Number(p.props.ohms ?? 1000);
        const [num, unit] = ohms >= 1e6 ? [ohms / 1e6, 'MΩ'] : ohms >= 1e3 ? [ohms / 1e3, 'kΩ'] : [ohms, 'Ω'];
        const inp = h('input', { 'data-testid': 'res-value', value: String(+num.toFixed(3)).replace('.', getLang() === 'es' ? ',' : '.'), disabled: running }) as HTMLInputElement;
        const sel = h('select', { 'data-testid': 'res-unit', disabled: running }, ...['Ω', 'kΩ', 'MΩ'].map((u) => h('option', { value: u, selected: u === unit }, u))) as HTMLSelectElement;
        const err = h('div', { class: 'cx-error', 'data-testid': 'res-error' });
        const apply = () => { const v = parseOhms(inp.value, sel.value as 'Ω'); if (v === null) { err.textContent = ct('invalidOhms'); return; } err.textContent = ''; this.setProp(p.id, 'ohms', v, ct('value')); };
        inp.addEventListener('change', apply); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); }); sel.addEventListener('change', apply);
        box.append(field(ct('value'), h('div', { class: 'cx-row' }, inp, sel)), err);
        box.append(choice('watts', ct('watts'), RES_WATTS.map((w) => [String(w), wattsLabel(w)]), String(resWatts(p.props.watts)), Number), h('p', { class: 'cx-muted cx-small' }, ct('variantHelp')));
        break;
      }
      case 'led': {
        const sel = h('select', { 'data-testid': 'led-color', disabled: running }, ...LED_COLORS.map((c) => h('option', { value: c, selected: c === p.props.color }, ledName(c)))) as HTMLSelectElement;
        sel.addEventListener('change', () => this.setProp(p.id, 'color', sel.value, ct('ledColor')));
        box.append(field(ct('ledColor'), sel));
        const size = h('select', { 'data-testid': 'led-size', disabled: running }, ...LED_SIZES.map((v) => h('option', { value: v, selected: Number(v) === ledSize(p.props.size) }, `${v} mm`))) as HTMLSelectElement;
        size.addEventListener('change', () => this.setProp(p.id, 'size', size.value, ct('ledSize')));
        box.append(field(ct('ledSize'), size));
        break;
      }
      case 'battery_aa': {
        const sel = h('select', { 'data-testid': 'aa-count', disabled: running }, ...[1, 2, 3, 4].map((n) => h('option', { value: n, selected: n === Number(p.props.count ?? 1) }, `${n} × ${getLang() === 'en' ? '1.5' : '1,5'} V`))) as HTMLSelectElement;
        sel.addEventListener('change', () => this.setProp(p.id, 'count', Number(sel.value), ct('cells')));
        box.append(field(ct('cells'), sel));
        break;
      }
      case 'pot': case 'ldr': case 'tmp36': {
        const key = p.type === 'pot' ? 'pos' : p.type === 'ldr' ? 'light' : 'temp';
        const [min, max, step, scale] = p.type === 'pot' ? [0, 100, 1, 100] : p.type === 'ldr' ? [0, 100, 1, 1] : [-40, 125, 1, 1];
        const cur = Number(this.engine?.live.get(p.id)?.[key] ?? p.props[key] ?? CATALOG[p.type].defaults[key]) * scale;
        const out = h('output', { 'data-testid': `${key}-out` }, p.type === 'tmp36' ? `${cur} °C` : `${Math.round(cur)} %`);
        const r = h('input', { type: 'range', min, max, step, value: cur, 'data-testid': `${key}-slider`, 'aria-label': ct(p.type === 'pot' ? 'position' : p.type === 'ldr' ? 'light' : 'temperature') }) as HTMLInputElement;
        r.addEventListener('input', () => { const v = Number(r.value) / scale; out.textContent = p.type === 'tmp36' ? `${r.value} °C` : `${r.value} %`; live(key, v); if (p.type === 'pot') this.drawn.get(p.id)?.setPos?.(v); });
        box.append(field(ct(p.type === 'pot' ? 'position' : p.type === 'ldr' ? 'light' : 'temperature'), h('div', { class: 'cx-row' }, r, out)));
        if (p.type === 'pot') {
          const inp = h('input', { 'data-testid': 'res-value', value: String(Number(p.props.ohms ?? 10000) / 1000).replace('.', ','), disabled: running }) as HTMLInputElement;
          inp.addEventListener('change', () => { const v = parseOhms(inp.value, 'kΩ'); if (v !== null) this.setProp(p.id, 'ohms', v, ct('value')); });
          box.append(field(`${ct('value')} (kΩ)`, inp));
        }
        break;
      }
      case 'switch_slide': {
        box.append(h('button', { class: 'cx-btn', 'data-testid': 'switch-toggle', onclick: () => { const cur = this.engine?.live.get(p.id)?.pos ?? p.props.pos; live('pos', cur === 'r' ? 'l' : 'r'); this.renderInspector(); if (this.engine) this.renderDocKeepSim(); } }, ct('toggle')));
        break;
      }
      case 'button': box.append(h('p', { class: 'cx-muted' }, ct('pressHint'))); break;
      case 'multimeter': {
        const sel = h('select', { 'data-testid': 'meter-mode', disabled: running }, ...([['V', 'volts'], ['A', 'amps'], ['R', 'ohms']] as const).map(([v, k]) => h('option', { value: v, selected: v === (p.props.mode ?? 'V') }, ct(k)))) as HTMLSelectElement;
        sel.addEventListener('change', () => this.setProp(p.id, 'mode', sel.value, ct('mode')));
        box.append(field(ct('mode'), sel));
        break;
      }
      case 'ev1': box.append(h('button', { class: 'cx-btn', 'data-testid': 'open-code', onclick: () => this.toggleCode(true) }, `</> ${ct('code')}`)); break;
      case 'capacitor': box.append(...qty('farads', ct('capacitance'), 'F', 1e-12, 0.1, 'µ', false), choice('vmax', ct('vmax'), CAP_VOLTS.map((v) => [String(v), formatValue(v, 'V', getLang())]), String(capVolts(p.props.vmax)), Number),
        choice('kind', ct('capKind'), CAP_KINDS.map((k) => [k, ct(`cap_${k}` as CKey)]), String(p.props.kind ?? 'auto'), String)); break;
      case 'inductor': box.append(...qty('henries', ct('inductance'), 'H', 1e-9, 10, 'm', false)); break;
      case 'npn': case 'pnp': case 'nmos': case 'pmos': {
        if (p.type === 'nmos' || p.type === 'pmos') box.append(...qty('vth', ct('vth'), 'V', 0.3, 10, '', false));
        else box.append(...qty('beta', ct('beta'), '', 10, 1000, '', false));
        box.append(choice('pkg', ct('pkg'), PKGS.map((k) => [k, ct(`pkg_${k}` as CKey)]), pkgOf(p.type, p.props.pkg), String),
          choice('pinout', ct('pinout'), (p.type === 'nmos' || p.type === 'pmos' ? MOS_PINOUTS : BJT_PINOUTS).map((o) => [o, o.split('').join('-')]), pinoutOf(p.type, p.props.pinout), String),
          h('p', { class: 'cx-muted cx-small' }, ct('variantHelp')), h('p', { class: 'cx-muted cx-small' }, ct('semisHelp')));
        break;
      }
      case 'funcgen': {
        const cur = String(this.engine?.live.get(p.id)?.wave ?? p.props.wave ?? 'sine');
        const sel = h('select', { 'data-testid': 'gen-wave' }, ...(['sine', 'square', 'triangle'] as const).map((w) => h('option', { value: w, selected: w === cur }, ct(`wave_${w}` as CKey)))) as HTMLSelectElement;
        sel.addEventListener('change', () => live('wave', sel.value));
        box.append(field(ct('wave'), sel), ...qty('freq', ct('freq'), 'Hz', 0.01, 1e6, '', true), ...qty('amp', ct('amp'), 'V', 0, 20, '', true), ...qty('offset', ct('offset'), 'V', -20, 20, '', true));
        break;
      }
      case 'scope': {
        const cur = Number(this.engine?.live.get(p.id)?.tdiv ?? p.props.tdiv ?? 1e-3);
        const sel = h('select', { 'data-testid': 'scope-tdiv' }, ...TDIV_STEPS.map((t) => h('option', { value: t, selected: Math.abs(t - cur) < t * 1e-6 }, `${formatValue(t, 's', getLang())}/div`))) as HTMLSelectElement;
        sel.addEventListener('change', () => live('tdiv', Number(sel.value)));
        box.append(field(ct('tdiv'), sel), h('p', { class: 'cx-muted cx-small' }, ct('scopeHelp')));
        break;
      }
      case 'gate_and': case 'gate_or': case 'gate_nand': case 'gate_nor': case 'gate_xor': case 'gate_not': case 'timer555': case 'shift595': case 'opamp':
      case 'timer556': case 'comparator': case 'schmitt': case 'dff': case 'jkff': case 'latch573': case 'counter393': case 'johnson4017': case 'adder283': case 'bcd7seg':
      case 'optocoupler': case 'hbridge': case 'darlington':
        box.append(h('p', { class: 'cx-small', 'data-testid': 'ic-ref' }, `${ct('icRef')}: ${IC_REF[p.type] ?? ''}`.replace(/: $/, '')),
          h('p', { class: 'cx-muted cx-small' }, ct(p.type === 'opamp' ? 'opampHelp' : p.type === 'optocoupler' ? 'optoHelp' : p.type === 'hbridge' ? 'hbridgeHelp' : p.type === 'darlington' ? 'variantHelp' : 'icHelp')));
        break;
      // ------------------------------------------------------------ 1.6.0
      case 'photodiode': case 'light_sensor': case 'flex': case 'fsr': case 'soil': case 'gas': case 'solar': {
        const [key, lab, min, max, step, unit] = ({
          photodiode: ['light', 'light', 0, 100, 1, '%'], light_sensor: ['light', 'light', 0, 100, 1, '%'], solar: ['light', 'light', 0, 100, 1, '%'], flex: ['bend', 'bend', 0, 90, 1, '°'],
          fsr: ['force', 'force', 0, 20, 0.1, 'N'], soil: ['moisture', 'moisture', 0, 100, 1, '%'], gas: ['gas', 'gasLevel', 0, 100, 1, '%'],
        } as Record<string, [string, CKey, number, number, number, string]>)[p.type];
        box.append(slider(key, ct(lab), min, max, step, unit));
        if (p.type === 'gas') box.append(slider('threshold', ct('threshold'), 0, 100, 1, '%'));
        if (p.type === 'solar') box.append(choice('kind', ct('solarKind'), Object.keys(SOLAR).map((k) => [k, ct(`solar_${k}` as CKey)]), String(p.props.kind ?? 'cell'), String));
        box.append(h('p', { class: 'cx-muted cx-small' }, ct('sensorHelp')));
        break;
      }
      case 'pir': case 'tilt': {
        const key = p.type === 'pir' ? 'motion' : 'tilted';
        const cb = h('input', { type: 'checkbox', 'data-testid': `${key}-toggle`, checked: !!Number(this.engine?.live.get(p.id)?.[key] ?? p.props[key] ?? 0) }) as HTMLInputElement;
        cb.addEventListener('change', () => live(key, cb.checked ? 1 : 0));
        box.append(field(ct(p.type === 'pir' ? 'motionOn' : 'tilted'), cb));
        if (p.type === 'pir') box.append(h('p', { class: 'cx-muted cx-small' }, ct('pirHelp')));
        break;
      }
      case 'ir_receiver': {
        const pad = h('div', { class: 'cx-remote', 'data-testid': 'ir-remote' }, ...IR_KEYS.map((k) => h('button', { class: 'cx-btn', 'data-key': k.key, disabled: !running, onclick: () => this.engine?.irSend(p.id, k.code) }, k.key)));
        box.append(field(ct('remote'), pad), h('p', { class: 'cx-small', 'data-testid': 'ic-ref' }, `${ct('icRef')}: ${IC_REF.ir_receiver}`), h('p', { class: 'cx-muted cx-small' }, ct('irHelp')));
        break;
      }
      case 'zener': box.append(choice('vz', ct('zenerV'), ZENER_VOLTS.map((v) => [String(v), formatValue(v, 'V', getLang())]), String(zenerVolts(p.props.vz)), Number), h('p', { class: 'cx-muted cx-small' }, ct('variantHelp'))); break;
      case 'dip_switch': box.append(choice('n', ct('positions'), DIP_SWITCH_N.map((n) => [String(n), String(n)]), String(dipSwitchN(p.props.n)), Number), h('p', { class: 'cx-muted cx-small' }, ct('dipHelp'))); break;
      case 'keypad': box.append(h('p', { class: 'cx-muted cx-small' }, ct('keypadHelp'))); break;
      case 'header': box.append(choice('n', ct('pinsN'), HEADER_N.map((n) => [String(n), `1 × ${n}`]), String(headerN(p.props.n)), Number)); break;
      case 'regulator': {
        const reg = regulatorOf(p.props.vout);
        box.append(choice('vout', ct('regOut'), Object.entries(REGULATORS).map(([k, r]) => [k, `${formatValue(r.vout, 'V', getLang())} · ${r.pinout.toUpperCase().split(',').join('-')}`]), String(reg.vout), String),
          h('p', { class: 'cx-small', 'data-testid': 'ic-ref' }, `${ct('icRef')}: ${reg.ref}`), h('p', { class: 'cx-muted cx-small' }, ct('regHelp', String(reg.drop).replace('.', getLang() === 'es' ? ',' : '.'), String(reg.pmax).replace('.', getLang() === 'es' ? ',' : '.'))));
        break;
      }
      case 'relay_dpdt':
        box.append(choice('coil', ct('coil'), Object.values(RELAY_COILS).map((c) => [String(c.volts), `${c.volts} V · ${c.ohms} Ω`]), String(relayCoil(p.props.coil).volts), Number), h('p', { class: 'cx-muted cx-small' }, ct('relayHelp')));
        break;
      case 'ledstrip':
        box.append(choice('n', ct('ledsN'), STRIP_N.map((n) => [String(n), String(n)]), String(stripN(p.props.n)), Number), h('p', { class: 'cx-small', 'data-testid': 'ic-ref' }, `${ct('icRef')}: ${IC_REF.ledstrip}`), h('p', { class: 'cx-muted cx-small' }, ct('stripHelp')));
        break;
      case 'bulb': box.append(choice('volts', ct('bulbV'), Object.values(BULBS).map((b) => [String(b.volts), `${b.volts} V · ${formatValue(b.amps, 'A', getLang())}`]), String(Number(p.props.volts ?? 6)), Number)); break;
      // ------------------------------------------------------------ 1.7.0
      case 'i2c_expander':
        box.append(choice('chip', ct('expChip'), EXPANDER_CHIPS.map((c) => [c, c]), String(p.props.chip ?? '8574'), String),
          choice('a', ct('expA'), [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), n.toString(2).padStart(3, '0')]), String(Number(p.props.a ?? 0)), Number),
          h('p', { class: 'cx-small', 'data-testid': 'i2c-addr' }, `${ct('i2cAddr')}: 0x${expanderAddr(p.props.chip, p.props.a).toString(16).toUpperCase().padStart(2, '0')}`),
          h('p', { class: 'cx-muted cx-small' }, ct('expHelp')));
        break;
      case 'lcd_i2c':
        box.append(choice('size', ct('lcdSize'), Object.keys(LCD_SIZES).map((k) => [k, k.replace('x', ' × ')]), String(p.props.size ?? '16x2'), String),
          choice('addr', ct('i2cAddr'), LCD_I2C_ADDRS.map((a) => [a, a]), String(p.props.addr ?? '0x27'), String), h('p', { class: 'cx-muted cx-small' }, ct('lcdI2cHelp')));
        break;
      case 'motor_encoder':
        box.append(choice('ratio', ct('ratio'), ENC_RATIOS.map((r) => [String(r), `1:${r}`]), String(encRatio(p.props.ratio)), Number),
          choice('ppr', ct('encPpr'), ENC_PPR.map((n) => [String(n), String(n)]), String(encPpr(p.props.ppr)), Number), h('p', { class: 'cx-muted cx-small' }, ct('encHelp')));
        break;
      case 'voltmeter': case 'ammeter': box.append(h('p', { class: 'cx-muted cx-small' }, ct('meterHelp'))); break;
      case 'logic_analyzer': {
        box.append(choice('tdiv', ct('tdiv'), LOGIC_TDIVS.map((t) => [String(t), `${formatValue(t, 's', getLang())}/div`]), String(logicTdiv(p.props.tdiv)), Number));
        const svg = s('svg', { class: 'cx-la', 'data-testid': 'la-view', viewBox: '0 0 300 168', role: 'img', 'aria-label': partName(p.type) }) as SVGSVGElement;
        box.append(svg as unknown as Node, h('p', { class: 'cx-muted cx-small' }, ct('laHelp')));
        this.instrPaint = (v) => {
          const tr = v.parts.get(p.id)?.trace;
          svg.replaceChildren();
          if (!tr) return;
          const x = (t: number) => (290 * (t - (tr.t1 - tr.span))) / tr.span + 8;
          tr.ch.forEach((c, i) => {
            const y0 = 20 * i + 18, hi = y0 - 12;
            let d = `M8 ${c.l0 ? hi : y0}`, n = 0;
            for (let k = 0; k < c.e.length && n < 1200; k += 2, n++) { const xx = x(c.e[k]).toFixed(1); d += `H${xx}V${c.e[k + 1] ? hi : y0}`; }
            d += 'H298';
            svg.append(s('text', { x: 0, y: y0 - 2, class: 'cx-la-lbl' }, String(i)), s('path', { d, class: `cx-la-tr${c.used ? '' : ' off'}`, 'data-ch': i, 'data-edges': c.e.length / 2 }));
          });
        };
        break;
      }
      case 'pattern_gen': {
        const cur = String(p.props.pattern ?? CATALOG.pattern_gen.defaults.pattern);
        const inp = h('input', { class: 'cx-mono', 'data-testid': 'pg-pattern', value: cur, disabled: running, 'aria-label': ct('pattern') }) as HTMLInputElement;
        const err = h('div', { class: 'cx-error', 'data-testid': 'pg-error' });
        const apply = () => {
          const toks = inp.value.trim().split(/[\s,;]+/).filter(Boolean);
          if (!toks.length || toks.length > 64 || toks.some((t) => !/^(0x)?[0-9a-f]{1,2}$/i.test(t))) { err.textContent = ct('invalidPattern'); return; }
          err.textContent = '';
          this.setProp(p.id, 'pattern', parsePattern(inp.value).map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' '), ct('pattern'));
        };
        inp.addEventListener('change', apply); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
        box.append(field(ct('pattern'), inp), err,
          choice('rate', ct('rate'), PATTERN_RATES.map((r) => [String(r), `${r} Hz`]), String(patternRate(p.props.rate)), Number),
          choice('vhigh', ct('vhigh'), [['5', '5 V'], ['3.3', getLang() === 'es' ? '3,3 V' : '3.3 V']], String(Number(p.props.vhigh) === 3.3 ? 3.3 : 5), Number),
          h('p', { class: 'cx-muted cx-small' }, ct('patternHelp')));
        break;
      }
      case 'freq_counter': {
        box.append(choice('gate', ct('gate'), COUNTER_GATES.map((g) => [String(g), formatValue(g, 's', getLang())]), String(counterGate(p.props.gate)), Number));
        const out = h('div', { class: 'cx-readout cx-mono', 'data-testid': 'fc-read', role: 'status' }, '—');
        box.append(out, h('button', { class: 'cx-btn', 'data-testid': 'fc-reset', disabled: !running, onclick: () => this.engine?.resetCounter(p.id) }, ct('counterReset')), h('p', { class: 'cx-muted cx-small' }, ct('counterHelp')));
        this.instrPaint = (v) => {
          const c = v.parts.get(p.id)?.counter;
          if (!c) return;
          const lang = getLang();
          out.dataset.freq = String(c.freq); out.dataset.count = String(c.count);
          out.textContent = `${formatSi(c.freq, 'Hz', lang)} · T ${c.period ? formatSi(c.period, 's', lang) : '—'} · ${Math.round(c.duty * 100)} % · N ${c.count}`;
        };
        break;
      }
      case 'i2c_analyzer': case 'spi_analyzer': {
        if (p.type === 'spi_analyzer') box.append(choice('mode', ct('spiMode'), [0, 1, 2, 3].map((m) => [String(m), String(m)]), String(Number(p.props.mode ?? 0)), Number));
        const log = h('ol', { class: 'cx-buslog cx-mono', 'data-testid': p.type === 'i2c_analyzer' ? 'i2c-log' : 'spi-log', 'aria-live': 'off' }, h('li', { class: 'cx-muted' }, ct(p.type === 'i2c_analyzer' ? 'i2cEmpty' : 'spiEmpty')));
        box.append(log, h('p', { class: 'cx-muted cx-small' }, ct(p.type === 'i2c_analyzer' ? 'i2cHelp' : 'spiHelp')));
        const hx = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
        let shown = '';
        this.instrPaint = (v) => {
          const st = v.parts.get(p.id);
          const rows = p.type === 'i2c_analyzer'
            ? (st?.i2c ?? []).slice(-12).map((r) => `${fmtTime(r.t)}  ${r.read ? 'R' : 'W'} 0x${hx(r.addr)}  ${r.bytes.map(hx).join(' ')}  ${r.ack ? (r.nackAt !== undefined ? `NACK@${r.nackAt}` : 'ACK') : 'NACK'}`)
            : (st?.spi ?? []).slice(-12).map((f) => `${fmtTime(f.t)}  MOSI ${f.mosi.map(hx).join(' ')}  MISO ${f.miso.map(hx).join(' ')}`);
          const k = rows.join('\n');
          if (!rows.length || k === shown) return;
          shown = k;
          log.replaceChildren(...rows.map((r) => h('li', {}, r)));
        };
        break;
      }
      case 'gearmotor': box.append(choice('ratio', ct('ratio'), GEAR_RATIOS.map((r) => [String(r), `1:${r}`]), String(gearRatio(p.props.ratio)), Number)); break;
      case 'seg7x4': {
        const sel = h('select', { 'data-testid': 'led-color', disabled: running }, ...LED_COLORS.map((c) => h('option', { value: c, selected: c === (p.props.color ?? 'red') }, ledName(c)))) as HTMLSelectElement;
        sel.addEventListener('change', () => this.setProp(p.id, 'color', sel.value, ct('ledColor')));
        box.append(choice('common', ct('common'), SEG7_COMMON.map((c) => [c, ct(`common_${c}` as CKey)]), seg7Common(p.props.common), String), field(ct('ledColor'), sel), h('p', { class: 'cx-muted cx-small' }, ct('seg4Help')));
        break;
      }
      case 'psu': box.append(...qty('volts', ct('psuV'), 'V', 0, 30, '', true), ...qty('ilim', ct('psuI'), 'A', 0.001, 3, '', true), h('p', { class: 'cx-muted cx-small' }, ct('psuHelp'))); break;
      case 'fruit':
        box.append(choice('fruit', ct('fruitKind'), Object.keys(FRUITS).map((k) => [k, ct(`fruit_${k}` as CKey)]), String(p.props.fruit ?? 'lemon'), String),
          choice('cells', ct('fruitCells'), [1, 2, 3, 4].map((n) => [String(n), String(n)]), String(Number(p.props.cells ?? 1)), Number));
        break;
      case 'seg7': {
        const sel = h('select', { 'data-testid': 'led-color', disabled: running }, ...LED_COLORS.map((c) => h('option', { value: c, selected: c === (p.props.color ?? 'red') }, ledName(c)))) as HTMLSelectElement;
        sel.addEventListener('change', () => this.setProp(p.id, 'color', sel.value, ct('ledColor')));
        box.append(choice('common', ct('common'), SEG7_COMMON.map((c) => [c, ct(`common_${c}` as CKey)]), seg7Common(p.props.common), String), field(ct('ledColor'), sel),
          h('p', { class: 'cx-muted cx-small' }, ct('variantHelp')));
        break;
      }
      case 'lcd':
        box.append(choice('size', ct('lcdSize'), Object.keys(LCD_SIZES).map((k) => [k, k.replace('x', ' × ')]), String(p.props.size ?? '16x2'), String),
          choice('backlight', ct('backlight'), [['blue', ct('bl_blue')], ['green', ct('bl_green')]], String(p.props.backlight ?? 'blue'), String),
          h('p', { class: 'cx-small', 'data-testid': 'ic-ref' }, `${ct('icRef')}: ${IC_REF.lcd}`), h('p', { class: 'cx-muted cx-small' }, ct('lcdHelp')), h('p', { class: 'cx-muted cx-small' }, ct('variantHelp')));
        break;
      case 'ultrasonic': {
        const cur = Number(this.engine?.live.get(p.id)?.dist ?? p.props.dist ?? 50);
        const out = h('output', { 'data-testid': 'dist-out' }, `${cur} cm`);
        const r = h('input', { type: 'range', min: 1, max: 450, step: 1, value: cur, 'data-testid': 'dist-slider', 'aria-label': ct('distance') }) as HTMLInputElement;
        r.addEventListener('input', () => { out.textContent = `${r.value} cm`; live('dist', Number(r.value)); });
        box.append(field(ct('distance'), h('div', { class: 'cx-row' }, r, out)), ...qty('temp', ct('airTemp'), '', -20, 50, '', true), h('p', { class: 'cx-muted cx-small' }, ct('sonarHelp')));
        break;
      }
      case 'port': {
        const inp = h('input', { class: 'cx-mono', 'data-testid': 'port-name', value: String(p.props.name ?? 'P'), disabled: running, maxlength: 12, 'aria-label': ct('portName') }) as HTMLInputElement;
        inp.addEventListener('change', () => this.setProp(p.id, 'name', inp.value.trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 12) || 'P', ct('portName')));
        box.append(field(ct('portName'), inp), h('p', { class: 'cx-muted cx-small' }, ct('portHelp')));
        break;
      }
      case 'subckt': {
        const def = defOf(this.store.doc, p);
        const inp = h('input', { 'data-testid': 'sub-name', value: String(p.props.name ?? def?.name ?? ''), disabled: running, maxlength: 16, 'aria-label': ct('subName') }) as HTMLInputElement;
        inp.addEventListener('change', () => this.renameSubckt(p.id, inp.value.trim().slice(0, 16) || 'SUB'));
        box.append(field(ct('subName'), inp), h('p', { class: 'cx-small cx-mono', 'data-testid': 'sub-ports' }, String(p.props.ports ?? '').split(',').join(' · ')),
          h('div', { class: 'cx-row' },
            h('button', { class: 'cx-btn', 'data-testid': 'sub-enter', disabled: running || !def, onclick: () => this.enterSheet(p.id) }, `↘ ${ct('enterSheet')}`),
            h('button', { class: 'cx-btn', 'data-testid': 'sub-lib-save', disabled: !def, onclick: () => def && this.saveToLibrary(def) }, ct('libSave'))),
          h('p', { class: 'cx-muted cx-small' }, ct('subHelp')));
        break;
      }
      case 'relay':
        box.append(choice('coil', ct('coil'), Object.values(RELAY_COILS).map((c) => [String(c.volts), `${c.volts} V · ${c.ohms} Ω`]), String(relayCoil(p.props.coil).volts), Number),
          h('p', { class: 'cx-muted cx-small' }, ct('relayHelp')), h('p', { class: 'cx-muted cx-small' }, ct('variantHelp')));
        break;
      default: break;
    }
    // 1.10.0: how the part goes on the PCB (through hole, SMD, wide DIP); only the footprint changes.
    const mounts = mountsOf(p.type, p.props);
    if (mounts) box.append(choice('mount', ct('mount'), mounts.map((m) => [m, ct(`mount_${m}` as CKey)]), mountOf(p.type, p.props), String), h('p', { class: 'cx-muted cx-small' }, ct('mountHelp')));
    if (this.engine?.analog && (p.type === 'scope' || p.type === 'funcgen')) box.append(h('p', { class: 'cx-muted cx-small', 'data-testid': 'sim-step' }, `${ct('simStep')}: ${formatValue(this.engine.analog.h, 's', getLang())}`));
    box.append(h('div', { class: 'cx-row cx-actions' },
      h('button', { class: 'cx-btn', disabled: running, onclick: () => this.rotateSel(), 'aria-label': ct('rotate') }, '⟳'),
      h('button', { class: 'cx-btn', disabled: running, onclick: () => this.duplicateSel(), 'aria-label': ct('duplicate') }, '⧉'),
      h('button', { class: 'cx-btn', disabled: running, onclick: () => this.deleteSel(), 'aria-label': ct('delete') }, '🗑')));
  }
  private renderDocKeepSim() { this.renderDoc(); }
  /** «Comprobación»: static check of the assembly before simulating (same rules as the live alerts). */
  private renderCheck(box: HTMLElement) {
    if (this.running || !this.store.doc.parts.length) return;
    let alerts: Alert[] = [];
    try { alerts = evaluateCircuit(this.store.doc).alerts.filter((a) => a.kind !== 'floating' && a.kind !== 'pinOver'); } catch { return; }
    const list = h('ul', { class: 'cx-check-list', 'data-testid': 'cx-check' });
    if (!alerts.length) list.append(h('li', { class: 'ok' }, `✓ ${ct('checkOk')}`));
    for (const a of alerts) {
      const danger = a.kind === 'short' || a.kind === 'ledDamaged';
      list.append(h('li', { class: danger ? 'danger' : 'warn', 'data-kind': a.kind }, h('button', { onclick: () => this.store.select({ parts: this.store.doc.parts.some((p) => p.id === outerId(a.partId)) ? [outerId(a.partId)] : [], wires: a.wires ?? [] }) }, `${danger ? '✕' : '!'} ${this.alertText(a)}`)));
    }
    box.append(h('h2', {}, ct('check')), list);
  }

  private renderStatus() {
    this.renderSheetBar();
    const st = this.els.status;
    if (!st) return;
    const d = this.store.doc;
    st.replaceChildren(
      h('span', { 'data-testid': 'cx-zoom' }, `${ct('zoom')} ${this.zoomPct} %`),
      h('span', {}, `${d.parts.length} ${ct('partsN')} · ${d.wires.length} ${ct('wiresN')}`),
      h('span', { 'data-testid': 'cx-alert-count' }, ''),
      h('span', { class: `cx-sim ${this.running ? 'on' : ''}`, 'data-testid': 'cx-sim-state' }, this.running ? ct('simulating') : ct('stopped')));
  }
  private renderStatusSim(v: FrameView) {
    const st = this.els.status;
    const ac = st.querySelector('[data-testid=cx-alert-count]');
    if (ac) ac.textContent = v.alerts.length ? `⚠ ${v.alerts.length} ${ct(v.alerts.length === 1 ? 'alert1' : 'alertsN')}` : '';
    const sim = st.querySelector('[data-testid=cx-sim-state]');
    if (sim) sim.textContent = `${ct('simulating')} ${v.realtime.toFixed(1).replace('.', getLang() === 'es' ? ',' : '.')}×`;
  }

  // ---------------------------------------------------------------- export
  private exportIno() {
    const b = this.board();
    if (!b) { this.toast(ct('noBoard')); return; }
    this.flushCode();
    download(`${sanitizeFileName(String(document.querySelector<HTMLInputElement>('[data-testid=project-name]')?.value ?? 'sketch'))}.ino`, String(b.props.code ?? ''), 'text/plain');
  }
  /** Bill of materials with the saved options (1.8.0: references, package, grouping; subcircuits flattened). */
  bom(opts: BomOptions = loadBomOptions()) { return buildBom(this.store.rootDoc, opts); }
  private exportCsv() {
    const o = loadBomOptions();
    download('componentes.csv', bomCsv(this.bom(o), o.columns), 'text/csv');
  }
  private closeMenus() { this.el.querySelectorAll('details.cx-menu').forEach((m) => ((m as HTMLDetailsElement).open = false)); }
  private showBom() {
    this.closeMenus();
    let o = loadBomOptions();
    const table = h('div', { class: 'cx-bom-table', 'data-testid': 'bom-table' });
    const fill = () => {
      const rows = this.bom(o);
      table.replaceChildren(rows.length ? h('table', {}, h('thead', {}, h('tr', {}, ...o.columns.map((c) => h('th', {}, bomHeader(c))))),
        h('tbody', {}, ...rows.map((r) => h('tr', { 'data-testid': 'bom-row' }, ...o.columns.map((c) => h('td', { 'data-col': c }, bomCell(r, c))))))) : h('p', {}, ct('bomEmpty')));
    };
    const check = (testid: string, label: string, on: boolean, set: (v: boolean) => void) => {
      const i = h('input', { type: 'checkbox', 'data-testid': testid, checked: on }) as HTMLInputElement;
      i.addEventListener('change', () => { set(i.checked); saveBomOptions(o); fill(); });
      return h('label', { class: 'cx-check' }, i, ` ${label}`);
    };
    const cols = h('div', { class: 'cx-row cx-wrap', role: 'group', 'aria-label': ct('bomColumns') }, ...BOM_COLUMNS.map((c) => check(`bom-col-${c}`, bomHeader(c), o.columns.includes(c), (v) => {
      const next: BomColumn[] = BOM_COLUMNS.filter((x) => (x === c ? v : o.columns.includes(x)));
      o = { ...o, columns: next.length ? next : o.columns };
    })));
    const d = h('dialog', { class: 'cx-dialog cx-bom', 'data-testid': 'bom-dialog' }, h('h2', {}, ct('bom')),
      h('div', { class: 'cx-row cx-wrap' }, check('bom-group', ct('bomGroup'), o.group, (v) => { o = { ...o, group: v }; }), check('bom-instruments', ct('bomInstruments'), o.instruments, (v) => { o = { ...o, instruments: v }; })),
      h('p', { class: 'cx-small' }, ct('bomColumns')), cols, table,
      h('div', { class: 'cx-row' },
        h('button', { class: 'cx-btn', 'data-testid': 'bom-csv', onclick: () => download('componentes.csv', bomCsv(this.bom(o), o.columns), 'text/csv') }, ct('bomCsv')),
        h('button', { class: 'cx-btn', onclick: () => d.close() }, 'OK'))) as HTMLDialogElement;
    fill();
    d.addEventListener('close', () => d.remove());
    this.el.append(d);
    d.showModal();
  }

  // ---------------------------------------------------------------- analyses and SPICE (1.8.0)
  openAnalysis() {
    if (!this.guard()) return;
    this.cancelModes();
    openAnalysisDialog(this.el, this.store.rootDoc, this.fileBase());
  }
  private exportSpiceFile() {
    this.closeMenus();
    const r = exportSpice(this.store.rootDoc, this.fileBase());
    download(`${this.fileBase()}.cir`, r.text, 'text/plain');
  }
  /** Add the parts of a SPICE netlist to the right of the drawing (one undo step) and list the lines left out. */
  importSpiceText(text: string) {
    if (!this.guard()) return;
    this.exitAllSheets();
    const r = importSpice(text);
    if (r.doc.parts.length) {
      const cur = this.store.doc;
      const dx = cur.parts.length ? Math.ceil(Math.max(...cur.parts.map((p) => partBox(p)[2]))) + 6 : 0;
      const parts = r.doc.parts.map((p) => ({ ...p, x: p.x + dx }));
      const wires = r.doc.wires.map((w) => ({ ...w, a: [w.a[0] + dx, w.a[1]] as Pt, b: [w.b[0] + dx, w.b[1]] as Pt, bends: w.bends.map((q) => [q[0] + dx, q[1]] as Pt) }));
      this.store.run(ct('importSpice'), (d) => ({ ...d, parts: [...d.parts, ...parts], wires: [...d.wires, ...wires] }), { sel: { parts: parts.map((p) => p.id), wires: [] } });
      this.fit();
    }
    const d = h('dialog', { class: 'cx-dialog', 'data-testid': 'spice-dialog', 'data-parts': String(r.doc.parts.length), 'data-skipped': String(r.skipped.length) }, h('h2', {}, ct('spiceTitle')),
      h('p', {}, r.doc.parts.length ? ct('spiceImported', r.doc.parts.length) : ct('spiceNone')),
      r.skipped.length ? h('p', { class: 'cx-small' }, ct('spiceSkipped', r.skipped.length)) : '',
      r.skipped.length ? h('ul', { class: 'cx-small cx-mono', 'data-testid': 'spice-skipped' }, ...r.skipped.slice(0, 50).map((x) => h('li', {}, `${x.line}: ${x.text}`))) : '',
      h('button', { class: 'cx-btn', 'data-testid': 'spice-ok', onclick: () => d.close() }, 'OK')) as HTMLDialogElement;
    d.addEventListener('close', () => d.remove());
    this.el.append(d);
    d.showModal();
  }

  // ---------------------------------------------------------------- subcircuits and sheets (1.8.0)
  /** Selected parts (with at least one port) become a block definition and one instance in their place. */
  makeSubcktFromSel() {
    if (!this.guard()) return;
    const n = (this.store.doc.subckts?.length ?? 0) + 1;
    const r = makeSubckt(this.store.doc, this.store.sel.parts, this.store.sel.wires, newId('s'), newId('p'), `SUB${n}`);
    if ('problems' in r) { this.toast(ct(`subErr_${r.problems[0]}` as CKey)); return; }
    this.store.run(ct('makeSubckt'), () => r.doc, { sel: { parts: [r.instance.id], wires: [] } });
  }
  private renameSubckt(id: string, name: string) {
    this.store.run(ct('subName'), (d) => {
      const p = d.parts.find((x) => x.id === id);
      const defId = p?.props.def;
      return { ...d, parts: d.parts.map((x) => (x.id === id ? { ...x, props: { ...x.props, name } } : x)), subckts: d.subckts?.map((s) => (s.id === defId ? { ...s, name } : s)) };
    });
  }
  /** Edit the definition behind an instance (its own undo history; leaving writes it back as one step). */
  enterSheet(partId: string) {
    if (this.running) { this.toast(ct('sheetBusy')); return; }
    const p = this.store.doc.parts.find((x) => x.id === partId);
    const def = p && defOf(this.store.doc, p);
    if (!def) return;
    this.cancelModes();
    this.store.enterSheet(def.id, sheetDoc(this.store.doc, def), (parent, sheet) => mergeSheet(parent, def.id, sheet));
    this.fit();
  }
  exitSheet() { if (!this.guard()) return; if (this.store.exitSheet(ct('subckt'))) this.fit(); }
  private exitAllSheets() { let any = false; while (this.store.exitSheet(ct('subckt'))) any = true; if (any) this.fit(); }
  private renderSheetBar() {
    const bar = this.els.sheetBar;
    if (!bar) return;
    const path = this.store.sheetPath;
    bar.hidden = !path.length;
    if (!path.length) { bar.replaceChildren(); return; }
    const root = this.store.rootDoc;
    const names = path.map((id) => root.subckts?.find((d) => d.id === id)?.name ?? id);
    bar.replaceChildren(
      h('button', { class: 'cx-btn', 'data-testid': 'sheet-exit', onclick: () => this.exitSheet() }, `↖ ${ct('exitSheet')}`),
      h('button', { class: 'cx-link', 'data-testid': 'sheet-root', onclick: () => { if (this.guard()) this.exitAllSheets(); } }, ct('sheetRoot')),
      ...names.flatMap((n, i) => [h('span', { 'aria-hidden': 'true' }, '›'), h('span', { 'data-testid': `sheet-crumb-${i}`, class: i === names.length - 1 ? 'on' : '' }, n)]));
  }

  // Block library: definitions saved in this browser (with the blocks they use), inserted into any project.
  private libKey = `${APP_ID}:subckt-library`;
  private library(): SubcktDef[] {
    try { const v = JSON.parse(localStorage.getItem(this.libKey) ?? '[]') as SubcktDef[]; return Array.isArray(v) ? v.filter((d) => d && typeof d.id === 'string' && Array.isArray(d.parts)) : []; } catch { return []; }
  }
  private saveToLibrary(def: SubcktDef) {
    const all = this.store.rootDoc.subckts ?? [];
    const lib = this.library().filter((d) => d.id !== def.id);
    const entry = { ...def, deps: depsOf(all, def) } as SubcktDef & { deps: SubcktDef[] };
    try { localStorage.setItem(this.libKey, JSON.stringify([...lib, entry])); this.toast(ct('libSaved')); } catch { /* private mode or full */ }
    if (!this.els.lib?.isConnected) return;
    this.openLibrary();
  }
  openLibrary() {
    this.els.lib?.remove();
    const lib = this.library() as (SubcktDef & { deps?: SubcktDef[] })[];
    const d = h('dialog', { class: 'cx-dialog', 'data-testid': 'lib-dialog' }, h('h2', {}, ct('library')),
      lib.length ? h('ul', { class: 'cx-lib' }, ...lib.map((def) => h('li', { 'data-testid': `lib-item-${def.id}` }, h('span', {}, def.name),
        h('button', { class: 'cx-btn', 'data-testid': `lib-insert-${def.id}`, onclick: () => { d.close(); this.insertFromLibrary(def); } }, ct('libInsert')),
        h('button', { class: 'cx-btn', 'data-testid': `lib-delete-${def.id}`, onclick: () => { try { localStorage.setItem(this.libKey, JSON.stringify(lib.filter((x) => x.id !== def.id))); } catch { /* ignore */ } d.close(); this.openLibrary(); } }, ct('libDelete'))))) : h('p', { 'data-testid': 'lib-empty' }, ct('libEmpty')),
      h('button', { class: 'cx-btn', onclick: () => d.close() }, ct('close'))) as HTMLDialogElement;
    this.els.lib = d;
    d.addEventListener('close', () => d.remove());
    this.el.append(d);
    d.showModal();
  }
  private insertFromLibrary(entry: SubcktDef & { deps?: SubcktDef[] }) {
    if (!this.guard()) return;
    const { deps, ...def } = entry;
    const doc = this.store.doc;
    const subckts = mergeDefs(doc.subckts, [def, ...(deps ?? [])]) ?? [];
    // Inside a sheet, a block cannot contain the sheet's own definition (directly or through the blocks it uses).
    const used = subckts.find((x) => x.id === def.id)!;
    const inner = new Set([used.id, ...depsOf(subckts, used).map((x) => x.id)]);
    if (this.store.sheetPath.some((id) => inner.has(id))) { this.toast(ct('subErr_recursive')); return; }
    const xs = doc.parts.map((p) => partBox(p)[2]);
    const inst: CPart = { id: newId('p'), type: 'subckt', x: xs.length ? Math.ceil(Math.max(...xs)) + 4 : 4, y: 10, rot: 0, props: { def: used.id, name: used.name, ports: portsOfDef(used) } };
    this.store.run(ct('libInsert'), (d) => ({ ...d, parts: [...d.parts, inst], subckts }), { sel: { parts: [inst.id], wires: [] } });
  }

  /** «Generar caja»: EV-1 enclosure preview and STL export (loaded on demand). */
  async openCase() {
    try {
      const mod = await import('../../circuit3d/enclosure/dialog');
      mod.openEnclosureDialog(this.el, () => String(document.querySelector<HTMLInputElement>('[data-testid=project-name]')?.value ?? 'proyecto'));
    } catch { this.toast(ct('no3d')); }
  }

  // ---------------------------------------------------------------- keyboard
  private onKey(e: KeyboardEvent) {
    if (!this.visible) return;
    const t = e.target as HTMLElement;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); this.toggleSim(); return; }
    if (mod && e.shiftKey && k === 'k') { e.preventDefault(); e.stopImmediatePropagation(); this.toggleCode(); return; }
    if (mod && e.shiftKey && k === 'm') { e.preventDefault(); e.stopImmediatePropagation(); this.toggleCode(true); this.showTab('serial'); return; }
    if (t?.closest?.('.cx-blocks') && !this.running) return;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable || t.closest?.('.cm-editor, .cx-blocks, .blocklyWidgetDiv, .blocklyDropDownDiv'));
    if (typing) return; // handled by the element (the 3D editor never sees keys in circuit mode: see index.ts)
    if (this.el.querySelector('dialog[open]')) return;
    const done = () => e.preventDefault();
    if (mod && k === 'z' && !e.shiftKey) { done(); this.undo(); return; }
    if ((mod && k === 'y') || (mod && k === 'z' && e.shiftKey)) { done(); this.redo(); return; }
    if (mod && k === 'd') { done(); this.duplicateSel(); return; }
    if (mod && (k === '+' || k === '=')) { done(); this.zoomBy(1.25); return; }
    if (mod && k === '-') { done(); this.zoomBy(1 / 1.25); return; }
    if (mod) return;
    if (this.viewMode === 'pcb') {
      if (k === 'v') { done(); void this.setView('2d'); return; }
      if (this.pcb.onKey(e)) done();
      return;
    }
    if (e.key === ' ') { this.spaceDown = true; done(); return; }
    if (e.key === 'Escape') { this.cancelModes(); this.store.select({ parts: [], wires: [] }); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { done(); this.deleteSel(); return; }
    if (k === 'r') { this.rotateSel(); return; }
    if (k === 'f') { this.fit(); return; }
    if (k === 'v') { done(); void this.setView(this.viewMode === '3d' ? '2d' : '3d'); return; }
    if (/^[0-9]$/.test(e.key) && this.store.sel.wires.length) { if (this.guard()) this.setWireColor(Number(e.key)); return; }
  }

  toast(msg: string, ms = 3200) {
    const el = this.els.toast;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout((el as unknown as { _t: number })._t);
    (el as unknown as { _t: number })._t = window.setTimeout(() => el.classList.remove('show'), ms);
  }
  markSaved() { this.els.saved.textContent = `● ${ct('saved')}`; }
}

export function fmtTime(us: number): string {
  const ds = Math.floor(us / 1e5);
  const m = Math.floor(ds / 600), sec = Math.floor((ds % 600) / 10), d = ds % 10;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}${getLang() === 'es' ? ',' : '.'}${d}`;
}
export type { CKey };

/** Add definitions that the document does not have yet (same id = same block, kept as it is). */
function mergeDefs(cur: SubcktDef[] | undefined, add: SubcktDef[] | undefined): SubcktDef[] | undefined {
  if (!add?.length) return cur;
  const out = [...(cur ?? [])];
  for (const d of add) if (!out.some((x) => x.id === d.id)) out.push({ id: d.id, name: d.name, parts: d.parts, wires: d.wires });
  return out;
}
const portsOfDef = (d: SubcktDef) => portsOf(d).join(',');
