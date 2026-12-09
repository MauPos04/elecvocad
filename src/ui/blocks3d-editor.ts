/**
 * Block editor for 3D shapes (1.9.0, P-303): Blockly (Apache-2.0), loaded on demand. Own blocks: one that adds a
 * shape plus a note; loops, maths and variables are Blockly's standard blocks. The saved workspace JSON is run
 * by `core/blocks3d.ts` (no generated code is evaluated).
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import * as Es from 'blockly/msg/es';
import { getLang } from '../core/lang';
import { BLOCK_SHAPES, starterProgram, type BJWorkspace } from '../core/blocks3d';
import { BLOCK3D_COLORS } from '../theme/tokens';
import { shapeName } from './i18n';
import { t19 } from './i18n19';

const HUE = { shapes: 20, loops: 120, math: 230, vars: 330, notes: 60 };
const COLOR_KEYS: Record<keyof typeof BLOCK3D_COLORS, Parameters<typeof t19>[0]> = {
  red: 'colRed', orange: 'colOrange', yellow: 'colYellow', green: 'colGreen', blue: 'colBlue', purple: 'colPurple', grey: 'colGrey', white: 'colWhite', black: 'colBlack',
};

let defined = '';
function defineBlocks() {
  const lang = getLang();
  if (defined === lang) return;
  defined = lang;
  Blockly.setLocale((lang === 'en' ? En : Es) as unknown as Record<string, string>);
  const shapes = BLOCK_SHAPES.map((s) => [shapeName(s), s] as [string, string]);
  const colors: [string, string][] = [[t19('colorAuto'), 'auto'], ...Object.keys(BLOCK3D_COLORS).map((k) => [t19(COLOR_KEYS[k as keyof typeof BLOCK3D_COLORS]), k] as [string, string])];
  Blockly.common.defineBlocksWithJsonArray([
    {
      type: 'ev3d_shape',
      message0: t19('bShape'), args0: [{ type: 'field_dropdown', name: 'SHAPE', options: shapes }, { type: 'input_dummy' }, { type: 'field_checkbox', name: 'HOLE', checked: false }, { type: 'field_dropdown', name: 'COLOR', options: colors }],
      message1: t19('bAt'), args1: [{ type: 'input_value', name: 'X', check: 'Number' }, { type: 'input_value', name: 'Y', check: 'Number' }, { type: 'input_value', name: 'Z', check: 'Number' }],
      message2: t19('bSize'), args2: [{ type: 'input_value', name: 'W', check: 'Number' }, { type: 'input_value', name: 'D', check: 'Number' }, { type: 'input_value', name: 'H', check: 'Number' }],
      message3: t19('bRot'), args3: [{ type: 'input_value', name: 'RZ', check: 'Number' }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.shapes,
    },
    { type: 'ev3d_comment', message0: t19('bComment'), args0: [{ type: 'field_input', name: 'TEXT', text: '' }], previousStatement: null, nextStatement: null, colour: HUE.notes },
  ]);
}

function toolbox() {
  const num = (v: number) => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  const b = (type: string, inputs?: Record<string, unknown>, fields?: Record<string, unknown>) => ({ kind: 'block', type, ...(inputs ? { inputs } : {}), ...(fields ? { fields } : {}) });
  const cat = (name: string, colour: number, contents: unknown[]) => ({ kind: 'category', name, colour: String(colour), contents });
  return {
    kind: 'categoryToolbox',
    contents: [
      cat(t19('cShapes'), HUE.shapes, [b('ev3d_shape', { X: num(0), Y: num(0), Z: num(0), W: num(20), D: num(20), H: num(20), RZ: num(0) }), b('ev3d_comment')]),
      cat(t19('cLoops'), HUE.loops, [b('controls_repeat_ext', { TIMES: num(5) }), b('controls_for', { FROM: num(1), TO: num(5), BY: num(1) })]),
      cat(t19('cMath'), HUE.math, [b('math_number'), b('math_arithmetic', { A: num(1), B: num(1) }), b('math_single', { NUM: num(9) }), b('math_trig', { NUM: num(45) }),
        b('math_round', { NUM: num(3.1) }), b('math_modulo', { DIVIDEND: num(64), DIVISOR: num(10) })]),
      { kind: 'category', name: t19('cVars'), colour: String(HUE.vars), custom: 'VARIABLE' },
    ],
  };
}

export interface Blocks3dEditor { load(state: unknown): void; save(): BJWorkspace; resize(): void; dispose(): void }

export function createBlocks3dEditor(host: HTMLElement, onChange: (state: BJWorkspace) => void): Blocks3dEditor {
  defineBlocks();
  const ws = Blockly.inject(host, {
    toolbox: toolbox(), media: `${import.meta.env.BASE_URL}vendor/blockly-media/`, sounds: false, trashcan: true, renderer: 'thrasos',
    zoom: { controls: true, wheel: true, startScale: 0.8 }, move: { scrollbars: true, drag: true, wheel: false }, grid: { spacing: 20, length: 1, snap: true },
  });
  let silent = false, timer = 0;
  ws.addChangeListener((e) => {
    if (silent || e.isUiEvent) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => onChange(Blockly.serialization.workspaces.save(ws) as BJWorkspace), 120);
  });
  return {
    load(state) {
      silent = true;
      Blockly.Events.disable();
      try { Blockly.serialization.workspaces.load((state ?? starterProgram()) as Record<string, unknown>, ws); } catch { Blockly.serialization.workspaces.load(starterProgram() as unknown as Record<string, unknown>, ws); }
      Blockly.Events.enable();
      silent = false;
    },
    save: () => Blockly.serialization.workspaces.save(ws) as BJWorkspace,
    resize: () => Blockly.svgResize(ws),
    dispose: () => { clearTimeout(timer); ws.dispose(); },
  };
}
