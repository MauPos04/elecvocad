/**
 * 1.9.0 3D editor features wired into the app: drawing, measuring, putting shapes on faces, quick group
 * editing, local version history, laser-cutting SVG, 3MF export, block/brick views and 3D code blocks.
 * Kept apart from `app.ts`, which only adds the buttons and forwards to this class.
 */
import { Matrix4 } from 'three';
import { APP_ID, APP_NAME } from '../config';
import { exportGeometry, worldGeometry } from '../core/geometry';
import { normalizeGeometry } from '../core/geometry-utils';
import { csgEngine, projectOutline, sliceOutline } from '../core/csg';
import { export3MF } from '../core/threemf';
import { laserSvg, type LaserOptions, type LaserPart } from '../core/laser';
import * as ops from '../core/ops';
import { registerProjectExtension, notifyProjectExtensionChange, parseProject, serializeProject } from '../core/serialize';
import type { EditorStore } from '../core/store';
import { addSketch, closeGroup, openGroup, placeOnFace, type Measurement, type OpenGroup, type SketchInput } from '../core/tools3d';
import { sketchSize } from '../core/sketch';
import { runBlocks, type BJWorkspace } from '../core/blocks3d';
import { IdbVersionBackend, MemoryVersionBackend, VersionHistory, type VersionMeta } from '../core/versions';
import type { PrimitiveObject, PrimitiveParams, SceneObject, Vec3 } from '../core/types';
import { BLOCK3D_COLORS } from '../theme/tokens';
import { download, h, sanitizeFileName } from './dom';
import { getLang, shapeName, t } from './i18n';
import { t19 } from './i18n19';
import { DrawTool, FaceTool, MeasureTool, type DrawKind } from './tools19';
import type { ViewStyle, Viewport } from './viewport';

export interface Editor19Host {
  store: EditorStore;
  viewport(): Viewport;
  root: HTMLElement;
  toast(msg: string, holdMs?: number): void;
  projectId(): string;
  projectName(): string;
  /** Show or hide the hint line at the top of the viewport. */
  hint(text: string | null): void;
  refresh(): void;
  /** Write pending edits now (autosave), which also takes the automatic version snapshot. */
  flush(): void;
}

const fmtMm = (v: number) => (getLang() === 'en' ? String(v) : String(v).replace('.', ','));

export class Editor19 {
  readonly versions: VersionHistory;
  measurement: Measurement | null = null;
  groupEdit: { open: OpenGroup; before: Set<string> } | null = null;
  blocksState: BJWorkspace | null = null;
  private blocksGroupId: string | null = null;
  private blocksEd: import('./blocks3d-editor').Blocks3dEditor | null = null;
  laserOpts: LaserOptions & { source: 'outline' | 'slice'; height: number } = { layout: 'row', gap: 3, stroke: 0.01, source: 'outline', height: 1 };

  constructor(private host: Editor19Host) {
    let backend;
    try { backend = typeof indexedDB !== 'undefined' ? new IdbVersionBackend(`${APP_ID}-versions`) : new MemoryVersionBackend(); } catch { backend = new MemoryVersionBackend(); }
    this.versions = new VersionHistory(backend);
    // The 3D block program is saved with the project (old projects simply have none).
    registerProjectExtension({
      key: 'blocks3d',
      save: () => (this.blocksState ? { workspace: this.blocksState, groupId: this.blocksGroupId } : undefined),
      load: (data) => {
        if (data === undefined || data === null) { this.blocksState = null; this.blocksGroupId = null; return; }
        if (typeof data !== 'object' || Array.isArray(data)) throw new Error('blocks3d');
        const d = data as { workspace?: unknown; groupId?: unknown };
        this.blocksState = d.workspace && typeof d.workspace === 'object' ? (d.workspace as BJWorkspace) : null;
        this.blocksGroupId = typeof d.groupId === 'string' ? d.groupId : null;
      },
    });
  }

  private get vp() { return this.host.viewport(); }
  private get store() { return this.host.store; }

  // ---------- tools ----------
  cancelTool() {
    if (!this.vp.tool) return false;
    this.vp.setTool(null);
    this.host.hint(null);
    this.syncToolButtons();
    return true;
  }

  syncToolButtons() {
    const tool = this.vp.tool;
    const kind = tool instanceof DrawTool ? tool.kind : null;
    for (const [id, on] of [['btn-measure', tool instanceof MeasureTool], ['btn-place-face', tool instanceof FaceTool], ['draw-free', kind === 'free'], ['draw-line', kind === 'line'], ['draw-curve', kind === 'curve']] as const) {
      this.host.root.querySelector(`[data-testid=${id}]`)?.setAttribute('aria-pressed', String(on));
    }
  }

  startDraw(kind: DrawKind) {
    this.host.root.querySelectorAll('details.menu').forEach((m) => ((m as HTMLDetailsElement).open = false));
    const tool = new DrawTool(this.vp, kind, (input, frame) => {
      this.cancelTool();
      if (input) this.addDrawing(input, frame);
    });
    this.vp.setTool(tool);
    this.host.hint(kind === 'free' ? t19('drawHintFree') : t19('drawHintLine'));
    this.syncToolButtons();
  }

  /** Enter while drawing lines or a curve. */
  finishDrawing(): boolean {
    const tool = this.vp.tool;
    if (!(tool instanceof DrawTool) || tool.kind === 'free') return false;
    tool.finish();
    return true;
  }

  addDrawing(input: SketchInput, frame: Matrix4 = new Matrix4(), height = 10): string | null {
    let id: string | null = null;
    this.store.run(t19('sketch'), (d) => {
      const r = addSketch(d, input, frame, height, shapeName('sketch'));
      if (!r) return d;
      id = r.id;
      return r.doc;
    });
    if (!id) { this.host.toast(t19('drawNoArea')); return null; }
    this.store.select([id]);
    this.host.toast(t19('drawDone'));
    return id;
  }

  toggleMeasure() {
    if (this.vp.tool instanceof MeasureTool) { this.cancelTool(); return; }
    const tool = new MeasureTool(this.vp, (m) => { this.measurement = m; this.renderMeasure(); });
    this.vp.setTool(tool);
    this.host.hint(t19('measureHint'));
    this.syncToolButtons();
  }

  /** Measure between two points without clicking (used by the view and tests). */
  measureBetween(a: Vec3, b: Vec3) {
    if (!(this.vp.tool instanceof MeasureTool)) this.toggleMeasure();
    (this.vp.tool as MeasureTool).set(a, b);
  }

  renderMeasure() {
    const el = this.host.root.querySelector('[data-testid=measure-label]') as HTMLElement | null;
    if (!el) return;
    const m = this.measurement;
    el.hidden = !m;
    if (!m) return;
    el.replaceChildren(
      h('b', { 'data-testid': 'measure-distance' }, `${fmtMm(m.distance)} mm`),
      h('span', { class: 'mono' }, ` ΔX ${fmtMm(m.dx)} · ΔY ${fmtMm(m.dy)} · ΔZ ${fmtMm(m.dz)}`),
    );
    this.positionMeasure();
  }

  positionMeasure() {
    const el = this.host.root.querySelector('[data-testid=measure-label]') as HTMLElement | null;
    const m = this.measurement;
    if (!el || !m || el.hidden) return;
    const mid: Vec3 = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, (m.a[2] + m.b[2]) / 2];
    const p = this.vp.worldToScreen(mid);
    const r = (el.parentElement as HTMLElement).getBoundingClientRect();
    el.style.transform = `translate(${Math.round(p.x - r.left)}px, ${Math.round(p.y - r.top - 28)}px)`;
  }

  startPlaceOnFace() {
    const sel = ops.editableIds(this.store.doc, this.store.selection);
    if (!sel.length) { this.host.toast(t19('placeNeedsSelection')); return; }
    if (this.vp.tool instanceof FaceTool) { this.cancelTool(); return; }
    this.vp.setTool(new FaceTool(this.vp, (hit) => {
      this.cancelTool();
      if (!hit || sel.includes(hit.id)) { this.host.toast(t19('placeMissed')); return; }
      this.store.run(t19('placeOnFace'), (d) => placeOnFace(d, sel, hit.point, hit.normal));
    }));
    this.host.hint(t19('placeOnFaceHint'));
    this.syncToolButtons();
  }

  // ---------- quick group editing ----------
  editGroup(id?: string) {
    if (this.groupEdit) { this.finishGroup(); return; }
    const gid = id ?? (this.store.selection.length === 1 ? this.store.selection[0] : '');
    const g = ops.findObject(this.store.doc.objects, gid);
    if (!g || g.kind !== 'group') { this.host.toast(t19('editGroupNeedsGroup')); return; }
    let open: OpenGroup | null = null;
    this.store.run(t19('editGroup'), (d) => { const r = openGroup(d, gid); if (!r) return d; open = r.open; return r.doc; });
    if (!open) return;
    this.groupEdit = { open, before: new Set(this.store.doc.objects.map((o) => o.id)) };
    this.store.select((open as OpenGroup).ids);
    this.renderGroupBar();
  }

  /** Shapes created while a group is open join it when editing finishes (found by difference). */
  finishGroup() {
    const ge = this.groupEdit;
    if (!ge) return;
    this.groupEdit = null;
    const added = this.store.doc.objects.map((o) => o.id).filter((id) => !ge.before.has(id));
    let gid: string | null = null;
    this.store.run(t19('finishGroup'), (d) => { const r = closeGroup(d, ge.open, added); gid = r.id; return r.doc; });
    if (gid) this.store.select([gid]);
    this.renderGroupBar();
  }

  renderGroupBar() {
    const bar = this.host.root.querySelector('[data-testid=group-edit-bar]') as HTMLElement | null;
    if (!bar) return;
    bar.hidden = !this.groupEdit;
    if (!this.groupEdit) return;
    bar.replaceChildren(
      h('span', {}, `${t19('editingGroup')} «${this.groupEdit.open.name}»`),
      h('button', { class: 'primary', 'data-testid': 'group-edit-done', onclick: () => this.finishGroup() }, t19('finishGroup')),
    );
    bar.title = t19('editGroupHint');
  }

  // ---------- version history ----------
  /** Automatic snapshot after an edit (at most every 5 minutes; skipped when nothing changed). */
  private pendingSnapshot: Promise<unknown> = Promise.resolve();
  autoSnapshot(data: string) {
    const pid = this.host.projectId(), name = this.host.projectName(), n = this.store.doc.objects.length;
    // Chained so snapshots are taken in order and the versions dialog can wait for the last one.
    this.pendingSnapshot = this.pendingSnapshot.then(() => this.versions.snapshot(pid, name, data, n, { auto: true })).catch(() => { /* storage unavailable */ });
    return this.pendingSnapshot;
  }

  async saveVersion(label: string) {
    const data = serializeProject(this.store.doc, this.host.projectName());
    const r = await this.versions.snapshot(this.host.projectId(), this.host.projectName(), data, this.store.doc.objects.length, { label });
    this.host.toast(r.ok ? t19('versionSaved') : r.reason === 'too-big' ? t19('versionTooBig') : t19('versionSame'));
    return r.ok;
  }

  async restoreVersion(id: string) {
    const rec = await this.versions.get(id);
    if (!rec) return;
    try {
      const { doc } = parseProject(rec.data);
      this.store.run(t19('versionRestore'), () => doc, []);
      notifyProjectExtensionChange();
      this.host.toast(t19('versionRestored'));
    } catch (e) {
      this.host.toast(`${t('openFailed')}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async showVersions() {
    this.host.flush();
    this.host.root.querySelector('[data-testid=versions-dialog]')?.remove();
    const list = h('ul', { class: 'projects', 'data-testid': 'versions-list' });
    const label = h('input', { 'data-testid': 'version-label', placeholder: t19('versionLabel'), 'aria-label': t19('versionLabel'), maxlength: 60 }) as HTMLInputElement;
    const fill = async () => {
      await this.pendingSnapshot;
      const vs: VersionMeta[] = await this.versions.list(this.host.projectId());
      list.replaceChildren(...(vs.length ? vs.map((v, i) => h('li', { 'data-testid': 'version-row' },
        h('span', { class: 'grow' }, h('b', {}, v.label || new Date(v.at).toLocaleString(getLang() === 'en' ? 'en-GB' : 'es-ES')),
          ` · ${v.shapes} ${t19('versionShapes')}${v.auto ? ` · ${t19('versionAuto')}` : ''}`, v.label ? h('small', { class: 'mono' }, ` ${new Date(v.at).toLocaleString(getLang() === 'en' ? 'en-GB' : 'es-ES')}`) : ''),
        h('button', { 'data-testid': `version-restore-${i}`, onclick: async () => { await this.restoreVersion(v.id); d.close(); d.remove(); } }, t19('versionRestore')),
        h('button', { 'data-testid': `version-delete-${i}`, onclick: async () => { await this.versions.remove(v.id); await fill(); } }, t19('versionDelete')),
      )) : [h('li', { 'data-testid': 'versions-empty' }, t19('versionsEmpty'))]));
    };
    const d = h('dialog', { class: 'help versions', 'data-testid': 'versions-dialog', 'aria-label': t19('versionsTitle') },
      h('h2', {}, t19('versionsTitle')),
      h('div', { class: 'row' }, label, h('button', { class: 'primary', 'data-testid': 'version-save', onclick: async () => { await this.saveVersion(label.value); label.value = ''; await fill(); } }, t19('versionSave'))),
      list,
      h('p', { class: 'about' }, t19('versionsNote')),
      h('form', { method: 'dialog' }, h('button', { 'data-testid': 'versions-close' }, t('close')))) as HTMLDialogElement;
    this.host.root.append(d);
    await fill();
    d.showModal();
    d.addEventListener('close', () => d.remove());
  }

  // ---------- exports ----------
  private exportObjects(): SceneObject[] {
    const onlySel = (this.host.root.querySelector('#export-sel') as HTMLInputElement | null)?.checked;
    const { doc, selection } = this.store;
    return (onlySel ? doc.objects.filter((o) => selection.includes(o.id)) : doc.objects).filter((o) => !o.hole && !o.hidden);
  }

  export3mf() {
    this.host.root.querySelectorAll('details.menu').forEach((m) => ((m as HTMLDetailsElement).open = false));
    const parts = this.exportObjects().map((o) => ({ name: o.name, color: o.color, geo: normalizeGeometry(worldGeometry(o)) })).filter((p) => p.geo.getAttribute('position')?.count);
    if (!parts.length) { this.host.toast(t('nothingToExport')); return; }
    download(`${sanitizeFileName(this.host.projectName())}.3mf`, export3MF(parts, APP_NAME).buffer as ArrayBuffer, 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml');
  }

  /** Outlines for the laser SVG, one part per exported shape. */
  laserParts(): LaserPart[] | null {
    if (csgEngine() !== 'manifold') return null;
    const o = this.laserOpts;
    return this.exportObjects().map((obj) => {
      const g = exportGeometry([obj]);
      const polys = (o.source === 'slice' ? sliceOutline(g, o.height) : projectOutline(g)) ?? [];
      return { name: obj.name, polys };
    }).filter((p) => p.polys.length);
  }

  showLaser() {
    this.host.root.querySelectorAll('details.menu').forEach((m) => ((m as HTMLDetailsElement).open = false));
    this.host.root.querySelector('[data-testid=laser-dialog]')?.remove();
    const o = this.laserOpts;
    const src = h('select', { 'data-testid': 'laser-source', 'aria-label': t19('laserSource') }, h('option', { value: 'outline' }, t19('laserOutline')), h('option', { value: 'slice' }, t19('laserSlice'))) as HTMLSelectElement;
    const height = h('input', { type: 'number', step: 0.5, 'data-testid': 'laser-height', class: 'num', value: String(o.height), 'aria-label': t19('laserHeight') }) as HTMLInputElement;
    const layout = h('select', { 'data-testid': 'laser-layout', 'aria-label': t19('laserLayout') }, h('option', { value: 'row' }, t19('laserRow')), h('option', { value: 'place' }, t19('laserPlace'))) as HTMLSelectElement;
    const gap = h('input', { type: 'number', min: 0, max: 50, step: 0.5, 'data-testid': 'laser-gap', class: 'num', value: String(o.gap), 'aria-label': t19('laserGap') }) as HTMLInputElement;
    src.value = o.source; layout.value = o.layout;
    const preview = h('div', { class: 'laser-preview', 'data-testid': 'laser-preview' });
    const info = h('p', { class: 'about', 'data-testid': 'laser-info' });
    const heightRow = h('label', {}, `${t19('laserHeight')} `, height);
    let svg = '';
    const update = () => {
      o.source = src.value === 'slice' ? 'slice' : 'outline';
      o.layout = layout.value === 'place' ? 'place' : 'row';
      o.height = Number.isFinite(Number(height.value)) ? Number(height.value) : 1;
      o.gap = Math.max(0, Math.min(50, Number(gap.value) || 0));
      heightRow.hidden = o.source !== 'slice';
      const parts = this.laserParts();
      if (!parts) { svg = ''; info.textContent = t19('laserNeedsEngine'); preview.replaceChildren(); return; }
      if (!parts.length) { svg = ''; info.textContent = t19('laserEmpty'); preview.replaceChildren(); return; }
      svg = laserSvg(parts, o);
      const w = /width="([\d.]+)mm" height="([\d.]+)mm"/.exec(svg);
      info.textContent = `${parts.length} ${t19('laserParts')} · ${w ? `${fmtMm(+w[1])} × ${fmtMm(+w[2])} mm` : ''} · ${t19('laserInfo')}`;
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      doc.setAttribute('width', '100%'); doc.setAttribute('height', '100%');
      // Preview only: a visible line whatever the zoom (the downloaded file keeps the hairline).
      doc.querySelectorAll('path').forEach((p) => { p.setAttribute('vector-effect', 'non-scaling-stroke'); p.setAttribute('stroke-width', '1.5'); });
      preview.replaceChildren(document.importNode(doc, true));
    };
    for (const el of [src, height, layout, gap]) el.addEventListener('change', update);
    const d = h('dialog', { class: 'help laser', 'data-testid': 'laser-dialog', 'aria-label': t19('laserTitle') },
      h('h2', {}, t19('laserTitle')),
      h('div', { class: 'laser-form' }, h('label', {}, `${t19('laserSource')} `, src), heightRow, h('label', {}, `${t19('laserLayout')} `, layout), h('label', {}, `${t19('laserGap')} `, gap)),
      preview, info,
      h('div', { class: 'row' },
        h('button', { class: 'primary', 'data-testid': 'laser-download', onclick: () => { if (svg) download(`${sanitizeFileName(this.host.projectName())}-laser.svg`, svg, 'image/svg+xml'); else this.host.toast(t19('laserEmpty')); } }, t19('laserDownload')),
        h('form', { method: 'dialog' }, h('button', { 'data-testid': 'laser-close' }, t('close'))))) as HTMLDialogElement;
    this.host.root.append(d);
    update();
    d.showModal();
    d.addEventListener('close', () => d.remove());
  }

  // ---------- block and brick views ----------
  setViewStyle(style: ViewStyle) {
    this.vp.setViewStyle(style);
    for (const s of ['normal', 'blocks', 'bricks'] as const) {
      const b = this.host.root.querySelector(`[data-testid=view-style-${s}]`);
      b?.setAttribute('aria-pressed', String(s === style));
      b?.classList.toggle('on', s === style);
    }
    const chip = this.host.root.querySelector('[data-testid=voxel-chip]') as HTMLElement | null;
    if (chip) { chip.hidden = style === 'normal'; chip.textContent = `${t19('blockSize')}: ${fmtMm(this.vp.currentVoxelStep())} mm`; }
  }

  // ---------- 3D code blocks ----------
  async showBlocks() {
    this.host.root.querySelector('[data-testid=blocks3d-dialog]')?.remove();
    const host = h('div', { class: 'blocks3d-host', 'data-testid': 'blocks3d-host' });
    const status = h('p', { class: 'about', 'data-testid': 'blocks3d-status' }, t19('blocks3dHint'));
    const d = h('dialog', { class: 'help blocks3d', 'data-testid': 'blocks3d-dialog', 'aria-label': t19('blocks3dTitle') },
      h('div', { class: 'row' }, h('h2', { class: 'grow' }, t19('blocks3dTitle')),
        h('button', { class: 'primary', 'data-testid': 'blocks3d-run', onclick: () => this.runProgram(status) }, t19('run')),
        h('button', { 'data-testid': 'blocks3d-close', onclick: () => d.close() }, t19('close'))),
      host, status) as HTMLDialogElement;
    this.host.root.append(d);
    d.showModal();
    d.addEventListener('close', () => { this.blocksEd?.dispose(); this.blocksEd = null; d.remove(); });
    try {
      host.textContent = t19('blocksLoading');
      const mod = await import('./blocks3d-editor');
      host.textContent = '';
      this.blocksEd = mod.createBlocks3dEditor(host, (state) => { this.blocksState = state; notifyProjectExtensionChange(); });
      this.blocksEd.load(this.blocksState);
      this.blocksState = this.blocksEd.save();
      requestAnimationFrame(() => this.blocksEd?.resize());
    } catch {
      host.textContent = t19('blocksFailed');
    }
  }

  /** Run the saved program: its shapes replace the previous «Blocks» group (one undo step). */
  runProgram(status?: HTMLElement): { count: number; error: string | null } {
    if (this.blocksEd) this.blocksState = this.blocksEd.save();
    const r = runBlocks(this.blocksState, { tooMany: t19('tooMany'), tooLong: t19('tooLong'), unknown: t19('unknownBlock') });
    let gid: string | null = null;
    this.store.run(t19('blocks3d'), (d) => {
      let doc = this.blocksGroupId && d.objects.some((o) => o.id === this.blocksGroupId) ? ops.remove(d, [this.blocksGroupId]) : d;
      const ids: string[] = [];
      for (const s of r.shapes) {
        const a = ops.addPrimitive(doc, s.type, { position: s.position, hole: s.hole, name: shapeName(s.type) });
        doc = ops.setTransform(a.doc, a.id, { scale: s.size, rotation: s.rotation });
        if (s.color) doc = ops.setColor(doc, [a.id], BLOCK3D_COLORS[s.color as keyof typeof BLOCK3D_COLORS] ?? (doc.objects.find((o) => o.id === a.id) as PrimitiveObject).color);
        ids.push(a.id);
      }
      if (ids.length === 1) { gid = ids[0]; return doc; }
      if (!ids.length) return doc;
      const g = ops.group(doc, ids, r.shapes.some((s) => s.hole) ? 'union' : 'bundle');
      gid = g.id;
      return g.id ? { ...g.doc, objects: g.doc.objects.map((o) => (o.id === g.id ? { ...o, name: t19('blocksGroup') } : o)) } : g.doc;
    }, []);
    this.blocksGroupId = gid;
    notifyProjectExtensionChange();
    const msg = r.error ? `${r.shapes.length} ${t19('blocks3dRan')} · ${r.error}` : `${r.shapes.length} ${t19('blocks3dRan')}`;
    if (status) { status.textContent = msg; status.dataset.error = r.error ? 'true' : 'false'; }
    this.host.toast(msg);
    return { count: r.shapes.length, error: r.error };
  }

  // ---------- inspector: drawings ----------
  sketchSection(o: PrimitiveObject, field: (label: string, el: HTMLElement) => HTMLElement): HTMLElement[] {
    const p = o.params;
    const rows: HTMLElement[] = [];
    const apply = (patch: PrimitiveParams) => {
      this.store.run(t19('sketch'), (d) => {
        const cur = ops.findObject(d.objects, o.id) as PrimitiveObject | undefined;
        if (!cur) return d;
        const params = { ...cur.params, ...patch };
        let next = ops.setParams(d, o.id, params);
        // Switching between extrude and revolve, or changing the angle, gives the solid its natural size again.
        if (patch.op !== undefined || patch.angle !== undefined) {
          const size = sketchSize(params, Math.abs(cur.transform.scale[2]) || 10);
          if (size.every((v) => v > 0)) next = ops.setTransform(next, o.id, { scale: size });
        }
        return next;
      });
    };
    const op = h('select', { 'data-testid': 'sketch-op', 'aria-label': t19('sketchOp') }, h('option', { value: 'extrude' }, t19('extrude')), h('option', { value: 'revolve' }, t19('revolve'))) as HTMLSelectElement;
    op.value = p.op === 'revolve' ? 'revolve' : 'extrude';
    op.addEventListener('change', () => apply({ op: op.value === 'revolve' ? 'revolve' : 'extrude', ...(op.value === 'revolve' ? { angle: p.angle ?? 360 } : {}) }));
    rows.push(field(t19('sketchOp'), op));
    if (p.op === 'revolve') {
      const ang = h('input', { type: 'number', min: 10, max: 360, step: 5, class: 'num', 'data-testid': 'sketch-angle', value: String(p.angle ?? 360), 'aria-label': t19('revolveAngle') }) as HTMLInputElement;
      ang.addEventListener('change', () => {
        const v = Number(ang.value);
        if (!Number.isFinite(v) || v < 10 || v > 360) { this.host.toast(t19('angleRange')); ang.value = String(p.angle ?? 360); return; }
        apply({ angle: v });
      });
      rows.push(field(t19('revolveAngle'), ang));
    }
    const sm = h('input', { type: 'checkbox', 'data-testid': 'sketch-smooth', checked: !!p.smooth }) as HTMLInputElement;
    sm.addEventListener('change', () => apply({ smooth: sm.checked }));
    rows.push(h('label', { class: 'check' }, sm, t19('smooth')));
    if (p.closed === false) {
      const w = h('input', { type: 'number', min: 0.2, max: 100, step: 0.5, class: 'num', 'data-testid': 'sketch-width', value: String(p.width ?? 2), 'aria-label': t19('lineWidth') }) as HTMLInputElement;
      w.addEventListener('change', () => {
        const v = Number(w.value);
        if (!Number.isFinite(v) || v < 0.2 || v > 100) { this.host.toast(t19('widthRange')); w.value = String(p.width ?? 2); return; }
        apply({ width: v });
      });
      rows.push(field(t19('lineWidth'), w));
    }
    return rows;
  }
}
