import { describe, expect, it } from 'vitest';
import { bridgeDiagonals, normalizeText, signedArea, SUPPORTED_CHARS, textGeometry, traceBitmap } from '../../src/core/font';
import { meshTopology, meshVolume, normalizeGeometry } from '../../src/core/geometry-utils';

describe('pixel font', () => {
  it('every supported glyph extrudes to a closed solid', () => {
    for (const ch of SUPPORTED_CHARS) {
      const g = normalizeGeometry(textGeometry(ch === ' ' ? '-' : ch));
      expect(meshTopology(g).closed, ch).toBe(true);
      expect(meshVolume(g), ch).toBeGreaterThan(0);
    }
  });

  it('normalizes case, accents and unknown characters', () => {
    expect(normalizeText('Añé~')).toBe('AÑE?');
  });

  it('traces a square with a hole into one outer (CCW) and one hole (CW) loop', () => {
    const bm = [[true, true, true], [true, false, true], [true, true, true]];
    const loops = traceBitmap(bm);
    expect(loops).toHaveLength(2);
    expect(loops.map(signedArea).sort((a, b) => a - b)).toEqual([-1, 9]);
  });

  it('bridges pixels that only touch diagonally', () => {
    const out = bridgeDiagonals([[true, false], [false, true]]);
    expect(out.flat().filter(Boolean).length).toBe(3);
  });
});
