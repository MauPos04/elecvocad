/**
 * PCB document stored in the circuit (`doc.pcb`, 1.5.0, ADR 0015; extended in 1.10.0, ADR 0020): types, defaults and
 * validation, no other imports. Every 1.10.0 field is optional, so boards saved by 1.5.0 … 1.9.0 open unchanged.
 */
import type { Rot } from '../model';

export type Layer = 'F' | 'B';
export type XY = [number, number];
/** Footprint placement; `side` (1.10.0) puts the part on the bottom of the board, mirrored. */
export interface PcbPlace { x: number; y: number; rot: Rot; side?: Layer }
export interface PcbTrack { id: string; layer: Layer; w: number; pts: XY[] }
/** Plated via joining the two copper layers (1.10.0): `d` is the copper ring diameter, `drill` the hole. */
export interface PcbVia { id: string; x: number; y: number; d: number; drill: number }
/** A pad that names a net in a stable way: the part id (footprint key) and its pin id. */
export interface NetAnchor { key: string; pin: string }
/** Copper pour (1.10.0): a polygon filled with the copper of one net, kept `clearance` away from other nets. */
export interface PcbPour { id: string; layer: Layer; net: NetAnchor; pts: XY[]; clearance?: number }
/** Rule area (keep-out, 1.10.0): what must stay out of the polygon on the given layers. */
export interface PcbKeepout { id: string; pts: XY[]; layers: Layer[]; tracks: boolean; vias: boolean; pours: boolean }
export interface PcbRules { clearance: number; minWidth: number; edge: number }
export interface PcbDoc {
  v: 1; w: number; h: number; place: Record<string, PcbPlace>; tracks: PcbTrack[]; rules: PcbRules;
  vias?: PcbVia[]; pours?: PcbPour[]; keepouts?: PcbKeepout[];
  /** Teardrops where tracks meet round pads and vias (generated, not stored as copper). */
  teardrops?: boolean;
  /** Four M3 mounting holes (non-plated), 4 mm in from each corner. */
  mountHoles?: boolean;
}

export const HEADER_KEY = 'header';
export const PCB_GRID = 1.27;
export const DEFAULT_RULES: PcbRules = { clearance: 0.25, minWidth: 0.25, edge: 0.5 };
export const TRACK_WIDTHS = [0.25, 0.4, 0.5, 0.8, 1, 1.5, 2, 3];
export const VIA_DEFAULT = { d: 0.9, drill: 0.45 };
export const POUR_CLEARANCE = 0.4;
export const MOUNT_HOLE = { inset: 4, drill: 3.2 };
export const BOARD_MIN = 10, BOARD_MAX = 300;
export function emptyPcb(): PcbDoc { return { v: 1, w: 60, h: 40, place: {}, tracks: [], rules: { ...DEFAULT_RULES } }; }

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isLayer = (v: unknown) => v === 'F' || v === 'B';
const isPts = (v: unknown, min: number) => Array.isArray(v) && v.length >= min && v.length <= 2000 && v.every((q) => Array.isArray(q) && q.length === 2 && q.every(num));

/** Mounting hole centres (board coordinates) when `mountHoles` is on and the board is large enough. */
export function mountHoles(p: PcbDoc): XY[] {
  if (!p.mountHoles || p.w < 2 * MOUNT_HOLE.inset + 6 || p.h < 2 * MOUNT_HOLE.inset + 6) return [];
  const i = MOUNT_HOLE.inset;
  return [[i, i], [p.w - i, i], [p.w - i, p.h - i], [i, p.h - i]];
}

/** Validate the optional `pcb` field of a saved circuit (throws on a malformed one). */
export function validatePcb(raw: unknown): PcbDoc {
  const fail = (m: string): never => { throw new Error(`pcb: ${m}`); };
  const r = raw as Partial<PcbDoc> | null;
  if (!r || typeof r !== 'object' || r.v !== 1) fail('unsupported');
  if (!num(r!.w) || !num(r!.h) || r!.w! < BOARD_MIN || r!.h! < BOARD_MIN || r!.w! > BOARD_MAX || r!.h! > BOARD_MAX) fail('bad size');
  if (!r!.place || typeof r!.place !== 'object') fail('bad placement');
  for (const p of Object.values(r!.place!)) if (!p || !num(p.x) || !num(p.y) || ![0, 90, 180, 270].includes(p.rot) || (p.side !== undefined && !isLayer(p.side))) fail('bad placement');
  if (!Array.isArray(r!.tracks)) fail('bad tracks');
  for (const t of r!.tracks!) if (!t || typeof t.id !== 'string' || !isLayer(t.layer) || !num(t.w) || t.w <= 0 || !isPts(t.pts, 2)) fail('bad track');
  if (r!.vias !== undefined) {
    if (!Array.isArray(r!.vias)) fail('bad vias');
    for (const v of r!.vias!) if (!v || typeof v.id !== 'string' || !num(v.x) || !num(v.y) || !num(v.d) || !num(v.drill) || v.drill <= 0 || v.d <= v.drill) fail('bad via');
  }
  if (r!.pours !== undefined) {
    if (!Array.isArray(r!.pours)) fail('bad pours');
    for (const q of r!.pours!) if (!q || typeof q.id !== 'string' || !isLayer(q.layer) || !q.net || typeof q.net.key !== 'string' || typeof q.net.pin !== 'string' || !isPts(q.pts, 3) || (q.clearance !== undefined && !(num(q.clearance) && q.clearance >= 0))) fail('bad pour');
  }
  if (r!.keepouts !== undefined) {
    if (!Array.isArray(r!.keepouts)) fail('bad keep-outs');
    for (const k of r!.keepouts!) if (!k || typeof k.id !== 'string' || !isPts(k.pts, 3) || !Array.isArray(k.layers) || !k.layers.length || !k.layers.every(isLayer) || typeof k.tracks !== 'boolean' || typeof k.vias !== 'boolean' || typeof k.pours !== 'boolean') fail('bad keep-out');
  }
  if (r!.teardrops !== undefined && typeof r!.teardrops !== 'boolean') fail('bad teardrops');
  if (r!.mountHoles !== undefined && typeof r!.mountHoles !== 'boolean') fail('bad mounting holes');
  const rules = { ...DEFAULT_RULES, ...(r!.rules ?? {}) };
  if (![rules.clearance, rules.minWidth, rules.edge].every((v) => num(v) && v >= 0)) fail('bad rules');
  return { ...(r as PcbDoc), rules };
}
