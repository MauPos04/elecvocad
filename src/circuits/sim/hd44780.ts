/**
 * Character LCD controller (the common HD44780-type instruction set), written from the published instruction table:
 * 8-bit or 4-bit bus latched on the falling edge of E, DDRAM (80 bytes, one or two lines), CGRAM (eight 5×8
 * user glyphs), entry mode, display/cursor/blink control, cursor and display shift. Busy flag and reads (R/W high)
 * are not modelled: a write with R/W high is ignored. The 5×7 character set below is Elecvocad's own drawing
 * (printable ASCII plus the degree sign at 0xDF); other codes show an empty box.
 */

/** Own 5×7 glyphs, rows top to bottom, bit 4 = left column. Index = code − 0x20 (0x20 … 0x7E). */
const FONT: number[][] = [
  [0, 0, 0, 0, 0, 0, 0], [4, 4, 4, 4, 4, 0, 4], [10, 10, 0, 0, 0, 0, 0], [10, 31, 10, 10, 31, 10, 0],
  [4, 15, 20, 14, 5, 30, 4], [25, 25, 2, 4, 8, 19, 19], [8, 20, 20, 8, 21, 18, 13], [4, 4, 0, 0, 0, 0, 0],
  [2, 4, 8, 8, 8, 4, 2], [8, 4, 2, 2, 2, 4, 8], [0, 4, 21, 14, 21, 4, 0], [0, 4, 4, 31, 4, 4, 0],
  [0, 0, 0, 0, 6, 2, 4], [0, 0, 0, 31, 0, 0, 0], [0, 0, 0, 0, 0, 6, 6], [1, 1, 2, 4, 8, 16, 16],
  [14, 17, 19, 21, 25, 17, 14], [4, 12, 4, 4, 4, 4, 14], [14, 17, 1, 6, 8, 16, 31], [31, 1, 2, 6, 1, 17, 14],
  [2, 6, 10, 18, 31, 2, 2], [31, 16, 30, 1, 1, 17, 14], [6, 8, 16, 30, 17, 17, 14], [31, 1, 2, 4, 4, 4, 4],
  [14, 17, 17, 14, 17, 17, 14], [14, 17, 17, 15, 1, 2, 12], [0, 6, 6, 0, 6, 6, 0], [0, 6, 6, 0, 6, 2, 4],
  [2, 4, 8, 16, 8, 4, 2], [0, 0, 31, 0, 31, 0, 0], [8, 4, 2, 1, 2, 4, 8], [14, 17, 1, 2, 4, 0, 4],
  [14, 17, 23, 21, 23, 16, 15], [14, 17, 17, 31, 17, 17, 17], [30, 17, 17, 30, 17, 17, 30], [14, 17, 16, 16, 16, 17, 14],
  [30, 17, 17, 17, 17, 17, 30], [31, 16, 16, 30, 16, 16, 31], [31, 16, 16, 30, 16, 16, 16], [14, 17, 16, 23, 17, 17, 15],
  [17, 17, 17, 31, 17, 17, 17], [14, 4, 4, 4, 4, 4, 14], [7, 2, 2, 2, 2, 18, 12], [17, 18, 20, 24, 20, 18, 17],
  [16, 16, 16, 16, 16, 16, 31], [17, 27, 21, 21, 17, 17, 17], [17, 17, 25, 21, 19, 17, 17], [14, 17, 17, 17, 17, 17, 14],
  [30, 17, 17, 30, 16, 16, 16], [14, 17, 17, 17, 21, 18, 13], [30, 17, 17, 30, 20, 18, 17], [15, 16, 16, 14, 1, 1, 30],
  [31, 4, 4, 4, 4, 4, 4], [17, 17, 17, 17, 17, 17, 14], [17, 17, 17, 17, 17, 10, 4], [17, 17, 17, 21, 21, 21, 10],
  [17, 17, 10, 4, 10, 17, 17], [17, 17, 10, 4, 4, 4, 4], [31, 1, 2, 4, 8, 16, 31], [14, 8, 8, 8, 8, 8, 14],
  [16, 16, 8, 4, 2, 1, 1], [14, 2, 2, 2, 2, 2, 14], [4, 10, 17, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 31],
  [8, 4, 0, 0, 0, 0, 0], [0, 0, 14, 1, 15, 17, 15], [16, 16, 22, 25, 17, 17, 30], [0, 0, 14, 16, 16, 17, 14],
  [1, 1, 13, 19, 17, 17, 15], [0, 0, 14, 17, 31, 16, 14], [6, 9, 8, 28, 8, 8, 8], [0, 15, 17, 17, 15, 1, 14],
  [16, 16, 22, 25, 17, 17, 17], [4, 0, 12, 4, 4, 4, 14], [2, 0, 6, 2, 2, 18, 12], [16, 16, 18, 20, 24, 20, 18],
  [12, 4, 4, 4, 4, 4, 14], [0, 0, 26, 21, 21, 17, 17], [0, 0, 22, 25, 17, 17, 17], [0, 0, 14, 17, 17, 17, 14],
  [0, 0, 30, 17, 30, 16, 16], [0, 0, 13, 19, 15, 1, 1], [0, 0, 22, 25, 16, 16, 16], [0, 0, 14, 16, 14, 1, 30],
  [8, 8, 28, 8, 8, 9, 6], [0, 0, 17, 17, 17, 19, 13], [0, 0, 17, 17, 17, 10, 4], [0, 0, 17, 17, 21, 21, 10],
  [0, 0, 17, 10, 4, 10, 17], [0, 0, 17, 17, 15, 1, 14], [0, 0, 31, 2, 4, 8, 31], [2, 4, 4, 8, 4, 4, 2],
  [4, 4, 4, 4, 4, 4, 4], [8, 4, 4, 2, 4, 4, 8], [0, 0, 8, 21, 2, 0, 0],
];
const DEGREE = [6, 9, 9, 6, 0, 0, 0];
const UNKNOWN = [31, 17, 17, 17, 17, 17, 31];

/** Eight rows (5 bits each) of a character code: user glyphs 0–7 (and their mirror 8–15) come from CGRAM. */
export function glyphRows(code: number, cgram: ArrayLike<number>): number[] {
  if (code < 16) { const b = (code & 7) * 8; return Array.from({ length: 8 }, (_, i) => cgram[b + i] & 31); }
  if (code >= 0x20 && code <= 0x7e) return [...FONT[code - 0x20], 0];
  if (code === 0xdf) return [...DEGREE, 0];
  return [...UNKNOWN, 0];
}

export interface LcdSize { cols: number; rows: number }
export const LCD_SIZES: Record<string, LcdSize> = { '16x2': { cols: 16, rows: 2 }, '20x4': { cols: 20, rows: 4 }};
export function lcdSize(v: unknown): LcdSize { return LCD_SIZES[String(v ?? '16x2')] ?? LCD_SIZES['16x2']; }

/** What the panel shows: one code per visible cell, the CGRAM glyphs, cursor cell and whether the display is on. */
export interface LcdView { on: boolean; codes: number[]; cgram: number[]; cursor: number; underline: boolean; blink: boolean; cols: number; rows: number }

export class Hd44780 {
  ddram = new Uint8Array(128).fill(0x20);
  cgram = new Uint8Array(64);
  ac = 0;
  cg = false;
  inc = true;
  autoShift = false;
  dispOn = false;
  cursorOn = false;
  blinkOn = false;
  shift = 0;
  bus8 = true;
  twoLine = false;
  private hi: number | null = null;
  /** Count of latched instructions and characters (tests, activity). */
  writes = 0;

  constructor(readonly size: LcdSize) { this.reset(); }

  /** Power-on state: 8-bit bus, one line, display off, DDRAM blank. */
  reset() {
    this.ddram.fill(0x20); this.cgram.fill(0);
    this.ac = 0; this.cg = false; this.inc = true; this.autoShift = false;
    this.dispOn = false; this.cursorOn = false; this.blinkOn = false; this.shift = 0; this.bus8 = true; this.twoLine = false; this.hi = null; this.writes = 0;
  }

  /** Falling edge of E with the bus levels: `data` holds D0…D7 as bits 0…7 (4-bit mode reads D4…D7 only). */
  strobe(rs: number, rw: number, data: number) {
    if (rw) return;
    if (this.bus8) { this.exec(rs, data & 0xff); return; }
    const nib = (data >> 4) & 15;
    if (this.hi === null) { this.hi = nib; return; }
    const v = (this.hi << 4) | nib;
    this.hi = null;
    this.exec(rs, v);
  }

  private stepAc(d: number) {
    if (this.cg) { this.ac = (this.ac + d) & 0x3f; return; }
    if (!this.twoLine) { this.ac = (this.ac + d + 80) % 80; return; }
    const line = this.ac >= 0x40 ? 1 : 0;
    let pos = (this.ac & 0x3f) + d;
    let l = line;
    if (pos >= 40) { pos = 0; l = 1 - line; } else if (pos < 0) { pos = 39; l = 1 - line; }
    this.ac = l * 0x40 + pos;
  }

  private exec(rs: number, v: number) {
    this.writes++;
    if (rs) {
      if (this.cg) this.cgram[this.ac & 0x3f] = v & 31; else this.ddram[this.ac & 0x7f] = v;
      this.stepAc(this.inc ? 1 : -1);
      if (this.autoShift && !this.cg) this.shift += this.inc ? 1 : -1;
      return;
    }
    if (v & 0x80) { this.cg = false; this.ac = v & 0x7f; return; }
    if (v & 0x40) { this.cg = true; this.ac = v & 0x3f; return; }
    if (v & 0x20) { this.bus8 = !!(v & 0x10); this.twoLine = !!(v & 0x08); this.hi = null; return; }
    if (v & 0x10) { const right = !!(v & 0x04); if (v & 0x08) this.shift += right ? -1 : 1; else this.stepAc(right ? 1 : -1); return; }
    if (v & 0x08) { this.dispOn = !!(v & 0x04); this.cursorOn = !!(v & 0x02); this.blinkOn = !!(v & 0x01); return; }
    if (v & 0x04) { this.inc = !!(v & 0x02); this.autoShift = !!(v & 0x01); return; }
    if (v & 0x02) { this.ac = 0; this.cg = false; this.shift = 0; return; }
    if (v & 0x01) { this.ddram.fill(0x20); this.ac = 0; this.cg = false; this.shift = 0; this.inc = true; }
  }

  /** DDRAM address shown at a visible cell (row 2 and 3 of a 4-row panel continue lines 1 and 2). */
  addrAt(r: number, c: number): number {
    const { cols } = this.size;
    // One-line mode: only the first row shows characters.
    if (!this.twoLine) return (((c + this.shift) % 80) + 80) % 80;
    const line = r % 2, start = r >= 2 ? cols : 0;
    return line * 0x40 + ((((start + c + this.shift) % 40) + 40) % 40);
  }

  view(): LcdView {
    const { cols, rows } = this.size;
    const codes: number[] = [];
    let cursor = -1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = this.addrAt(r, c);
      codes.push(!this.twoLine && r > 0 ? 0x20 : this.ddram[a]);
      if (!this.cg && a === this.ac && cursor < 0 && (this.twoLine || r === 0)) cursor = r * cols + c;
    }
    return { on: this.dispOn, codes, cgram: [...this.cgram], cursor, underline: this.cursorOn, blink: this.blinkOn, cols, rows };
  }

  /** Visible text per row (ASCII; other codes as '?', user glyphs as their digit), for tests and accessibility. */
  text(): string[] {
    const v = this.view();
    const out: string[] = [];
    for (let r = 0; r < v.rows; r++) out.push(v.codes.slice(r * v.cols, (r + 1) * v.cols).map((c) => (c < 8 ? String(c) : c >= 0x20 && c <= 0x7e ? String.fromCharCode(c) : '?')).join(''));
    return out;
  }
}
