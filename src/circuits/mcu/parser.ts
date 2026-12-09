/** Recursive-descent parser for the supported C/C++ sketch subset → AST. */
import { tr } from '../../core/lang';
import { CompileError, lex, type Tok } from './lexer';

export type Ty = 'void' | 'bool' | 'char' | 'i8' | 'u8' | 'i16' | 'u16' | 'i32' | 'u32' | 'f' | 'servo' | 'lcd' | 'lcdi2c' | 'strip' | 'str';

export type Expr =
  | { t: 'num'; v: number; ty: Ty; line: number }
  | { t: 'str'; v: string; line: number }
  | { t: 'id'; name: string; line: number }
  | { t: 'call'; name: string; obj?: string; args: Expr[]; line: number }
  | { t: 'index'; arr: Expr; idx: Expr; line: number }
  | { t: 'un'; op: string; e: Expr; line: number }
  | { t: 'post'; op: string; e: Expr; line: number }
  | { t: 'bin'; op: string; a: Expr; b: Expr; line: number }
  | { t: 'assign'; op: string; target: Expr; e: Expr; line: number }
  | { t: 'cond'; c: Expr; a: Expr; b: Expr; line: number }
  | { t: 'cast'; ty: Ty; e: Expr; line: number }
  | { t: 'sizeof'; ty?: Ty; e?: Expr; line: number }
  | { t: 'list'; items: Expr[]; line: number };

export interface VarDecl { name: string; ty: Ty; isConst: boolean; arr?: { len?: Expr }; init?: Expr; ctor?: Expr[]; line: number }
export type Stmt =
  | { t: 'block'; body: Stmt[]; line: number }
  | { t: 'decl'; vars: VarDecl[]; line: number }
  | { t: 'expr'; e: Expr; line: number }
  | { t: 'if'; c: Expr; a: Stmt; b?: Stmt; line: number }
  | { t: 'while'; c: Expr; body: Stmt; line: number }
  | { t: 'do'; c: Expr; body: Stmt; line: number }
  | { t: 'for'; init?: Stmt; c?: Expr; step?: Expr; body: Stmt; line: number }
  | { t: 'switch'; e: Expr; cases: { v?: Expr; body: Stmt[]; line: number }[]; line: number }
  | { t: 'break' | 'continue'; line: number }
  | { t: 'return'; e?: Expr; line: number }
  | { t: 'empty'; line: number };

export interface FuncDecl { name: string; ret: Ty; params: { name: string; ty: Ty; arr: boolean }[]; body?: Stmt; line: number }
export interface Program { funcs: FuncDecl[]; globals: VarDecl[]; includes: Set<string>; expr?: Expr }

const TYPE_WORDS = new Set(['const', 'static', 'volatile', 'unsigned', 'signed', 'short', 'long', 'int', 'char', 'byte', 'bool', 'boolean', 'float', 'double', 'void', 'word',
  'uint8_t', 'int8_t', 'uint16_t', 'int16_t', 'uint32_t', 'int32_t', 'size_t', 'Servo', 'LiquidCrystal', 'LiquidCrystal_I2C', 'LedStrip', 'String', 'struct', 'class', 'unsigned', 'inline']);
const UNSUPPORTED_TYPES = new Set(['String', 'struct', 'class', 'int64_t', 'uint64_t', 'template', 'enum', 'typedef', 'union']);

/** One expression on its own (a breakpoint condition), in the same subset as the sketch. */
export function parseExpression(src: string): Expr {
  const e = parseSketch(src, true).expr;
  if (!e) throw new CompileError('unexpected', 1, ['EOF']);
  return e;
}

export function parseSketch(src: string, exprOnly = false): Program {
  const { toks, includes } = lex(src);
  let p = 0;
  const peek = (o = 0) => toks[Math.min(p + o, toks.length - 1)];
  const next = () => toks[p++];
  const prev = () => toks[Math.max(0, p - 1)];
  const is = (v: string, o = 0) => { const t = peek(o); return (t.k === 'op' || t.k === 'id') && t.v === v; };
  const accept = (v: string) => { if (is(v)) { p++; return true; } return false; };
  const expect = (v: string) => {
    if (accept(v)) return;
    const t = peek();
    // Missing ';' or ')' is reported on the line of the previous token (where it belongs).
    const line = v === ';' || v === ')' ? prev().line : t.line;
    throw new CompileError('expected', line, [v, t.k === 'eof' ? 'EOF' : t.v]);
  };
  const isTypeStart = (o = 0) => {
    const t = peek(o);
    if (t.k !== 'id') return false;
    if (UNSUPPORTED_TYPES.has(t.v)) return true;
    if (t.v === 'Servo') return includes.has('Servo.h');
    if (t.v === 'LiquidCrystal') return includes.has('LiquidCrystal.h');
    if (t.v === 'LiquidCrystal_I2C') return includes.has('LiquidCrystal_I2C.h');
    if (t.v === 'LedStrip') return includes.has('LedStrip.h');
    return TYPE_WORDS.has(t.v);
  };

  function parseType(): { ty: Ty; isConst: boolean } {
    const words: string[] = [];
    const line = peek().line;
    while (isTypeStart()) {
      const w = next().v;
      if (UNSUPPORTED_TYPES.has(w)) throw new CompileError('unsupported', line, [w]);
      words.push(w);
    }
    if (accept('*') || accept('&')) throw new CompileError('unsupported', line, ['punteros/referencias']);
    const has = (w: string) => words.includes(w);
    const isConst = has('const');
    const uns = has('unsigned');
    let ty: Ty;
    if (has('void')) ty = 'void';
    else if (has('bool') || has('boolean')) ty = 'bool';
    else if (has('float') || has('double')) ty = 'f';
    else if (has('byte') || has('uint8_t')) ty = 'u8';
    else if (has('int8_t')) ty = 'i8';
    else if (has('char')) ty = uns ? 'u8' : 'char';
    else if (has('word') || has('uint16_t') || has('size_t')) ty = 'u16';
    else if (has('int16_t')) ty = 'i16';
    else if (has('uint32_t')) ty = 'u32';
    else if (has('int32_t')) ty = 'i32';
    else if (has('long')) ty = uns ? 'u32' : 'i32';
    else if (has('short')) ty = uns ? 'u16' : 'i16';
    else if (has('Servo')) ty = 'servo';
    else if (has('LiquidCrystal')) ty = 'lcd';
    else if (has('LiquidCrystal_I2C')) ty = 'lcdi2c';
    else if (has('LedStrip')) ty = 'strip';
    else if (has('int') || uns || has('signed')) ty = uns ? 'u16' : 'i16';
    else throw new CompileError('expectedType', line);
    return { ty, isConst };
  }

  function ident(): Tok {
    const t = next();
    if (t.k !== 'id') throw new CompileError('expectedName', t.line, [t.v || 'EOF']);
    return t;
  }

  // ---------- expressions ----------
  const BIN: [string[], number][] = [[['||'], 1], [['&&'], 2], [['|'], 3], [['^'], 4], [['&'], 5], [['==', '!='], 6], [['<', '<=', '>', '>='], 7], [['<<', '>>'], 8], [['+', '-'], 9], [['*', '/', '%'], 10]];
  const prec = (t: Tok) => (t.k === 'op' ? BIN.find(([ops]) => ops.includes(t.v))?.[1] ?? 0 : 0);
  const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);

  function expr(): Expr {
    let e = assign();
    while (is(',')) { const line = next().line; const b = assign(); e = { t: 'bin', op: ',', a: e, b, line }; }
    return e;
  }
  function assign(): Expr {
    const lhs = cond();
    const t = peek();
    if (t.k === 'op' && ASSIGN.has(t.v)) { next(); return { t: 'assign', op: t.v, target: lhs, e: assign(), line: t.line }; }
    return lhs;
  }
  function cond(): Expr {
    const c = binary(1);
    if (is('?')) { const line = next().line; const a = assign(); expect(':'); const b = cond(); return { t: 'cond', c, a, b, line }; }
    return c;
  }
  function binary(min: number): Expr {
    let a = unary();
    for (;;) {
      const t = peek();
      const pr = prec(t);
      if (!pr || pr < min) return a;
      next();
      const b = binary(pr + 1);
      a = { t: 'bin', op: t.v, a, b, line: t.line };
    }
  }
  function unary(): Expr {
    const t = peek();
    if (t.k === 'op' && ['-', '+', '!', '~', '++', '--'].includes(t.v)) { next(); return { t: 'un', op: t.v, e: unary(), line: t.line }; }
    if (t.k === 'op' && (t.v === '*' || t.v === '&')) throw new CompileError('unsupported', t.line, ['punteros/referencias']);
    if (t.k === 'id' && t.v === 'sizeof') {
      next(); expect('(');
      let r: Expr;
      if (isTypeStart()) r = { t: 'sizeof', ty: parseType().ty, line: t.line }; else r = { t: 'sizeof', e: expr(), line: t.line };
      expect(')');
      return r;
    }
    if (is('(') && isTypeStart(1)) {
      next(); const { ty } = parseType(); expect(')');
      return { t: 'cast', ty, e: unary(), line: t.line };
    }
    return postfix();
  }
  function args(): Expr[] {
    const out: Expr[] = [];
    expect('(');
    if (!is(')')) do out.push(assign()); while (accept(','));
    expect(')');
    return out;
  }
  function postfix(): Expr {
    let e = primary();
    for (;;) {
      const t = peek();
      if (is('[')) { next(); const idx = expr(); expect(']'); e = { t: 'index', arr: e, idx, line: t.line }; continue; }
      if (is('++') || is('--')) { next(); e = { t: 'post', op: t.v, e, line: t.line }; continue; }
      if (is('.') || is('->')) {
        next();
        const m = ident();
        if (e.t !== 'id') throw new CompileError('unsupported', t.line, ['.']);
        if (!is('(')) throw new CompileError('unsupported', m.line, [`${e.name}.${m.v}`]);
        e = { t: 'call', obj: e.name, name: m.v, args: args(), line: m.line };
        continue;
      }
      return e;
    }
  }
  function primary(): Expr {
    const t = next();
    if (t.k === 'num') {
      const v = t.num!;
      let ty: Ty;
      if (t.float) ty = 'f';
      else if (t.suffix?.includes('U') && t.suffix.includes('L')) ty = 'u32';
      else if (t.suffix?.includes('L')) ty = v > 0x7fffffff ? 'u32' : 'i32';
      else if (t.suffix?.includes('U')) ty = v > 0xffff ? 'u32' : 'u16';
      else ty = v <= 0x7fff ? 'i16' : v <= 0xffff && /^0[xXbB]/.test(t.v) ? 'u16' : v <= 0x7fffffff ? 'i32' : 'u32';
      return { t: 'num', v, ty, line: t.line };
    }
    if (t.k === 'chr') return { t: 'num', v: t.num!, ty: 'char', line: t.line };
    if (t.k === 'str') return { t: 'str', v: t.v, line: t.line };
    if (t.k === 'id') {
      if (t.v === 'true' || t.v === 'false') return { t: 'num', v: t.v === 'true' ? 1 : 0, ty: 'bool', line: t.line };
      if (is('(')) {
        // Functional cast like int(x) / float(x).
        if (['int', 'float', 'long', 'byte', 'char', 'bool', 'double', 'word'].includes(t.v)) { p--; const { ty } = parseType(); const a = args(); return { t: 'cast', ty, e: a[0], line: t.line }; }
        return { t: 'call', name: t.v, args: args(), line: t.line };
      }
      return { t: 'id', name: t.v, line: t.line };
    }
    if (t.k === 'op' && t.v === '(') { const e = expr(); expect(')'); return e; }
    if (t.k === 'op' && t.v === '{') {
      const items: Expr[] = [];
      if (!is('}')) do { if (is('}')) break; items.push(assign()); } while (accept(','));
      expect('}');
      return { t: 'list', items, line: t.line };
    }
    throw new CompileError('unexpected', t.line, [t.k === 'eof' ? 'EOF' : t.v]);
  }

  // ---------- statements ----------
  function declRest(ty: Ty, isConst: boolean, first: Tok): VarDecl[] {
    const vars: VarDecl[] = [];
    let nameTok = first;
    for (;;) {
      const d: VarDecl = { name: nameTok.v, ty, isConst, line: nameTok.line };
      if (accept('[')) { d.arr = {}; if (!is(']')) d.arr.len = expr(); expect(']'); if (is('[')) throw new CompileError('unsupported', nameTok.line, ['arrays 2D']); }
      if (accept('=')) d.init = assign();
      else if (ty === 'servo' && is('(')) throw new CompileError('unsupported', nameTok.line, ['Servo(…)']);
      else if (ty === 'lcd' || ty === 'lcdi2c' || ty === 'strip') {
        // LiquidCrystal lcd(rs, en, d4, d5, d6, d7) and the R/W and 8-bit forms; LedStrip strip(count, pin): constructor arguments.
        if (!accept('(')) throw new CompileError('expected', nameTok.line, ['(', peek().v || 'EOF']);
        d.ctor = [];
        if (!is(')')) do d.ctor.push(assign()); while (accept(','));
        expect(')');
      }
      vars.push(d);
      if (!accept(',')) break;
      nameTok = ident();
    }
    expect(';');
    return vars;
  }
  function statement(): Stmt {
    const t = peek();
    const line = t.line;
    if (is('{')) { next(); const body: Stmt[] = []; while (!is('}')) { if (peek().k === 'eof') throw new CompileError('expected', line, ['}', 'EOF']); body.push(statement()); } next(); return { t: 'block', body, line }; }
    if (is(';')) { next(); return { t: 'empty', line }; }
    if (isTypeStart()) { const { ty, isConst } = parseType(); return { t: 'decl', vars: declRest(ty, isConst, ident()), line }; }
    if (t.k === 'id') {
      switch (t.v) {
        case 'if': { next(); expect('('); const c = expr(); expect(')'); const a = statement(); const b = accept('else') ? statement() : undefined; return { t: 'if', c, a, b, line }; }
        case 'while': { next(); expect('('); const c = expr(); expect(')'); return { t: 'while', c, body: statement(), line }; }
        case 'do': { next(); const body = statement(); expect('while'); expect('('); const c = expr(); expect(')'); expect(';'); return { t: 'do', c, body, line }; }
        case 'for': {
          next(); expect('(');
          let init: Stmt | undefined;
          if (isTypeStart()) { const { ty, isConst } = parseType(); init = { t: 'decl', vars: declRest(ty, isConst, ident()), line }; }
          else if (!accept(';')) { init = { t: 'expr', e: expr(), line }; expect(';'); }
          const c = is(';') ? undefined : expr(); expect(';');
          const step = is(')') ? undefined : expr(); expect(')');
          return { t: 'for', init, c, step, body: statement(), line };
        }
        case 'switch': {
          next(); expect('('); const e = expr(); expect(')'); expect('{');
          const cases: { v?: Expr; body: Stmt[]; line: number }[] = [];
          while (!accept('}')) {
            const ct = peek();
            if (accept('case')) { const v = cond(); expect(':'); cases.push({ v, body: [], line: ct.line }); }
            else if (accept('default')) { expect(':'); cases.push({ body: [], line: ct.line }); }
            else { if (!cases.length) throw new CompileError('expected', ct.line, ['case', ct.v]); if (ct.k === 'eof') throw new CompileError('expected', ct.line, ['}', 'EOF']); cases[cases.length - 1].body.push(statement()); }
          }
          return { t: 'switch', e, cases, line };
        }
        case 'break': case 'continue': next(); expect(';'); return { t: t.v, line };
        case 'return': { next(); const e = is(';') ? undefined : expr(); expect(';'); return { t: 'return', e, line }; }
        case 'goto': throw new CompileError('unsupported', line, ['goto']);
        default: break;
      }
    }
    const e = expr();
    expect(';');
    return { t: 'expr', e, line };
  }

  // ---------- top level ----------
  const funcs: FuncDecl[] = [];
  const globals: VarDecl[] = [];
  if (exprOnly) {
    const e = expr();
    if (peek().k !== 'eof') throw new CompileError('unexpected', peek().line, [peek().v]);
    return { funcs, globals, includes, expr: e };
  }
  while (peek().k !== 'eof') {
    if (accept(';')) continue;
    const t = peek();
    if (t.k === 'id' && (t.v === 'using' || t.v === 'namespace' || t.v === 'template' || t.v === 'typedef' || t.v === 'enum' || t.v === 'class' || t.v === 'struct')) throw new CompileError('unsupported', t.line, [t.v]);
    if (t.k === 'id' && t.v === 'Servo' && !includes.has('Servo.h')) throw new CompileError('needInclude', t.line, ['Servo.h']);
    if (t.k === 'id' && t.v === 'LiquidCrystal' && !includes.has('LiquidCrystal.h')) throw new CompileError('needInclude', t.line, ['LiquidCrystal.h']);
    if (t.k === 'id' && t.v === 'LedStrip' && !includes.has('LedStrip.h')) throw new CompileError('needInclude', t.line, ['LedStrip.h']);
    if (t.k === 'id' && t.v === 'LiquidCrystal_I2C' && !includes.has('LiquidCrystal_I2C.h')) throw new CompileError('needInclude', t.line, ['LiquidCrystal_I2C.h']);
    if (!isTypeStart()) throw new CompileError(t.k === 'id' ? 'unknownType' : 'unexpected', t.line, [t.v || 'EOF']);
    const { ty, isConst } = parseType();
    const name = ident();
    if (is('(') && ty !== 'lcd' && ty !== 'lcdi2c' && ty !== 'strip') {
      next();
      const params: FuncDecl['params'] = [];
      if (is('void') && is(')', 1)) next();
      if (!is(')')) do {
        const pt = parseType();
        if (pt.ty === 'void') break;
        const pn = ident();
        let arr = false;
        if (accept('[')) { arr = true; expect(']'); }
        if (is('=')) throw new CompileError('unsupported', pn.line, [tr('parámetros por defecto', 'default parameters')]);
        params.push({ name: pn.v, ty: pt.ty, arr });
      } while (accept(','));
      expect(')');
      if (accept(';')) { funcs.push({ name: name.v, ret: ty, params, line: name.line }); continue; }
      if (!is('{')) throw new CompileError('expected', peek().line, ['{', peek().v]);
      funcs.push({ name: name.v, ret: ty, params, body: statement(), line: name.line });
    } else globals.push(...declRest(ty, isConst, name));
  }
  return { funcs, globals, includes };
}
