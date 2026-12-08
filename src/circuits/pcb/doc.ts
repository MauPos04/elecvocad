/** PCB document stored in the circuit (`doc.pcb`, 1.5.0, ADR 0015): types, defaults and validation, no other imports. */
import type { Rot } from '../model';

export type Layer = 'F' | 'B';
export type XY = [number, number];
export interface PcbPlace { x: number; y: number; rot: Rot }
export interface PcbTrack { id: string; layer: Layer; w: number; pts: XY[] }
export interface PcbRules { clearance: number; minWidth: number; edge: number }
export interface PcbDoc { v: 1; w: number; h: number; place: Record<string, PcbPlace>; tracks: PcbTrack[]; rules: PcbRules }

export const HEADER_KEY = 'header';
export const PCB_GRID = 1.27;
export const DEFAULT_RULES: PcbRules = { clearance: 0.25, minWidth: 0.25, edge: 0.5 };
export const TRACK_WIDTHS = [0.25, 0.4, 0.5, 0.8, 1, 1.5, 2, 3];
export const BOARD_MIN = 10, BOARD_MAX = 300;
export function emptyPcb(): PcbDoc { return { v: 1, w: 60, h: 40, place: {}, tracks: [], rules: { ...DEFAULT_RULES } }; }

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
/** Validate the optional `pcb` field of a saved circuit (throws on a malformed one). */
export function validatePcb(raw: unknown): PcbDoc {
  const fail = (m: string): never => { throw new Error(`pcb: ${m}`); };
  const r = raw as Partial<PcbDoc> | null;
  if (!r || typeof r !== 'object' || r.v !== 1) fail('unsupported');
  if (!num(r!.w) || !num(r!.h) || r!.w! < BOARD_MIN || r!.h! < BOARD_MIN || r!.w! > BOARD_MAX || r!.h! > BOARD_MAX) fail('bad size');
  if (!r!.place || typeof r!.place !== 'object') fail('bad placement');
  for (const p of Object.values(r!.place!)) if (!p || !num(p.x) || !num(p.y) || ![0, 90, 180, 270].includes(p.rot)) fail('bad placement');
  if (!Array.isArray(r!.tracks)) fail('bad tracks');
  for (const t of r!.tracks!) if (!t || typeof t.id !== 'string' || (t.layer !== 'F' && t.layer !== 'B') || !num(t.w) || t.w <= 0 || !Array.isArray(t.pts) || t.pts.length < 2 || !t.pts.every((q) => Array.isArray(q) && q.length === 2 && q.every(num))) fail('bad track');
  const rules = { ...DEFAULT_RULES, ...(r!.rules ?? {}) };
  if (![rules.clearance, rules.minWidth, rules.edge].every((v) => num(v) && v >= 0)) fail('bad rules');
  return { ...(r as PcbDoc), rules };
}

