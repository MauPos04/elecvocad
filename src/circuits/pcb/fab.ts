/**
 * Assembly and test outputs (1.10.0, ADR 0020), written by our own code from the published format descriptions:
 * a pick-and-place (centroid) CSV and an IPC-D-356 netlist for bare-board electrical test. Coordinates are in
 * millimetres from the board's bottom-left corner with y up, the same origin as the Gerber files.
 * Neither file has been checked by an assembler or a test house.
 */
import { APP_VERSION } from '../../config';
import { bomValue } from '../bom';
import { connectivity, type Board, type BoardPad, type Connectivity } from './board';

const mm = (v: number) => (Math.round(v * 1000) / 1000).toFixed(3);
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export interface PlaceRow { ref: string; value: string; pkg: string; x: number; y: number; rot: number; side: 'Top' | 'Bottom'; mount: 'SMD' | 'THT' }

/** One row per footprint: centre of its pads, rotation (counter-clockwise, as seen from the top) and side. */
export function pickPlaceRows(b: Board): PlaceRow[] {
  return b.fps.map((f) => {
    const xs = f.pads.map((p) => p.X), ys = f.pads.map((p) => p.Y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    // The editor turns clockwise on screen with y down; seen from the top with y up that is clockwise too, so negate.
    const rot = (360 - f.place.rot) % 360;
    return { ref: f.ref, value: f.part ? bomValue(f.part) : f.label, pkg: f.fp.name, x: cx, y: b.pcb.h - cy, rot, side: f.side === 'B' ? 'Bottom' : 'Top', mount: f.fp.smd ? 'SMD' : 'THT' };
  });
}
export function pickPlaceCsv(b: Board): string {
  const head = 'Designator,Value,Package,Mid X (mm),Mid Y (mm),Rotation,Layer,Mount';
  const rows = pickPlaceRows(b).map((r) => [r.ref, r.value, r.pkg, mm(r.x), mm(r.y), String(r.rot), r.side, r.mount].map(csvCell).join(','));
  return [head, ...rows, ''].join('\n');
}

/** IPC-D-356 net name: up to 14 characters, letters, digits and - _ + / . only. */
export function ipcNetName(name: string, net: number): string {
  const clean = name.replace(/[^A-Za-z0-9\-_+/.]/g, '_').slice(0, 14);
  return clean || `N${String(net).padStart(5, '0')}`;
}
const pad = (s: string, n: number) => s.slice(0, n).padEnd(n, ' ');
/** Signed coordinate field: sign and 6 digits in thousandths of a millimetre. */
const coordField = (v: number) => `${v < 0 ? '-' : '+'}${String(Math.min(999999, Math.round(Math.abs(v) * 1000))).padStart(6, '0')}`;
const dimField = (v: number) => String(Math.min(9999, Math.round(v * 1000))).padStart(4, '0');

/**
 * One fixed-column test record (80 columns): op code 317 (through hole) or 327 (surface mount), net name (4–17),
 * reference (21–26), '-', pin (28–31), mid-point flag (32), hole D + size and plating (33–38), access A00/A01/A02 (39–41),
 * X and Y (42–57), feature size (58–67), rotation (68–71), solder mask (72–73).
 */
export function ipcRecord(op: '317' | '327', net: string, ref: string, pin: string, drill: number, access: 0 | 1 | 2, x: number, y: number, w: number, h: number, rot: number, mask: 0 | 1 | 2 | 3): string {
  const hole = drill > 0 ? `D${dimField(drill)}P` : '      ';
  const line = `${op}${pad(net, 14)}   ${pad(ref, 6)}-${pad(pin, 4)} ${hole}A0${access}X${coordField(x)}Y${coordField(y)}X${dimField(w)}Y${dimField(h)}R${String(rot % 360).padStart(3, '0')} S${mask}`;
  return line.padEnd(80, ' ');
}

/** IPC-D-356 netlist (metric units): every pad with its net; vias as test points of their net. */
export function ipcD356(b: Board, title: string, con: Connectivity = connectivity(b)): string {
  const out = [
    `C  Elecvocad ${APP_VERSION} IPC-D-356 netlist (not verified by a test house)`.padEnd(80, ' '),
    `P  JOB   ${title.replace(/[^\x20-\x7e]/g, '_').slice(0, 60)}`.padEnd(80, ' '),
    'P  CODE  00'.padEnd(80, ' '),
    'P  UNITS CUST 1'.padEnd(80, ' '),
    'P  DIM   N'.padEnd(80, ' '),
    'P  VER   IPC-D-356'.padEnd(80, ' '),
    'P  IMAGE PRIMARY'.padEnd(80, ' '),
    'C'.padEnd(80, ' '),
  ];
  const netName = (net: number, p?: BoardPad) => (net < 0 ? 'N/C' : ipcNetName(b.netNames.get(net) ?? (p ? `${p.ref}-${p.num}` : ''), net));
  for (const f of b.fps) for (const p of f.pads) {
    const side: 0 | 1 | 2 = p.smd ? (f.side === 'B' ? 2 : 1) : 0;
    out.push(ipcRecord(p.smd ? '327' : '317', netName(p.net, p), f.ref, String(p.num), p.drill, side, p.X, b.pcb.h - p.Y, p.W, p.H, (360 - f.place.rot) % 360, p.smd ? (side === 2 ? 2 : 1) : 3));
  }
  b.vias.forEach((v, i) => out.push(ipcRecord('317', netName(con.viaNet[i]), 'VIA', '', v.drill, 0, v.x, b.pcb.h - v.y, v.d, 0, 0, 0)));
  out.push('999'.padEnd(80, ' '), '');
  return out.join('\n');
}
