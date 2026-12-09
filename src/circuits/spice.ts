/**
 * SPICE netlist export and import (1.8.0), a common subset written from the netlist format itself.
 * Export: the flattened circuit as R, C, L, V, D, Q, M and X lines with generic `.model` lines from the simulator's own
 * parameters (no manufacturer model files). Parts with no SPICE equivalent are listed as comments.
 * Import: R, C, L, V (DC, SIN, PULSE), D, Q and M lines with `.model` cards; everything else is reported and skipped.
 * Imported parts are laid out on a grid and joined by wires, net by net.
 */
import { CATALOG, LED_VF, pinWorld, pinsOf } from './catalog';
import { newId, type CircuitDoc, type CPart, type CWire, type PartType, type Pt } from './model';
import { buildNetlist } from './sim/netlist';
import { flattenDoc } from './subckt';
import { batteryVolts, FUNCGEN_R, LED_RS, MOS_LAMBDA, OPAMP_GAIN, OPAMP_ROUT } from './sim/circuit';
import { zenerVolts } from './variants';

const fmt = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(6)).toString() : '0');
const num = (x: unknown, d: number) => { const v = Number(x); return Number.isFinite(v) ? v : d; };

export interface SpiceExport { text: string; skipped: string[] }

/** Netlist text of a circuit. `title` is the first line (SPICE ignores it). */
export function exportSpice(doc: CircuitDoc, title = 'Elecvocad circuit'): SpiceExport {
  const flat = flattenDoc(doc);
  const net = buildNetlist(flat);
  const board = flat.parts.find((p) => p.type === 'ev1');
  const bat = flat.parts.find((p) => ['battery9v', 'battery_aa', 'coin3v', 'psu', 'solar', 'fruit'].includes(p.type));
  let ground = board ? net.pinNet(board.id, 'GND') : bat ? net.pinNet(bat.id, 'neg') : -1;
  const gen = flat.parts.find((p) => p.type === 'funcgen');
  if (ground < 0 && gen) ground = net.pinNet(gen.id, 'neg');
  const node = (p: CPart, pin: string) => { const n = net.pinNet(p.id, pin); return n < 0 ? `NC_${p.id.replace(/\W/g, '_')}_${pin}` : n === ground ? '0' : `N${n}`; };
  const lines: string[] = [`* ${title}`, '* Exported by Elecvocad. Generic models from the simulator parameters, not from any manufacturer.'];
  const models = new Map<string, string>();
  const skipped: string[] = [];
  const count = new Map<string, number>();
  const ref = (letter: string) => { const k = (count.get(letter) ?? 0) + 1; count.set(letter, k); return `${letter}${k}`; };
  let opamp = false;
  for (const p of flat.parts) {
    const n = (pin: string) => node(p, pin);
    switch (p.type) {
      case 'resistor': lines.push(`${ref('R')} ${n('p1')} ${n('p2')} ${fmt(num(p.props.ohms, 1000))}`); break;
      case 'pot': {
        const R = num(p.props.ohms, 10000), pos = Math.min(1, Math.max(0, num(p.props.pos, 0.5)));
        const r = ref('R');
        lines.push(`${r}A ${n('l')} ${n('w')} ${fmt(Math.max(R * pos, 1e-3))}`, `${r}B ${n('w')} ${n('r')} ${fmt(Math.max(R * (1 - pos), 1e-3))}`);
        break;
      }
      case 'capacitor': lines.push(`${ref('C')} ${n('p1')} ${n('p2')} ${fmt(num(p.props.farads, 10e-6))}`); break;
      case 'inductor': lines.push(`${ref('L')} ${n('p1')} ${n('p2')} ${fmt(num(p.props.henries, 10e-3))}`); break;
      case 'diode': models.set('DGEN', '.model DGEN D(IS=1e-14 N=1.75 RS=0.5)'); lines.push(`${ref('D')} ${n('a')} ${n('k')} DGEN`); break;
      case 'zener': {
        const vz = zenerVolts(p.props.vz), m = `DZ${String(vz).replace('.', 'V')}`;
        models.set(m, `.model ${m} D(IS=1e-14 N=1.75 RS=0.5 BV=${fmt(vz)} IBV=1m)`);
        lines.push(`${ref('D')} ${n('a')} ${n('k')} ${m}`);
        break;
      }
      case 'led': {
        const c = String(p.props.color ?? 'red'), vf = LED_VF[c as keyof typeof LED_VF] ?? 2, m = `DLED_${c.toUpperCase()}`;
        // Emission coefficient chosen so that about 20 mA flows at vf (generic, from the simulator's forward voltage).
        models.set(m, `.model ${m} D(IS=1e-20 N=${fmt(vf / (0.025852 * Math.log(0.02 / 1e-20)))} RS=${LED_RS})`);
        lines.push(`${ref('D')} ${n('a')} ${n('k')} ${m}`);
        break;
      }
      case 'battery9v': case 'battery_aa': case 'coin3v': lines.push(`${ref('V')} ${n('pos')} ${n('neg')} DC ${fmt(batteryVolts(p))}`); break;
      case 'psu': lines.push(`${ref('V')} ${n('pos')} ${n('neg')} DC ${fmt(num(p.props.volts, 5))}`); break;
      case 'ev1': lines.push(`${ref('V')} ${n('5V')} ${n('GND')} DC 5`, `${ref('V')} ${n('3V3')} ${n('GND')} DC 3.3`); skipped.push(`${p.id} (EV-1: only its 5 V and 3.3 V outputs)`); break;
      case 'funcgen': {
        const f = num(p.props.freq, 1000), a = num(p.props.amp, 2), o = num(p.props.offset, 0), T = 1 / f, wave = String(p.props.wave ?? 'sine');
        const v = ref('V'), mid = `${v}_int`;
        const shape = wave === 'square' ? `PULSE(${fmt(o - a)} ${fmt(o + a)} 0 1n 1n ${fmt(T / 2)} ${fmt(T)})`
          : wave === 'triangle' ? `PULSE(${fmt(o - a)} ${fmt(o + a)} 0 ${fmt(T / 2)} ${fmt(T / 2)} 0 ${fmt(T)})` : `SIN(${fmt(o)} ${fmt(a)} ${fmt(f)})`;
        lines.push(`${v} ${mid} ${n('neg')} DC ${fmt(o)} AC 1 ${shape}`, `R${v.slice(1)}_OUT ${mid} ${n('pos')} ${FUNCGEN_R}`);
        break;
      }
      case 'npn': case 'pnp': {
        const beta = num(p.props.beta, 100), m = `Q${p.type.toUpperCase()}_B${fmt(beta)}`;
        models.set(m, `.model ${m} ${p.type.toUpperCase()}(IS=1e-14 BF=${fmt(beta)} BR=1)`);
        lines.push(`${ref('Q')} ${n('c')} ${n('b')} ${n('e')} ${m}`);
        break;
      }
      case 'nmos': case 'pmos': {
        const vth = num(p.props.vth, 2), m = `${p.type.toUpperCase()}_VT${fmt(vth).replace('.', 'V')}`;
        models.set(m, `.model ${m} ${p.type.toUpperCase()}(LEVEL=1 VTO=${p.type === 'pmos' ? '-' : ''}${fmt(vth)} KP=0.5 LAMBDA=${MOS_LAMBDA})`);
        lines.push(`${ref('M')} ${n('d')} ${n('g')} ${n('s')} ${n('s')} ${m}`);
        break;
      }
      case 'opamp': opamp = true; lines.push(`${ref('X')} ${n('inp')} ${n('inn')} ${n('out')} ${n('vpos')} ${n('vneg')} EV_OPAMP`); break;
      case 'voltmeter': lines.push(`${ref('R')} ${n('pos')} ${n('neg')} 10meg ; voltmeter`); break;
      case 'ammeter': lines.push(`${ref('V')} ${n('pos')} ${n('neg')} DC 0 ; ammeter`); break;
      case 'multimeter': if (String(p.props.mode ?? 'V') === 'A') lines.push(`${ref('V')} ${n('pos')} ${n('com')} DC 0 ; ammeter`); break;
      case 'port': case 'breadboard_full': case 'breadboard_half': case 'scope': break;
      default: skipped.push(`${p.id} (${p.type})`);
    }
  }
  if (opamp) lines.push('.subckt EV_OPAMP inp inn out vp vn', `E1 int vn inp inn ${OPAMP_GAIN}`, `ROUT int out ${OPAMP_ROUT}`, 'RIN inp inn 1e12', '.ends EV_OPAMP');
  for (const s of skipped) lines.push(`* not exported: ${s}`);
  lines.push(...models.values(), '.op', '.end');
  return { text: lines.join('\n') + '\n', skipped };
}

// ---------------------------------------------------------------- import

const SUFFIX: [RegExp, number][] = [[/^meg/i, 1e6], [/^t/i, 1e12], [/^g/i, 1e9], [/^k/i, 1e3], [/^mil/i, 25.4e-6], [/^m/i, 1e-3], [/^(u|µ)/i, 1e-6], [/^n/i, 1e-9], [/^p/i, 1e-12], [/^f/i, 1e-15]];
/** SPICE number: 4.7k, 10u, 1meg, 2.2e-9, 100nF (the unit letters after the scale are ignored). */
export function spiceNumber(s: string): number {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(.*)$/i.exec(s.trim());
  if (!m) return NaN;
  let v = Number(m[1]);
  const rest = m[2];
  for (const [re, k] of SUFFIX) if (re.test(rest)) { v *= k; break; }
  return v;
}

export interface SpiceImport { doc: CircuitDoc; skipped: { line: number; text: string; why: 'unsupported' | 'bad' }[] }

interface Item { type: PartType; props: CPart['props']; pins: [string, string][] /* [pin id, node] */ }

/** Parse a netlist into a new circuit. Node `0` (or `gnd`) is the reference. */
export function importSpice(text: string): SpiceImport {
  const raw = text.replace(/\r/g, '').split('\n');
  // Join continuation lines (+ at the start) and keep the line number of the first.
  const cards: { n: number; t: string }[] = [];
  raw.forEach((l, i) => {
    const t = l.trim();
    // The first line is the title (SPICE rule), unless it is clearly a component card (a pasted netlist without a title).
    if (i === 0 && t && !/^[.*]/.test(t) && !/^[rclvdqm]\w*(\s+\S+){3,}$/i.test(t)) return;
    if (t.startsWith('+') && cards.length) cards[cards.length - 1].t += ' ' + t.slice(1);
    else cards.push({ n: i + 1, t });
  });
  const skipped: SpiceImport['skipped'] = [];
  const models = new Map<string, { kind: string; params: Record<string, number> }>();
  let inSub = false;
  for (const c of cards) {
    const t = c.t.replace(/;.*$/, '').trim();
    const m = /^\.model\s+(\S+)\s+(\w+)\s*\(?([^)]*)\)?/i.exec(t);
    if (m) {
      const params: Record<string, number> = {};
      for (const kv of m[3].split(/[\s,]+/)) { const [k, v] = kv.split('='); if (k && v) params[k.toUpperCase()] = spiceNumber(v); }
      models.set(m[1].toUpperCase(), { kind: m[2].toUpperCase(), params });
    }
  }
  // A generator exported by Elecvocad is a source plus its 50 Ω output resistor `R…_OUT` from an internal node `…_int`:
  // the funcgen part already has that resistance, so the resistor is dropped and the internal node joins the output.
  const alias = new Map<string, string>();
  for (const c of cards) { const m = /^R\S*_OUT\s+(\S+_int)\s+(\S+)/i.exec(c.t.trim()); if (m) alias.set(m[1].toUpperCase(), m[2]); }
  const items: Item[] = [];
  for (const c of cards) {
    const t = c.t.replace(/[;$].*$/, '').trim();
    if (!t || t.startsWith('*')) continue;
    // Inline note (`; voltmeter`, `; ammeter`) written by the export.
    const note = /[;$]\s*(\w+)/.exec(c.t)?.[1]?.toLowerCase();
    if (/^R\S*_OUT\s+\S+_int\s/i.test(t)) continue;
    if (/^\.subckt/i.test(t)) { inSub = true; skipped.push({ line: c.n, text: t, why: 'unsupported' }); continue; }
    if (/^\.ends/i.test(t)) { inSub = false; continue; }
    if (inSub) continue;
    if (t.startsWith('.')) { if (!/^\.(model|end|op|tran|ac|dc|title|option|options)\b/i.test(t)) skipped.push({ line: c.n, text: t, why: 'unsupported' }); continue; }
    const tok = t.split(/\s+/), letter = tok[0][0].toUpperCase();
    const bad = () => skipped.push({ line: c.n, text: t, why: 'bad' });
    const val = (s: string | undefined) => (s === undefined ? NaN : spiceNumber(s));
    switch (letter) {
      case 'R': { const v = val(tok[3]); if (tok.length < 4 || !(v > 0)) { bad(); break; } if (note === 'voltmeter') { items.push({ type: 'voltmeter', props: {}, pins: [['pos', tok[1]], ['neg', tok[2]]] }); break; } items.push({ type: 'resistor', props: { ohms: v }, pins: [['p1', tok[1]], ['p2', tok[2]]] }); break; }
      case 'C': { const v = val(tok[3]); if (tok.length < 4 || !(v > 0)) { bad(); break; } items.push({ type: 'capacitor', props: { farads: v }, pins: [['p1', tok[1]], ['p2', tok[2]]] }); break; }
      case 'L': { const v = val(tok[3]); if (tok.length < 4 || !(v > 0)) { bad(); break; } items.push({ type: 'inductor', props: { henries: v }, pins: [['p1', tok[1]], ['p2', tok[2]]] }); break; }
      case 'V': {
        if (tok.length < 4) { bad(); break; }
        const rest = tok.slice(3).join(' ');
        const sin = /SIN\s*\(\s*(\S+)\s+(\S+)\s+(\S+)/i.exec(rest), pulse = /PULSE\s*\(\s*(\S+)\s+(\S+)(?:\s+\S+){4}\s+(\S+)/i.exec(rest);
        if (sin) { items.push({ type: 'funcgen', props: { wave: 'sine', offset: val(sin[1]), amp: val(sin[2]), freq: val(sin[3]) }, pins: [['pos', tok[1]], ['neg', tok[2]]] }); break; }
        if (pulse) { const lo = val(pulse[1]), hi = val(pulse[2]); items.push({ type: 'funcgen', props: { wave: 'square', offset: (lo + hi) / 2, amp: Math.abs(hi - lo) / 2, freq: 1 / val(pulse[3]) }, pins: [['pos', tok[1]], ['neg', tok[2]]] }); break; }
        const dc = /^(?:DC\s+)?(\S+)/i.exec(rest);
        const v = dc ? val(dc[1]) : NaN;
        if (!Number.isFinite(v)) { bad(); break; }
        // A 0 V source is how SPICE measures a current: it becomes an ammeter.
        if (v === 0 && (note === 'ammeter' || !/\bAC\b/i.test(rest))) { items.push({ type: 'ammeter', props: {}, pins: [['pos', tok[1]], ['neg', tok[2]]] }); break; }
        const flip = v < 0;
        items.push({ type: 'psu', props: { volts: Math.min(30, Math.abs(v)), ilim: 3 }, pins: [['pos', flip ? tok[2] : tok[1]], ['neg', flip ? tok[1] : tok[2]]] });
        break;
      }
      case 'D': {
        if (tok.length < 4) { bad(); break; }
        const md = models.get(tok[3].toUpperCase());
        const bv = md?.params.BV;
        const led = /^DLED_([A-Z]+)$/i.exec(tok[3])?.[1]?.toLowerCase();
        if (led && led in LED_VF) { items.push({ type: 'led', props: { color: led }, pins: [['a', tok[1]], ['k', tok[2]]] }); break; }
        items.push(bv && bv > 0 ? { type: 'zener', props: { vz: bv }, pins: [['a', tok[1]], ['k', tok[2]]] } : { type: 'diode', props: {}, pins: [['a', tok[1]], ['k', tok[2]]] });
        break;
      }
      case 'Q': {
        if (tok.length < 5) { bad(); break; }
        const md = models.get(tok[4].toUpperCase());
        const pnp = md?.kind === 'PNP';
        items.push({ type: pnp ? 'pnp' : 'npn', props: { beta: Math.min(1000, Math.max(10, md?.params.BF ?? 100)) }, pins: [['c', tok[1]], ['b', tok[2]], ['e', tok[3]]] });
        break;
      }
      case 'M': {
        if (tok.length < 6) { bad(); break; }
        const md = models.get(tok[5].toUpperCase());
        if (md?.kind === 'PMOS') { skipped.push({ line: c.n, text: t, why: 'unsupported' }); break; }
        items.push({ type: 'nmos', props: { vth: Math.min(10, Math.max(0.3, Math.abs(md?.params.VTO ?? 2))) }, pins: [['d', tok[1]], ['g', tok[2]], ['s', tok[3]]] });
        break;
      }
      default: skipped.push({ line: c.n, text: t, why: 'unsupported' });
    }
  }
  for (const it of items) it.pins = it.pins.map(([pin, node]) => [pin, alias.get(node.toUpperCase()) ?? node]);
  return { doc: layout(items), skipped };
}

/** Parts on a grid (six per row) and, per node, a chain of wires through its pins. */
function layout(items: Item[]): CircuitDoc {
  const parts: CPart[] = [], wires: CWire[] = [];
  const byNode = new Map<string, Pt[]>();
  items.forEach((it, i) => {
    const p: CPart = { id: newId('p'), type: it.type, x: 4 + (i % 6) * 12, y: 10 + Math.floor(i / 6) * 14, rot: 0, props: { ...CATALOG[it.type].defaults, ...it.props } };
    parts.push(p);
    const pins = new Map(pinsOf(p).map((q) => [q.id, pinWorld(p, q)]));
    for (const [pin, node] of it.pins) {
      const key = /^(0|gnd)$/i.test(node) ? '0' : node.toUpperCase();
      const at = pins.get(pin);
      if (at) byNode.set(key, [...(byNode.get(key) ?? []), at]);
    }
  });
  // One horizontal lane per node below all the parts: down from each pin, across, up to the next pin.
  const bottom = Math.max(0, ...parts.map((p) => p.y)) + 3;
  let lane = 0;
  for (const [key, pts] of byNode) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const y = bottom + 0.6 * lane++;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      wires.push({ id: newId('w'), a, b, bends: [[a[0], y], [b[0], y]], color: key === '0' ? 0 : 2 + (lane % 6) });
    }
  }
  return { v: 1, parts, wires };
}
