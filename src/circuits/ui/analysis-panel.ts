/**
 * «Análisis» dialog (1.8.0): DC sweep, frequency response (Bode) and parameter sweep, drawn as SVG plots that can be
 * saved as SVG or CSV. Runs on the current document (not during a simulation).
 */
import { formatValue } from '../catalog';
import { acSweep, analysisCsv, cornerFrequency, dcSweep, decades, probesOf, sweepTargets, sweepValues, type AcResult, type AnalysisError, type DcResult, type SweepTarget } from '../sim/analysis';
import { C, WIRE_COLORS } from '../colors';
import { ct, partName, type CKey } from '../i18n';
import type { CircuitDoc, CPart } from '../model';
import { s } from './svg';
import { h, download } from '../../ui/dom';
import { getLang } from '../../ui/i18n';

export interface Series { name: string; x: number[]; y: number[] }
export interface PlotSpec { xUnit: string; xLog: boolean; yUnit: string; series: Series[] }

/** Trace colours from the wire palette (Okabe-Ito based), without yellow: it does not read on a light background. */
const traceColors = () => [5, 1, 4, 2, 7, 6, 0].map((i) => WIRE_COLORS[i].hex);

/** Axis ticks: decades for a log axis, a 1-2-5 step otherwise. */
export function ticks(lo: number, hi: number, log: boolean): number[] {
  if (log) { const out: number[] = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) if (10 ** e >= lo * 0.999 && 10 ** e <= hi * 1.001) out.push(10 ** e); return out; }
  const span = hi - lo || 1, raw = span / 5, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p, step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/** One plot (viewBox 0 0 320 180). Every colour comes from the active theme. */
export function plotSvg(spec: PlotSpec, testid: string): SVGSVGElement {
  const W = 320, H = 180, L = 46, R = 8, T = 18, B = 22;
  const svg = s('svg', { class: 'cx-aplot', viewBox: `0 0 ${W} ${H}`, 'data-testid': testid, role: 'img', 'data-series': spec.series.length });
  const lang = getLang();
  const xs = spec.series.flatMap((q) => q.x).filter((v) => Number.isFinite(v) && (!spec.xLog || v > 0));
  const ys = spec.series.flatMap((q) => q.y).filter(Number.isFinite);
  svg.append(s('rect', { x: 0, y: 0, width: W, height: H, fill: C.surface }));
  if (!xs.length || !ys.length) return svg;
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 === x0) x1 = x0 + 1;
  if (y1 - y0 < 1e-12) { y0 -= 1; y1 += 1; }
  const pad = (y1 - y0) * 0.06; y0 -= pad; y1 += pad;
  const X = (v: number) => L + ((W - L - R) * (spec.xLog ? Math.log10(v / x0) / Math.log10(x1 / x0) : (v - x0) / (x1 - x0)));
  const Y = (v: number) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
  const label = (v: number, u: string) => (u === 'dB' || u === '°' ? `${+v.toFixed(Math.abs(v) < 10 ? 1 : 0)}${u === '°' ? '°' : ''}` : formatValue(v, u, lang).replace(/ /, ' '));
  for (const v of ticks(x0, x1, spec.xLog)) {
    svg.append(s('line', { x1: X(v), y1: T, x2: X(v), y2: H - B, stroke: C.border, 'stroke-width': 0.5 }),
      s('text', { x: X(v), y: H - B + 10, 'font-size': 7, fill: C.textMuted, 'text-anchor': X(v) > W - R - 12 ? 'end' : 'middle' }, label(v, spec.xUnit)));
  }
  for (const v of ticks(y0, y1, false)) {
    svg.append(s('line', { x1: L, y1: Y(v), x2: W - R, y2: Y(v), stroke: C.border, 'stroke-width': 0.5 }),
      s('text', { x: L - 3, y: Y(v) + 2.5, 'font-size': 7, fill: C.textMuted, 'text-anchor': 'end' }, label(v, spec.yUnit)));
  }
  svg.append(s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'none', stroke: C.borderStrong, 'stroke-width': 0.6 }),
    s('text', { x: 4, y: 10.5, 'font-size': 7, fill: C.textMuted, 'font-weight': 600, 'data-unit': spec.yUnit }, spec.yUnit));
  const cols = traceColors();
  let lx = L;
  spec.series.forEach((q, k) => {
    let d = '', pen = false;
    q.x.forEach((xv, i) => {
      const yv = q.y[i];
      if (!Number.isFinite(yv) || (spec.xLog && !(xv > 0))) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${X(xv).toFixed(2)},${Y(yv).toFixed(2)}`; pen = true;
    });
    const col = cols[k % cols.length];
    svg.append(s('path', { d, fill: 'none', stroke: col, 'stroke-width': 1.2, 'stroke-linejoin': 'round', 'data-name': q.name, class: 'cx-aplot-tr' }));
    svg.append(s('rect', { x: lx, y: 5, width: 6, height: 6, fill: col }), s('text', { x: lx + 8, y: 10.5, 'font-size': 7, fill: C.text }, q.name));
    lx += 14 + q.name.length * 3.6;
  });
  return svg;
}

/** Standalone SVG text (for the download): the plot already carries explicit colours. */
/** Standalone SVG file of a plot (the namespace is added only when the serializer left it out). */
export function svgText(svg: SVGSVGElement): string {
  let t = new XMLSerializer().serializeToString(svg);
  if (!/^<svg[^>]*\sxmlns="/.test(t)) t = t.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  return `<?xml version="1.0" encoding="UTF-8"?>\n${t}\n`;
}

type Kind = 'dc' | 'ac' | 'param';

export function openAnalysisDialog(root: HTMLElement, doc: CircuitDoc, fileBase: string) {
  const lang = getLang();
  const partOf = (id: string) => doc.parts.find((p) => p.id === id);
  const tLabel = (t: SweepTarget) => `${partLabel(doc, partOf(t.partId)!)} · ${ct(`prop_${t.prop}` as CKey)}`;
  const targets = sweepTargets(doc);
  const probes = probesOf(doc);
  let kind: Kind = 'ac';
  const body = h('div', { class: 'cx-analysis-body' });
  const out = h('div', { class: 'cx-analysis-out', 'data-testid': 'analysis-out' });
  const tabs = h('div', { class: 'cx-seg', role: 'radiogroup' }, ...(['dc', 'ac', 'param'] as Kind[]).map((k) =>
    h('button', { 'data-testid': `analysis-kind-${k}`, role: 'radio', 'aria-checked': String(k === kind), class: k === kind ? 'on' : '', onclick: () => { kind = k; build(); } }, ct(`an_${k}` as CKey))));
  const d = h('dialog', { class: 'cx-dialog cx-analysis', 'data-testid': 'analysis-dialog', 'aria-label': ct('analysis') },
    h('h2', {}, ct('analysis')), tabs, body, out,
    h('div', { class: 'cx-row' }, h('button', { class: 'cx-btn', 'data-testid': 'analysis-close', onclick: () => d.close() }, ct('close')))) as HTMLDialogElement;
  d.addEventListener('close', () => d.remove());

  const num = (testid: string, value: number, label: string) => {
    const i = h('input', { type: 'text', inputmode: 'decimal', value: String(value), 'data-testid': testid, class: 'cx-mono', 'aria-label': label }) as HTMLInputElement;
    return { el: h('label', { class: 'cx-field' }, h('span', {}, label), i), get: () => Number(i.value.replace(',', '.')) };
  };
  const targetSel = (testid: string, label: string, list: SweepTarget[]) => {
    const sel = h('select', { 'data-testid': testid, 'aria-label': label }, ...list.map((t, i) => h('option', { value: String(i) }, tLabel(t)))) as HTMLSelectElement;
    return { el: h('label', { class: 'cx-field' }, h('span', {}, label), sel), get: () => list[Number(sel.value)], sel };
  };
  const name = (partId: string, unit: string, param?: number, pt?: SweepTarget) =>
    `${partLabel(doc, partOf(partId)!)}${param !== undefined && pt ? ` (${formatValue(param, pt.unit, lang)})` : ''}${unit === 'A' ? ' I' : ''}`;

  function show(r: DcResult | AcResult | AnalysisError, xName: string, xUnit: string, xLog: boolean, pt?: SweepTarget) {
    out.replaceChildren();
    if (typeof r === 'string') { out.append(h('p', { class: 'cx-error', 'data-testid': 'analysis-error' }, ct(`an_err_${r}` as CKey))); return; }
    const plots: SVGSVGElement[] = [];
    if ('x' in r) {
      for (const u of ['V', 'A']) {
        const series = r.traces.filter((t) => t.unit === u).map((t) => ({ name: name(t.partId, u, t.param, pt), x: r.x, y: t.y }));
        if (series.length) plots.push(plotSvg({ xUnit, xLog, yUnit: u, series }, `analysis-plot-${u === 'V' ? 'v' : 'a'}`));
      }
    } else {
      plots.push(plotSvg({ xUnit: 'Hz', xLog: true, yUnit: 'dB', series: r.traces.map((t) => ({ name: name(t.partId, t.unit, t.param, pt), x: r.f, y: t.mag })) }, 'analysis-plot-mag'));
      plots.push(plotSvg({ xUnit: 'Hz', xLog: true, yUnit: '°', series: r.traces.map((t) => ({ name: name(t.partId, t.unit, t.param, pt), x: r.f, y: t.phase })) }, 'analysis-plot-phase'));
      const fc = r.traces.map((t) => cornerFrequency(r.f, t.mag)).find(Number.isFinite);
      if (fc !== undefined) out.append(h('p', { class: 'cx-small', 'data-testid': 'analysis-fc', 'data-hz': String(fc) }, `${ct('an_fc')}: ${formatValue(fc, 'Hz', lang)}`));
    }
    out.append(...plots);
    const csv = analysisCsv(r, (t) => name(t.partId, t.unit, t.param, pt), xName);
    out.append(h('div', { class: 'cx-row' },
      h('button', { class: 'cx-btn', 'data-testid': 'analysis-csv', onclick: () => download(`${fileBase}-${kind}.csv`, csv, 'text/csv') }, ct('an_csv')),
      h('button', { class: 'cx-btn', 'data-testid': 'analysis-svg', onclick: () => plots.forEach((p, i) => download(`${fileBase}-${kind}${plots.length > 1 ? `-${i + 1}` : ''}.svg`, svgText(p), 'image/svg+xml')) }, ct('an_svg'))));
    d.dataset.result = csv;
  }

  function build() {
    tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.testid === `analysis-kind-${kind}`; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    body.replaceChildren(); out.replaceChildren();
    body.append(h('p', { class: 'cx-muted cx-small' }, ct(`an_help_${kind}` as CKey)));
    if (!probes.length) { body.append(h('p', { class: 'cx-error', 'data-testid': 'analysis-error' }, ct('an_err_noProbe'))); return; }
    const f0 = num('an-f0', 10, ct('an_fstart')), f1 = num('an-f1', 100000, ct('an_fstop')), ppd = num('an-ppd', 20, ct('an_ppd'));
    const run = h('button', { class: 'cx-btn cx-primary', 'data-testid': 'analysis-run' }, `▶ ${ct('an_run')}`);
    if (kind === 'ac') {
      body.append(h('div', { class: 'cx-row' }, f0.el, f1.el, ppd.el), run);
      run.addEventListener('click', () => show(acSweep(doc, decades(Math.max(1e-3, f0.get()), Math.min(1e7, f1.get()), Math.min(100, Math.max(2, ppd.get())))), 'f (Hz)', 'Hz', true));
      return;
    }
    if (!targets.length) { body.append(h('p', { class: 'cx-error', 'data-testid': 'analysis-error' }, ct('an_err_noTarget'))); return; }
    const tg = targetSel('an-target', ct('an_target'), targets);
    const a = num('an-from', 0, ct('an_from')), b = num('an-to', 0, ct('an_to')), n = num('an-steps', 21, ct('an_steps'));
    const fill = () => { const t = tg.get(); (a.el.querySelector('input') as HTMLInputElement).value = String(t.log ? t.value / 10 : t.min); (b.el.querySelector('input') as HTMLInputElement).value = String(t.log ? t.value * 10 : t.max); };
    tg.sel.addEventListener('change', fill); fill();
    if (kind === 'dc') {
      body.append(tg.el, h('div', { class: 'cx-row' }, a.el, b.el, n.el), run);
      run.addEventListener('click', () => { const t = tg.get(); show(dcSweep(doc, t, sweepValues(a.get(), b.get(), n.get(), t.log)), `${ct(`prop_${t.prop}` as CKey)} (${t.unit})`, t.unit, t.log); });
      return;
    }
    // Parameter sweep: a family of Bode curves (with a generator) or of DC sweeps.
    const hasGen = doc.parts.some((p) => p.type === 'funcgen');
    const pn = num('an-psteps', 3, ct('an_psteps'));
    body.append(tg.el, h('div', { class: 'cx-row' }, a.el, b.el, pn.el));
    let sweepT: ReturnType<typeof targetSel> | undefined;
    if (hasGen) body.append(h('div', { class: 'cx-row' }, f0.el, f1.el, ppd.el));
    else { sweepT = targetSel('an-target2', ct('an_target2'), targets); body.append(sweepT.el, n.el); }
    body.append(run);
    run.addEventListener('click', () => {
      const t = tg.get(), vals = sweepValues(a.get(), b.get(), Math.min(8, Math.max(2, pn.get())), t.log);
      if (hasGen) {
        const fs = decades(Math.max(1e-3, f0.get()), Math.min(1e7, f1.get()), Math.min(100, Math.max(2, ppd.get())));
        const parts = vals.map((v) => acSweep(doc, fs, { target: t, value: v }));
        const bad = parts.find((x): x is AnalysisError => typeof x === 'string');
        show(bad ?? { f: fs, gen: (parts[0] as AcResult).gen, traces: (parts as AcResult[]).flatMap((x) => x.traces) }, 'f (Hz)', 'Hz', true, t);
      } else {
        const t2 = sweepT!.get(), xs = sweepValues(t2.log ? t2.value / 10 : t2.min, t2.log ? t2.value * 10 : t2.max, n.get(), t2.log);
        const parts = vals.map((v) => dcSweep(doc, t2, xs, { target: t, value: v }));
        const bad = parts.find((x): x is AnalysisError => typeof x === 'string');
        show(bad ?? { x: xs, traces: (parts as DcResult[]).flatMap((x) => x.traces) }, `${ct(`prop_${t2.prop}` as CKey)} (${t2.unit})`, t2.unit, t2.log, t);
      }
    });
  }
  build();
  root.append(d);
  d.showModal();
  return d;
}

/** "Resistencia R2"-style label: part name and its index among parts of the same type. */
export function partLabel(doc: CircuitDoc, p: CPart): string {
  const same = doc.parts.filter((q) => q.type === p.type);
  return same.length > 1 ? `${partName(p.type)} ${same.indexOf(p) + 1}` : partName(p.type);
}
