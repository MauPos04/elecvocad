import { tr } from '../../core/lang';

/** Intel HEX → flash image (ATmega328P: 32 KB). */
export function parseIntelHex(text: string, size = 0x8000): Uint8Array {
  const out = new Uint8Array(size);
  let base = 0, any = false;
  for (const [n, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (line[0] !== ':' || !/^:[0-9a-fA-F]+$/.test(line) || line.length < 11) throw new Error(tr(`HEX: línea ${n + 1} inválida`, `HEX: invalid line ${n + 1}`));
    const bytes = line.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
    const len = bytes[0], addr = (bytes[1] << 8) | bytes[2], type = bytes[3];
    if (bytes.length !== len + 5) throw new Error(tr(`HEX: longitud incorrecta en la línea ${n + 1}`, `HEX: wrong length on line ${n + 1}`));
    if (bytes.reduce((a, b) => (a + b) & 0xff, 0) !== 0) throw new Error(tr(`HEX: suma de control incorrecta en la línea ${n + 1}`, `HEX: wrong checksum on line ${n + 1}`));
    if (type === 0) {
      for (let i = 0; i < len; i++) { const a = base + addr + i; if (a >= size) throw new Error(tr('HEX: el programa no cabe en 32 KB', 'HEX: the program does not fit in 32 KB')); out[a] = bytes[4 + i]; }
      any = true;
    } else if (type === 1) break;
    else if (type === 2) base = ((bytes[4] << 8) | bytes[5]) << 4;
    else if (type === 4) base = ((bytes[4] << 8) | bytes[5]) << 16;
  }
  if (!any) throw new Error(tr('HEX: sin datos', 'HEX: no data'));
  return out;
}

/** Bytes → Intel HEX text (used by tests and to export assembled programs). */
export function toIntelHex(bytes: Uint8Array | number[]): string {
  const lines: string[] = [];
  const hex2 = (v: number) => v.toString(16).toUpperCase().padStart(2, '0');
  for (let off = 0; off < bytes.length; off += 16) {
    const chunk = Array.from(bytes.slice(off, off + 16));
    const rec = [chunk.length, (off >> 8) & 0xff, off & 0xff, 0, ...chunk];
    const sum = (0x100 - (rec.reduce((a, b) => a + b, 0) & 0xff)) & 0xff;
    lines.push(':' + [...rec, sum].map(hex2).join(''));
  }
  lines.push(':00000001FF');
  return lines.join('\n') + '\n';
}
