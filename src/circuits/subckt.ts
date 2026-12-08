/**
 * Subcircuits and hierarchical sheets (1.8.0). A definition is a small circuit (its own sheet) whose `port` parts
 * are the connections to the outside. An instance is a `subckt` part with one pin per port. For simulation,
 * analysis, SPICE export and the bill of materials the document is flattened: each instance is replaced by a copy of
 * its definition, moved far from the drawing, with a wire from every instance pin to the matching port inside.
 */
import type { CircuitDoc, CPart, CWire, Pt, SubcktDef } from './model';
import { pinWorld, pinsOf } from './catalog';

export type { SubcktDef };

/** Nesting deeper than this is ignored (and reported by `subcktProblems`). */
export const MAX_DEPTH = 4;
/** Where flattened copies go: far right of any drawing, one column per copy. */
const FAR_X = 100_000, COPY_W = 4_000;

/** Port name: letters, digits and _ (max 12 characters); empty becomes "P". */
export const cleanPort = (s: unknown) => String(s ?? '').trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 12) || 'P';

/** Port names of a definition, top to bottom then left to right (duplicates get a suffix). */
export function portsOf(def: Pick<SubcktDef, 'parts'>): string[] {
  const ports = def.parts.filter((p) => p.type === 'port').sort((a, b) => a.y - b.y || a.x - b.x);
  const seen = new Set<string>();
  return ports.map((p) => {
    let n = cleanPort(p.props.name), k = 2;
    const base = n;
    while (seen.has(n)) n = `${base}${k++}`;
    seen.add(n);
    return n;
  });
}
/** The port part behind each port name (same order as `portsOf`). */
function portParts(def: SubcktDef): [string, CPart][] {
  const names = portsOf(def);
  const ports = def.parts.filter((p) => p.type === 'port').sort((a, b) => a.y - b.y || a.x - b.x);
  return ports.map((p, i) => [names[i], p]);
}

export const hasSubckts = (doc: CircuitDoc) => doc.parts.some((p) => p.type === 'subckt');
export const defOf = (doc: CircuitDoc, p: CPart): SubcktDef | undefined => doc.subckts?.find((d) => d.id === p.props.def);

/** Replace every instance by a copy of its definition (recursively, up to MAX_DEPTH). Returns `doc` itself when there is nothing to do. */
export function flattenDoc(doc: CircuitDoc): CircuitDoc {
  if (!hasSubckts(doc)) return doc;
  let copy = 0;
  // Ids inside a copy are `instance/inner` (nested: `outer/inner/part`); the sheet's own parts keep their ids.
  const expand = (parts: CPart[], wires: CWire[], prefix: string, depth: number): { parts: CPart[]; wires: CWire[] } => {
    const outP: CPart[] = [], outW: CWire[] = wires.map((w) => (prefix ? { ...w, id: prefix + w.id } : w));
    for (const p of parts) {
      if (p.type !== 'subckt') { outP.push(prefix ? { ...p, id: prefix + p.id } : p); continue; }
      const def = defOf(doc, p);
      if (!def || depth >= MAX_DEPTH) continue;
      const dx = FAR_X + COPY_W * ++copy;
      const moved = (pt: Pt): Pt => [pt[0] + dx, pt[1]];
      const inner = expand(def.parts.map((q) => ({ ...q, x: q.x + dx })), def.wires.map((w) => ({ ...w, a: moved(w.a), b: moved(w.b), bends: w.bends.map(moved) })),
        `${prefix}${p.id}/`, depth + 1);
      outP.push(...inner.parts);
      outW.push(...inner.wires);
      const pins = new Map(pinsOf(p).map((pin) => [pin.id, pinWorld(p, pin)]));
      for (const [name, port] of portParts(def)) {
        const outer = pins.get(name);
        if (!outer) continue;
        const shifted = { ...port, x: port.x + dx };
        outW.push({ id: `${prefix}${p.id}/~${name}`, a: outer, b: pinWorld(shifted, pinsOf(shifted)[0]), bends: [], color: 0 });
      }
    }
    return { parts: outP, wires: outW };
  };
  const r = expand(doc.parts, doc.wires, '', 0);
  return { ...doc, parts: r.parts, wires: r.wires };
}

/** Id of the part drawn on the sheet for a (possibly flattened) part id. */
export const outerId = (id: string) => { const i = id.indexOf('/'); return i < 0 ? id : id.slice(0, i); };

/** Problems that stop a selection from becoming a subcircuit: no port, a board inside, or nothing selected. */
export function makeProblems(parts: CPart[]): ('noPort' | 'board' | 'empty')[] {
  const out: ('noPort' | 'board' | 'empty')[] = [];
  if (!parts.length) return ['empty'];
  if (!parts.some((p) => p.type === 'port')) out.push('noPort');
  if (parts.some((p) => p.type === 'ev1' || p.type === 'breadboard_full' || p.type === 'breadboard_half')) out.push('board');
  return out;
}

/** Definitions used by `def` (directly or through nested instances), without `def` itself. */
export function depsOf(all: SubcktDef[], def: SubcktDef, seen = new Set<string>()): SubcktDef[] {
  const out: SubcktDef[] = [];
  for (const p of def.parts) {
    if (p.type !== 'subckt') continue;
    const d = all.find((x) => x.id === p.props.def);
    if (!d || seen.has(d.id) || d.id === def.id) continue;
    seen.add(d.id);
    out.push(d, ...depsOf(all, d, seen));
  }
  return out;
}

/** A definition uses itself (directly or through others): it could never be flattened. */
export function isRecursive(all: SubcktDef[], def: SubcktDef): boolean {
  const walk = (d: SubcktDef, path: Set<string>): boolean => {
    for (const p of d.parts) {
      if (p.type !== 'subckt') continue;
      if (path.has(String(p.props.def))) return true;
      const next = all.find((x) => x.id === p.props.def);
      if (next && walk(next, new Set([...path, next.id]))) return true;
    }
    return false;
  };
  return walk(def, new Set([def.id]));
}

/** Every instance (on the sheet and inside definitions) gets the port list of its definition. */
export function syncInstances(doc: CircuitDoc): CircuitDoc {
  const defs = doc.subckts ?? [];
  if (!defs.length) return doc;
  const fix = (parts: CPart[]) => {
    let changed = false;
    const out = parts.map((p) => {
      if (p.type !== 'subckt') return p;
      const d = defs.find((x) => x.id === p.props.def);
      const ports = d ? portsOf(d).join(',') : String(p.props.ports ?? '');
      if (ports === p.props.ports) return p;
      changed = true;
      return { ...p, props: { ...p.props, ports } };
    });
    return changed ? out : parts;
  };
  const parts = fix(doc.parts);
  const subckts = defs.map((d) => { const ps = fix(d.parts); return ps === d.parts ? d : { ...d, parts: ps }; });
  return parts === doc.parts && subckts.every((d, i) => d === defs[i]) ? doc : { ...doc, parts, subckts };
}

/** The sheet of a definition, edited like a circuit (it carries every definition so nested blocks can be shown and entered). */
export const sheetDoc = (parent: CircuitDoc, def: SubcktDef): CircuitDoc => ({ v: 1, parts: def.parts, wires: def.wires, subckts: parent.subckts });

/** Write an edited sheet back into its parent document. */
export function mergeSheet(parent: CircuitDoc, defId: string, sheet: CircuitDoc): CircuitDoc {
  const subckts = (sheet.subckts ?? parent.subckts ?? []).map((d) => (d.id === defId ? { ...d, parts: sheet.parts, wires: sheet.wires } : d));
  return syncInstances({ ...parent, subckts });
}

const ptKey = (p: Pt) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;

/**
 * Turn the selected parts into a new definition and one instance in their place. Wires between selected parts go
 * inside; a wire from outside that ends on a port is moved to the instance pin of that port; other wires that cross
 * the boundary are removed. Returns the problems instead when the selection cannot become a block.
 */
export function makeSubckt(doc: CircuitDoc, partIds: string[], wireIds: string[], id: string, instId: string, name: string):
  { doc: CircuitDoc; def: SubcktDef; instance: CPart } | { problems: ReturnType<typeof makeProblems> } {
  const sel = new Set(partIds);
  const parts = doc.parts.filter((p) => sel.has(p.id));
  const problems = makeProblems(parts);
  if (problems.length) return { problems };
  // Inner wires: selected ones, then (until nothing changes) every wire whose two ends touch selected pins or inner wires.
  const pts = new Set<string>();
  for (const p of parts) for (const q of pinsOf(p)) pts.add(ptKey(pinWorld(p, q)));
  const inner = new Set(wireIds.filter((w) => doc.wires.some((x) => x.id === w)));
  for (const w of doc.wires) if (inner.has(w.id)) { pts.add(ptKey(w.a)); pts.add(ptKey(w.b)); }
  for (let grow = true; grow;) {
    grow = false;
    for (const w of doc.wires) if (!inner.has(w.id) && pts.has(ptKey(w.a)) && pts.has(ptKey(w.b))) { inner.add(w.id); grow = true; }
  }
  const def: SubcktDef = { id, name, parts, wires: doc.wires.filter((w) => inner.has(w.id)) };
  const ports = portsOf(def);
  const xs = parts.map((p) => p.x), ys = parts.map((p) => p.y);
  const instance: CPart = { id: instId, type: 'subckt', x: Math.round(Math.min(...xs)), y: Math.round(Math.max(...ys)), rot: 0, props: { def: id, name, ports: ports.join(',') } };
  const instPin = new Map(pinsOf(instance).map((q) => [q.id, pinWorld(instance, q)]));
  const portAt = new Map(portParts(def).map(([n, p]) => [ptKey(pinWorld(p, pinsOf(p)[0])), n]));
  const wires: CWire[] = [];
  for (const w of doc.wires) {
    if (inner.has(w.id)) continue;
    const na = portAt.get(ptKey(w.a)), nb = portAt.get(ptKey(w.b));
    const touches = pts.has(ptKey(w.a)) || pts.has(ptKey(w.b));
    if (!touches) { wires.push(w); continue; }
    if (na && !pts.has(ptKey(w.b))) wires.push({ ...w, a: instPin.get(na)!, bends: [] });
    else if (nb && !pts.has(ptKey(w.a))) wires.push({ ...w, b: instPin.get(nb)!, bends: [] });
  }
  const out: CircuitDoc = { ...doc, parts: [...doc.parts.filter((p) => !sel.has(p.id)), instance], wires, subckts: [...(doc.subckts ?? []), def] };
  return { doc: out, def, instance };
}
