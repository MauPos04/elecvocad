/**
 * Bill of materials (1.8.0): reference designators, value, package and quantity, grouped by value or one row per
 * part. Parts inside subcircuits are listed (the document is flattened); sheet ports are not components.
 */
import { APP_ID } from '../config';
import { CATALOG, formatValue } from './catalog';
import { getLang } from '../ui/i18n';
import { ledName, partName } from './i18n';
import type { CircuitDoc, CPart, PartType } from './model';
import { footprintOf } from './pcb/footprints';
import { flattenDoc } from './subckt';
import { zenerVolts } from './variants';

export type BomColumn = 'ref' | 'name' | 'qty' | 'type' | 'value' | 'package';
export const BOM_COLUMNS: BomColumn[] = ['ref', 'name', 'qty', 'type', 'value', 'package'];
export interface BomOptions { group: boolean; instruments: boolean; columns: BomColumn[] }
/** The 1.0 list: grouped, without instruments, the four original columns. */
export const BOM_DEFAULT: BomOptions = { group: true, instruments: false, columns: ['name', 'qty', 'type', 'value'] };
export interface BomRow { refs: string[]; name: string; qty: number; type: PartType; value: string; pkg: string }

/** Prefix of parts without a footprint (off-board): boards A, breadboards BB, instruments TP, others X. */
const offPrefix = (p: CPart) => (p.type === 'ev1' ? 'A' : p.type.startsWith('breadboard') ? 'BB' : CATALOG[p.type].category === 'instrument' ? 'TP' : 'X');

/** Value shown for a part: resistance, capacitance, inductance, colour or voltage, '' when the part has none. */
export function bomValue(p: CPart): string {
  const lang = getLang(), d = CATALOG[p.type].defaults;
  switch (p.type) {
    case 'resistor': case 'pot': return formatValue(Number(p.props.ohms ?? d.ohms ?? 1000), 'Ω', lang);
    case 'capacitor': return formatValue(Number(p.props.farads ?? d.farads ?? 10e-6), 'F', lang);
    case 'inductor': return formatValue(Number(p.props.henries ?? d.henries ?? 10e-3), 'H', lang);
    case 'led': return ledName(String(p.props.color ?? 'red'));
    case 'zener': return `${zenerVolts(p.props.vz)} V`;
    case 'battery_aa': return `${p.props.count ?? 1} × AA`;
    case 'psu': return `${Number(p.props.volts ?? d.volts ?? 5)} V`;
    default: return '';
  }
}

export function buildBom(sheet: CircuitDoc, opts: BomOptions = BOM_DEFAULT): BomRow[] {
  const doc = flattenDoc(sheet);
  const counters = new Map<string, number>();
  const rows = new Map<string, BomRow>();
  for (const p of doc.parts) {
    if (p.type === 'port' || p.type === 'multimeter') continue;
    if (!opts.instruments && CATALOG[p.type].category === 'instrument') continue;
    const fp = footprintOf(p);
    const prefix = fp?.prefix ?? offPrefix(p);
    const n = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, n);
    const value = bomValue(p), pkg = fp?.name ?? '';
    const name = `${partName(p.type)}${value ? ` ${value}` : ''}`;
    const key = opts.group ? `${name}\u0000${pkg}` : p.id;
    const r = rows.get(key) ?? { refs: [], name, qty: 0, type: p.type, value, pkg };
    r.refs.push(`${prefix}${n}`);
    r.qty++;
    rows.set(key, r);
  }
  const list = [...rows.values()];
  return opts.group ? list.sort((a, b) => a.name.localeCompare(b.name)) : list;
}

const HEAD: Record<'es' | 'en', Record<BomColumn, string>> = {
  es: { ref: 'Referencia', name: 'Nombre', qty: 'Cantidad', type: 'Componente', value: 'Valor', package: 'Encapsulado' },
  en: { ref: 'Reference', name: 'Name', qty: 'Quantity', type: 'Component', value: 'Value', package: 'Package' },
};
export const bomHeader = (c: BomColumn) => HEAD[getLang() === 'en' ? 'en' : 'es'][c];
export const bomCell = (r: BomRow, c: BomColumn): string => (c === 'ref' ? r.refs.join(' ') : c === 'name' ? r.name : c === 'qty' ? String(r.qty) : c === 'type' ? r.type : c === 'value' ? r.value : r.pkg);

export function bomCsv(rows: BomRow[], columns: BomColumn[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [columns.map(bomHeader).join(','), ...rows.map((r) => columns.map((c) => esc(bomCell(r, c))).join(','))].join('\n') + '\n';
}

/** Saved options (localStorage, per browser); anything unreadable falls back to the default. */
const KEY = `${APP_ID}:bom`;
export function loadBomOptions(): BomOptions {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<BomOptions> | null;
    if (!o) return BOM_DEFAULT;
    const columns = Array.isArray(o.columns) ? BOM_COLUMNS.filter((c) => o.columns!.includes(c)) : BOM_DEFAULT.columns;
    return { group: o.group !== false, instruments: o.instruments === true, columns: columns.length ? columns : BOM_DEFAULT.columns };
  } catch { return BOM_DEFAULT; }
}
export function saveBomOptions(o: BomOptions) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private mode */ } }
