/**
 * Code blocks that create 3D shapes (1.9.0, P-303). The block editor (Blockly, loaded on demand) saves its
 * workspace as JSON; this interpreter walks that JSON directly, so programs run without generating or
 * evaluating any code. Loops, variables and arithmetic, plus one block that adds a shape.
 */
import type { PrimitiveType, Vec3 } from './types';

export interface ShapeSpec { type: PrimitiveType; position: Vec3; size: Vec3; rotation: Vec3; hole: boolean; color: string | null }
export interface RunResult { shapes: ShapeSpec[]; error: string | null; steps: number }

/** Shapes a program may add (the catalogue's basic shapes; text and drawings need their own editors). */
export const BLOCK_SHAPES: PrimitiveType[] = ['box', 'cylinder', 'sphere', 'cone', 'pyramid', 'wedge', 'roof', 'halfsphere', 'torus', 'tube', 'paraboloid', 'polygon', 'star', 'heart', 'gear', 'capsule', 'nut', 'arrow', 'cross'];
export const MAX_SHAPES = 500;
export const MAX_STEPS = 200_000;
/** Shape sizes are kept between these limits (mm). */
const MIN_SIZE = 0.1, MAX_SIZE = 1000;

/* Blockly JSON serialisation (only what the interpreter reads). */
export interface BJBlock { type: string; id?: string; fields?: Record<string, unknown>; inputs?: Record<string, { block?: BJBlock; shadow?: BJBlock }>; next?: { block?: BJBlock } }
export interface BJWorkspace { blocks?: { blocks?: BJBlock[] }; variables?: { id: string; name: string }[] }

class ProgramError extends Error {}

export function runBlocks(ws: BJWorkspace | null | undefined, msg: { tooMany: string; tooLong: string; unknown: string } = { tooMany: 'too many shapes', tooLong: 'program too long', unknown: 'unknown block' }): RunResult {
  const shapes: ShapeSpec[] = [];
  const vars = new Map<string, number>();
  let steps = 0;
  const tick = () => { if (++steps > MAX_STEPS) throw new ProgramError(msg.tooLong); };
  const varId = (f: unknown) => (f && typeof f === 'object' ? String((f as { id?: unknown }).id ?? '') : String(f ?? ''));
  const input = (b: BJBlock, name: string) => b.inputs?.[name]?.block ?? b.inputs?.[name]?.shadow;
  const num = (b: BJBlock | undefined, dflt = 0): number => {
    if (!b) return dflt;
    tick();
    const f = b.fields ?? {};
    switch (b.type) {
      case 'math_number': { const v = Number(f.NUM); return Number.isFinite(v) ? v : 0; }
      case 'variables_get': return vars.get(varId(f.VAR)) ?? 0;
      case 'math_arithmetic': {
        const a = num(input(b, 'A')), c = num(input(b, 'B'));
        switch (f.OP) {
          case 'ADD': return a + c;
          case 'MINUS': return a - c;
          case 'MULTIPLY': return a * c;
          case 'DIVIDE': return c === 0 ? 0 : a / c;
          case 'POWER': return Math.pow(a, c);
          default: return 0;
        }
      }
      case 'math_single': {
        const a = num(input(b, 'NUM'));
        switch (f.OP) {
          case 'ROOT': return a < 0 ? 0 : Math.sqrt(a);
          case 'ABS': return Math.abs(a);
          case 'NEG': return -a;
          default: return a;
        }
      }
      case 'math_trig': {
        const a = (num(input(b, 'NUM')) * Math.PI) / 180;
        return f.OP === 'COS' ? Math.cos(a) : f.OP === 'TAN' ? Math.tan(a) : Math.sin(a);
      }
      case 'math_round': {
        const a = num(input(b, 'NUM'));
        return f.OP === 'ROUNDUP' ? Math.ceil(a) : f.OP === 'ROUNDDOWN' ? Math.floor(a) : Math.round(a);
      }
      case 'math_modulo': { const d = num(input(b, 'DIVISOR')); return d === 0 ? 0 : num(input(b, 'DIVIDEND')) % d; }
      default: throw new ProgramError(`${msg.unknown}: ${b.type}`);
    }
  };
  const run = (first: BJBlock | undefined) => {
    for (let b = first; b; b = b.next?.block) {
      tick();
      const f = b.fields ?? {};
      switch (b.type) {
        case 'ev3d_shape': {
          if (shapes.length >= MAX_SHAPES) throw new ProgramError(msg.tooMany);
          const type = BLOCK_SHAPES.includes(f.SHAPE as PrimitiveType) ? (f.SHAPE as PrimitiveType) : 'box';
          const size = (n: string, d: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.abs(num(input(b!, n), d))));
          const r = (v: number) => Math.round(v * 1000) / 1000;
          shapes.push({
            type,
            position: [r(num(input(b, 'X'))), r(num(input(b, 'Y'))), r(num(input(b, 'Z')))],
            size: [r(size('W', 20)), r(size('D', 20)), r(size('H', 20))],
            rotation: [0, 0, r(num(input(b, 'RZ')))],
            hole: f.HOLE === true || f.HOLE === 'TRUE',
            color: typeof f.COLOR === 'string' && f.COLOR !== 'auto' ? f.COLOR : null,
          });
          break;
        }
        case 'controls_repeat_ext': {
          const n = Math.max(0, Math.floor(num(input(b, 'TIMES'), 0)));
          for (let i = 0; i < n; i++) { tick(); run(input(b, 'DO')); }
          break;
        }
        case 'controls_for': {
          const id = varId(f.VAR);
          const from = num(input(b, 'FROM')), to = num(input(b, 'TO'));
          let by = Math.abs(num(input(b, 'BY'), 1)) || 1;
          if (from > to) by = -by;
          for (let v = from; by > 0 ? v <= to + 1e-9 : v >= to - 1e-9; v += by) { tick(); vars.set(id, v); run(input(b, 'DO')); }
          break;
        }
        case 'variables_set': vars.set(varId(f.VAR), num(input(b, 'VALUE'))); break;
        case 'math_change': { const id = varId(f.VAR); vars.set(id, (vars.get(id) ?? 0) + num(input(b, 'DELTA'), 1)); break; }
        case 'ev3d_comment': break;
        default: throw new ProgramError(`${msg.unknown}: ${b.type}`);
      }
    }
  };
  try {
    // Every top-level stack runs, top to bottom in the order Blockly saved them.
    for (const top of ws?.blocks?.blocks ?? []) run(top);
    return { shapes, error: null, steps };
  } catch (e) {
    if (e instanceof ProgramError) return { shapes, error: e.message, steps };
    throw e;
  }
}

/** Starter program: a row of five cylinders that grow, on a base plate with a hole. */
export function starterProgram(): BJWorkspace {
  const n = (v: number): { shadow: BJBlock } => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  const i = { id: 'var-i' };
  const ivar = (): { block: BJBlock } => ({ block: { type: 'variables_get', fields: { VAR: i } } });
  const mul = (a: { block?: BJBlock; shadow?: BJBlock }, b: { block?: BJBlock; shadow?: BJBlock }): { block: BJBlock } => ({ block: { type: 'math_arithmetic', fields: { OP: 'MULTIPLY' }, inputs: { A: a, B: b } } });
  return {
    variables: [{ id: 'var-i', name: 'i' }],
    blocks: { blocks: [{
      type: 'ev3d_shape', x: 20, y: 20, fields: { SHAPE: 'box', HOLE: false, COLOR: 'auto' },
      inputs: { X: n(30), Y: n(0), Z: n(0), W: n(80), D: n(20), H: n(4), RZ: n(0) },
      next: { block: {
        type: 'controls_for', fields: { VAR: i }, inputs: { FROM: n(1), TO: n(5), BY: n(1), DO: { block: {
          type: 'ev3d_shape', fields: { SHAPE: 'cylinder', HOLE: false, COLOR: 'auto' },
          inputs: { X: mul(ivar(), n(14)), Y: n(0), Z: n(4), W: n(10), D: n(10), H: mul(ivar(), n(5)), RZ: n(0) },
        } } },
      } },
    } as BJBlock] },
  };
}
