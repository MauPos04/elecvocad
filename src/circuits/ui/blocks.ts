/**
 * Block programming (Blockly, Apache-2.0): own blocks for the EV-1 board and a generator that
 * emits the C/C++ subset run by the simulator. Loaded on demand (dynamic import).
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import * as Es from 'blockly/msg/es';
import { BLOCK_HUES as HUE } from '../colors';
import { ct } from '../i18n';
import { getLang } from '../../ui/i18n';

const ORDER = { ATOMIC: 0, CALL: 1, UNARY: 2, MULT: 3, ADD: 4, REL: 6, EQ: 7, AND: 11, OR: 12, COND: 13, NONE: 99 };
const DIGITAL = Array.from({ length: 14 }, (_, i) => [String(i), String(i)] as [string, string]);
const PWM = ['3', '5', '6', '9', '10', '11'].map((p) => [p, p] as [string, string]);
const ANALOG = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map((p) => [p, p] as [string, string]);

let defined = '';
function defineBlocks() {
  const lang = getLang();
  if (defined === lang) return;
  defined = lang;
  Blockly.setLocale((lang === 'en' ? En : Es) as unknown as Record<string, string>);
  const L = (es: string, en: string) => (lang === 'en' ? en : es);
  Blockly.common.defineBlocksWithJsonArray([
    { type: 'ev_program', message0: L('al iniciar %1 %2', 'on start %1 %2'), args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'SETUP' }],
      message1: L('repetir siempre %1 %2', 'forever %1 %2'), args1: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'LOOP' }], colour: HUE.program, deletable: false, tooltip: L('Programa de la placa EV-1', 'EV-1 board program') },
    { type: 'ev_digital_write', message0: L('poner pin %1 en %2', 'set pin %1 to %2'), args0: [{ type: 'field_dropdown', name: 'PIN', options: DIGITAL }, { type: 'field_dropdown', name: 'STATE', options: [[L('ALTO', 'HIGH'), 'HIGH'], [L('BAJO', 'LOW'), 'LOW']] }],
      previousStatement: null, nextStatement: null, colour: HUE.output },
    { type: 'ev_analog_write', message0: L('PWM pin %1 a %2', 'PWM pin %1 to %2'), args0: [{ type: 'field_dropdown', name: 'PIN', options: PWM }, { type: 'input_value', name: 'VALUE', check: 'Number' }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.output, tooltip: '0–255' },
    { type: 'ev_servo', message0: L('servo en pin %1 a %2 grados', 'servo on pin %1 to %2 degrees'), args0: [{ type: 'field_dropdown', name: 'PIN', options: DIGITAL.slice(2) }, { type: 'input_value', name: 'ANGLE', check: 'Number' }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.output },
    { type: 'ev_tone', message0: L('tono en pin %1 de %2 Hz', 'tone on pin %1 at %2 Hz'), args0: [{ type: 'field_dropdown', name: 'PIN', options: DIGITAL }, { type: 'input_value', name: 'FREQ', check: 'Number' }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.output },
    { type: 'ev_no_tone', message0: L('silenciar pin %1', 'stop tone on pin %1'), args0: [{ type: 'field_dropdown', name: 'PIN', options: DIGITAL }], previousStatement: null, nextStatement: null, colour: HUE.output },
    { type: 'ev_serial_print', message0: L('imprimir en serie %1 %2 nueva línea', 'serial print %1 %2 newline'), args0: [{ type: 'input_value', name: 'VALUE' }, { type: 'field_checkbox', name: 'NL', checked: true }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.output },
    { type: 'ev_digital_read', message0: L('leer pin digital %1 %2', 'read digital pin %1 %2'), args0: [{ type: 'field_dropdown', name: 'PIN', options: DIGITAL }, { type: 'field_dropdown', name: 'MODE', options: [[L('entrada', 'input'), 'INPUT'], [L('con pull-up', 'with pull-up'), 'INPUT_PULLUP']] }],
      output: 'Number', colour: HUE.input },
    { type: 'ev_analog_read', message0: L('leer pin analógico %1', 'read analog pin %1'), args0: [{ type: 'field_dropdown', name: 'PIN', options: ANALOG }], output: 'Number', colour: HUE.input, tooltip: '0–1023' },
    { type: 'ev_millis', message0: L('tiempo desde el inicio (ms)', 'time since start (ms)'), output: 'Number', colour: HUE.input },
    { type: 'ev_wait', message0: L('esperar %1 segundos', 'wait %1 seconds'), args0: [{ type: 'input_value', name: 'SECONDS', check: 'Number' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: HUE.control },
    { type: 'ev_comment', message0: L('comentario %1', 'comment %1'), args0: [{ type: 'field_input', name: 'TEXT', text: '' }], previousStatement: null, nextStatement: null, colour: HUE.notes },
  ]);
}

/** Generator for the simulator's C/C++ subset. */
class InoGenerator extends Blockly.CodeGenerator {
  setups = new Map<string, string>();
  includes = new Set<string>();
  globals = new Map<string, string>();
  constructor() {
    super('Ino');
    this.INDENT = '  ';
    this.addReservedWords('setup,loop,int,long,float,void,if,else,for,while,do,return,HIGH,LOW,INPUT,OUTPUT,INPUT_PULLUP,Serial,Servo,delay,millis,true,false,A0,A1,A2,A3,A4,A5');
  }
  override init(ws: Blockly.Workspace) {
    super.init(ws);
    this.setups = new Map(); this.includes = new Set(); this.globals = new Map();
    this.nameDB_ = new Blockly.Names(this.RESERVED_WORDS_);
    this.nameDB_.setVariableMap(ws.getVariableMap());
    this.nameDB_.populateVariables(ws);
  }
  override scrub_(block: Blockly.Block, code: string, thisOnly?: boolean): string {
    const next = block.nextConnection?.targetBlock();
    return thisOnly || !next ? code : code + (this.blockToCode(next) as string);
  }
  override scrubNakedValue(line: string) { return `${line};\n`; }
  quote(s: string) { return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`; }
  /** Build the whole sketch from the program block. */
  sketch(ws: Blockly.Workspace): string {
    this.init(ws);
    const prog = ws.getTopBlocks(true).find((b) => b.type === 'ev_program');
    const setup = prog ? this.statementToCode(prog, 'SETUP') : '';
    const loop = prog ? this.statementToCode(prog, 'LOOP') : '';
    const vars = ws.getVariableMap().getAllVariables().map((v) => `long ${this.nameDB_!.getName(v.getId(), Blockly.Names.NameType.VARIABLE)} = 0;`);
    const head = [...this.includes].map((i) => `#include <${i}>`);
    const out: string[] = [`// ${ct('blocksHeader')}`];
    if (head.length) out.push(...head, '');
    const g = [...this.globals.values(), ...vars];
    if (g.length) out.push(...g, '');
    out.push('void setup() {', ...[...this.setups.values()].map((l) => `  ${l}`), setup.replace(/\n$/, ''), '}', '', 'void loop() {', loop.replace(/\n$/, ''), '}', '');
    return out.filter((l, i, a) => !(l === '' && a[i - 1] === '{')).join('\n').replace(/\{\n\n/g, '{\n');
  }
}

function makeGenerator(): InoGenerator {
  const g = new InoGenerator();
  const F = g.forBlock;
  const val = (b: Blockly.Block, n: string, o: number, d = '0') => g.valueToCode(b, n, o) || d;
  F['ev_digital_write'] = (b) => { const p = b.getFieldValue('PIN'); g.setups.set(`pm${p}`, `pinMode(${p}, OUTPUT);`); return `digitalWrite(${p}, ${b.getFieldValue('STATE')});\n`; };
  F['ev_analog_write'] = (b) => `analogWrite(${b.getFieldValue('PIN')}, ${val(b, 'VALUE', ORDER.NONE)});\n`;
  F['ev_servo'] = (b) => {
    const p = b.getFieldValue('PIN');
    g.includes.add('Servo.h'); g.globals.set(`servo${p}`, `Servo servo_${p};`); g.setups.set(`servo${p}`, `servo_${p}.attach(${p});`);
    return `servo_${p}.write(${val(b, 'ANGLE', ORDER.NONE, '90')});\n`;
  };
  F['ev_tone'] = (b) => `tone(${b.getFieldValue('PIN')}, ${val(b, 'FREQ', ORDER.NONE, '440')});\n`;
  F['ev_no_tone'] = (b) => `noTone(${b.getFieldValue('PIN')});\n`;
  F['ev_serial_print'] = (b) => { g.setups.set('serial', 'Serial.begin(9600);'); return `Serial.${b.getFieldValue('NL') === 'TRUE' ? 'println' : 'print'}(${val(b, 'VALUE', ORDER.NONE, '""')});\n`; };
  F['ev_digital_read'] = (b) => { const p = b.getFieldValue('PIN'); g.setups.set(`pm${p}`, `pinMode(${p}, ${b.getFieldValue('MODE')});`); return [`digitalRead(${p})`, ORDER.CALL]; };
  F['ev_analog_read'] = (b) => [`analogRead(${b.getFieldValue('PIN')})`, ORDER.CALL];
  F['ev_millis'] = () => ['millis()', ORDER.CALL];
  F['ev_wait'] = (b) => {
    const t = b.getInputTargetBlock('SECONDS');
    if (!t) return 'delay(1000);\n';
    if (t.type === 'math_number') return `delay(${Math.round(Number(t.getFieldValue('NUM')) * 1000)});\n`;
    return `delay((${val(b, 'SECONDS', ORDER.MULT)}) * 1000);\n`;
  };
  F['ev_comment'] = (b) => `// ${String(b.getFieldValue('TEXT')).replace(/\n/g, ' ')}\n`;
  F['ev_program'] = () => '';
  // Standard blocks
  F['math_number'] = (b) => { const n = Number(b.getFieldValue('NUM')); return [String(n), n < 0 ? ORDER.UNARY : ORDER.ATOMIC]; };
  F['math_arithmetic'] = (b) => {
    const op = b.getFieldValue('OP') as string;
    if (op === 'POWER') return [`pow(${val(b, 'A', ORDER.NONE)}, ${val(b, 'B', ORDER.NONE)})`, ORDER.CALL];
    const [sym, o] = ({ ADD: ['+', ORDER.ADD], MINUS: ['-', ORDER.ADD], MULTIPLY: ['*', ORDER.MULT], DIVIDE: ['/', ORDER.MULT] } as Record<string, [string, number]>)[op];
    return [`${val(b, 'A', o)} ${sym} ${val(b, 'B', o + 0.5)}`, o];
  };
  F['logic_boolean'] = (b) => [b.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false', ORDER.ATOMIC];
  F['logic_compare'] = (b) => {
    const sym = ({ EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' } as Record<string, string>)[b.getFieldValue('OP')];
    const o = sym === '==' || sym === '!=' ? ORDER.EQ : ORDER.REL;
    return [`${val(b, 'A', o)} ${sym} ${val(b, 'B', o)}`, o];
  };
  F['logic_operation'] = (b) => { const and = b.getFieldValue('OP') === 'AND'; const o = and ? ORDER.AND : ORDER.OR; return [`${val(b, 'A', o, 'false')} ${and ? '&&' : '||'} ${val(b, 'B', o, 'false')}`, o]; };
  F['logic_negate'] = (b) => [`!${val(b, 'BOOL', ORDER.UNARY, 'true')}`, ORDER.UNARY];
  F['controls_if'] = (b) => {
    let n = 0, code = '';
    while (b.getInput(`IF${n}`)) { code += `${n ? ' else if' : 'if'} (${val(b, `IF${n}`, ORDER.NONE, 'false')}) {\n${g.statementToCode(b, `DO${n}`)}}`; n++; }
    if (b.getInput('ELSE')) code += ` else {\n${g.statementToCode(b, 'ELSE')}}`;
    return `${code}\n`;
  };
  F['controls_repeat_ext'] = (b) => {
    const v = g.nameDB_!.getDistinctName('i', Blockly.Names.NameType.VARIABLE);
    return `for (int ${v} = 0; ${v} < ${val(b, 'TIMES', ORDER.REL)}; ${v}++) {\n${g.statementToCode(b, 'DO')}}\n`;
  };
  F['controls_whileUntil'] = (b) => {
    const c = val(b, 'BOOL', b.getFieldValue('MODE') === 'UNTIL' ? ORDER.UNARY : ORDER.NONE, 'false');
    return `while (${b.getFieldValue('MODE') === 'UNTIL' ? `!${c}` : c}) {\n${g.statementToCode(b, 'DO')}  delay(1);\n}\n`;
  };
  F['variables_get'] = (b) => [g.nameDB_!.getName(b.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE), ORDER.ATOMIC];
  F['variables_set'] = (b) => `${g.nameDB_!.getName(b.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE)} = ${val(b, 'VALUE', ORDER.NONE)};\n`;
  F['math_change'] = (b) => `${g.nameDB_!.getName(b.getFieldValue('VAR'), Blockly.Names.NameType.VARIABLE)} += ${val(b, 'DELTA', ORDER.NONE, '1')};\n`;
  F['text'] = (b) => [g.quote(String(b.getFieldValue('TEXT'))), ORDER.ATOMIC];
  return g;
}

const num = (n: number) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });

/** Default program: pin 13 high, wait 0.5 s, low, wait 0.5 s (1 Hz). */
export function defaultBlocks(): unknown {
  const wait = (s: number, next?: unknown) => ({ type: 'ev_wait', inputs: { SECONDS: num(s) }, ...(next ? { next: { block: next } } : {}) });
  const dw = (st: string, next?: unknown) => ({ type: 'ev_digital_write', fields: { PIN: '13', STATE: st }, ...(next ? { next: { block: next } } : {}) });
  return { blocks: { languageVersion: 0, blocks: [{ type: 'ev_program', x: 20, y: 20, inputs: { LOOP: { block: dw('HIGH', wait(0.5, dw('LOW', wait(0.5)))) } } }] } };
}

function toolbox() {
  const L = (es: string, en: string) => (getLang() === 'en' ? en : es);
  const cat = (name: string, colour: number, contents: unknown[]) => ({ kind: 'category', name, colour: String(colour), contents });
  const b = (type: string, inputs?: Record<string, unknown>, fields?: Record<string, unknown>) => ({ kind: 'block', type, ...(inputs ? { inputs } : {}), ...(fields ? { fields } : {}) });
  return {
    kind: 'categoryToolbox',
    contents: [
      cat(L('Salida', 'Output'), HUE.output, [b('ev_digital_write'), b('ev_analog_write', { VALUE: num(127) }), b('ev_servo', { ANGLE: num(90) }), b('ev_tone', { FREQ: num(440) }), b('ev_no_tone'),
        b('ev_serial_print', { VALUE: { shadow: { type: 'text', fields: { TEXT: L('Hola', 'Hello') } } } })]),
      cat(L('Entrada', 'Input'), HUE.input, [b('ev_digital_read'), b('ev_analog_read'), b('ev_millis')]),
      cat(L('Control', 'Control'), HUE.control, [b('ev_wait', { SECONDS: num(1) }), b('controls_repeat_ext', { TIMES: num(10) }), b('controls_if'),
        { kind: 'block', type: 'controls_if', extraState: { hasElse: true } }, b('controls_whileUntil')]),
      cat(L('Matemáticas', 'Math'), HUE.math, [b('math_number'), b('math_arithmetic', { A: num(1), B: num(1) }), b('logic_compare'), b('logic_operation'), b('logic_negate'), b('logic_boolean'), b('text')]),
      { kind: 'category', name: L('Variables', 'Variables'), colour: String(HUE.variables), custom: 'VARIABLE' },
      cat(L('Notas', 'Notes'), HUE.notes, [b('ev_comment')]),
    ],
  };
}

export interface BlocksEditor {
  load(state: unknown): void;
  save(): unknown;
  code(): string;
  setReadOnly(ro: boolean): void;
  resize(): void;
  dispose(): void;
}

/** Create the block editor in `host`; `onChange` gets (state, generated C++) after each edit. */
export function createBlocksEditor(host: HTMLElement, onChange: (state: unknown, code: string) => void): BlocksEditor {
  defineBlocks();
  const ws = Blockly.inject(host, {
    toolbox: toolbox(), media: `${import.meta.env.BASE_URL}vendor/blockly-media/`, sounds: false, trashcan: true, renderer: 'thrasos',
    zoom: { controls: true, wheel: true, startScale: 0.85 }, move: { scrollbars: true, drag: true, wheel: false }, grid: { spacing: 20, length: 1, snap: true },
  });
  const gen = makeGenerator();
  let silent = false;
  let timer = 0;
  ws.addChangeListener((e) => {
    if (silent || e.isUiEvent) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => onChange(Blockly.serialization.workspaces.save(ws), gen.sketch(ws)), 120);
  });
  const ed: BlocksEditor = {
    load(state) {
      silent = true;
      Blockly.Events.disable();
      try { Blockly.serialization.workspaces.load((state ?? defaultBlocks()) as Record<string, unknown>, ws); } catch { Blockly.serialization.workspaces.load(defaultBlocks() as Record<string, unknown>, ws); }
      if (!ws.getTopBlocks(false).some((b) => b.type === 'ev_program')) Blockly.serialization.blocks.append({ type: 'ev_program', x: 20, y: 20 }, ws);
      Blockly.Events.enable();
      silent = false;
    },
    save: () => Blockly.serialization.workspaces.save(ws),
    code: () => gen.sketch(ws),
    setReadOnly: (ro) => { try { ws.setIsReadOnly(ro); } catch { /* older API */ } },
    resize: () => Blockly.svgResize(ws),
    dispose: () => { clearTimeout(timer); ws.dispose(); },
  };
  return ed;
}

/** Headless generation (used for checks): C++ for a saved block state. */
export function generateFromState(state: unknown): string {
  defineBlocks();
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(state as Record<string, unknown>, ws);
  const code = makeGenerator().sketch(ws);
  ws.dispose();
  return code;
}
