/** Tokeniser + tiny preprocessor (#include of supported headers, object-like #define). */
export type TokKind = 'id' | 'num' | 'str' | 'chr' | 'op' | 'eof';
export interface Tok { k: TokKind; v: string; line: number; col: number; num?: number; float?: boolean; suffix?: string }

export class CompileError extends Error {
  constructor(public key: string, public line: number, public args: string[] = [], public col = 0) { super(`${key}@${line}: ${args.join(', ')}`); }
}

const OPS = ['<<=', '>>=', '...', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '->', '::',
  '+', '-', '*', '/', '%', '&', '|', '^', '~', '!', '=', '<', '>', '?', ':', ';', ',', '.', '(', ')', '{', '}', '[', ']'];

export const SUPPORTED_INCLUDES = new Set(['Arduino.h', 'Servo.h', 'LiquidCrystal.h', 'LedStrip.h', 'Wire.h', 'SPI.h', 'LiquidCrystal_I2C.h']);

export interface Lexed { toks: Tok[]; includes: Set<string> }

export function lex(src: string): Lexed {
  const toks: Tok[] = [];
  const includes = new Set<string>();
  const macros = new Map<string, Tok[]>();
  let i = 0, line = 1, col = 1;
  const n = src.length;
  const adv = (k = 1) => { for (let j = 0; j < k; j++) { if (src[i] === '\n') { line++; col = 1; } else col++; i++; } };
  let lineStart = true;
  const push = (t: Tok) => {
    if (t.k === 'id' && macros.has(t.v)) { for (const m of macros.get(t.v)!) toks.push({ ...m, line: t.line, col: t.col }); return; }
    toks.push(t);
  };
  while (i < n) {
    const c = src[i];
    if (c === '\n') { adv(); lineStart = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { adv(); continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') adv(); continue; }
    if (c === '/' && src[i + 1] === '*') {
      const l0 = line; adv(2);
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) adv();
      if (i >= n) throw new CompileError('unterminatedComment', l0);
      adv(2); continue;
    }
    if (c === '#' && lineStart) {
      const l0 = line;
      let text = '';
      while (i < n && src[i] !== '\n') {
        if (src[i] === '\\' && src[i + 1] === '\n') { adv(2); continue; }
        text += src[i]; adv();
      }
      text = text.replace(/\/\/.*$/, '').trim();
      const inc = text.match(/^#\s*include\s*[<"]([^>"]+)[>"]/);
      if (inc) { if (!SUPPORTED_INCLUDES.has(inc[1])) throw new CompileError('unsupportedInclude', l0, [inc[1]]); includes.add(inc[1]); continue; }
      const def = text.match(/^#\s*define\s+([A-Za-z_]\w*)(\(?)(.*)$/);
      if (def) {
        if (def[2] === '(') throw new CompileError('unsupported', l0, ['#define ' + def[1] + '(…)']);
        const body = lex(def[3]).toks.filter((t) => t.k !== 'eof');
        macros.set(def[1], body);
        continue;
      }
      throw new CompileError('unsupported', l0, [text.split(/\s+/)[0]]);
    }
    lineStart = false;
    const tl = line, tc = col;
    if (/[A-Za-z_]/.test(c)) {
      let s = '';
      while (i < n && /\w/.test(src[i])) { s += src[i]; adv(); }
      push({ k: 'id', v: s, line: tl, col: tc });
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let s = '';
      let isFloat = false, val: number;
      if (c === '0' && /[xX]/.test(src[i + 1] ?? '')) { adv(2); while (/[0-9a-fA-F]/.test(src[i] ?? '')) { s += src[i]; adv(); } val = parseInt(s, 16); }
      else if (c === '0' && /[bB]/.test(src[i + 1] ?? '')) { adv(2); while (/[01]/.test(src[i] ?? '')) { s += src[i]; adv(); } val = parseInt(s, 2); }
      else {
        while (/[0-9.]/.test(src[i] ?? '') || (/[eE]/.test(src[i] ?? '') && /[-+0-9]/.test(src[i + 1] ?? ''))) {
          if (/[eE]/.test(src[i])) { s += src[i]; adv(); s += src[i]; adv(); isFloat = true; continue; }
          if (src[i] === '.') isFloat = true;
          s += src[i]; adv();
        }
        val = isFloat ? parseFloat(s) : (s.length > 1 && s[0] === '0' ? parseInt(s, 8) : parseInt(s, 10));
      }
      let suffix = '';
      while (/[uUlLfF]/.test(src[i] ?? '')) { suffix += src[i].toUpperCase(); adv(); }
      if (suffix.includes('F')) isFloat = true;
      if (Number.isNaN(val)) throw new CompileError('badNumber', tl, [s]);
      push({ k: 'num', v: s, num: val, float: isFloat, suffix, line: tl, col: tc });
      continue;
    }
    if (c === '"' || c === "'") {
      const q = c; adv();
      let s = '';
      while (i < n && src[i] !== q) {
        if (src[i] === '\n') throw new CompileError('unterminatedString', tl);
        if (src[i] === '\\') {
          adv();
          const e = src[i];
          s += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e === '0' ? '\0' : e;
          adv(); continue;
        }
        s += src[i]; adv();
      }
      if (i >= n) throw new CompileError('unterminatedString', tl);
      adv();
      if (q === "'") { if (s.length !== 1) throw new CompileError('badChar', tl); push({ k: 'chr', v: s, num: s.charCodeAt(0), line: tl, col: tc }); }
      else {
        const prev = toks[toks.length - 1];
        if (prev && prev.k === 'str') prev.v += s; else push({ k: 'str', v: s, line: tl, col: tc });
      }
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new CompileError('badChar', tl, [c]);
    adv(op.length);
    push({ k: 'op', v: op, line: tl, col: tc });
  }
  toks.push({ k: 'eof', v: '', line, col });
  return { toks, includes };
}
