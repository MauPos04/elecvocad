import { afterEach, describe, expect, it } from 'vitest';
import { bundledThemes, contrastRatio, relativeLuminance, resolveThemePalette, setScheme, setTheme, defaultTheme } from '../../src/theme';
import { BAND_HEX, C, LED_HEX, WIRE_COLORS, cssVars, refreshColors } from '../../src/circuits/colors';

describe('circuit colours come from the theme', () => {
  afterEach(() => { setScheme('light', false); setTheme(defaultTheme.id, false); refreshColors(); });

  it('C, wires, LEDs and bands follow the active theme and scheme', () => {
    setTheme('cobre', false);
    setScheme('light', false);
    expect(C.breadboardBody).toBe('#fbf8f2');
    expect(C.breadboardBorder).toBe('#cfc3b2');
    expect(C.primary).toBe('#a4502a');
    setScheme('dark', false); // the colour objects refresh through onThemeChange
    expect(C.canvasBg).toBe('#1c1814');
    expect(C.breadboardBody).toBe('#e4dccf'); // the breadboard stays light at night
    expect(C.boardEdge).toBe('#8c7f70');
    expect(C.primary).toBe('#e08a5c');
    expect(cssVars()['--cx-breadboard-body']).toBe('#e4dccf');
    expect(WIRE_COLORS).toHaveLength(10);
    expect(WIRE_COLORS[1].hex).toBe('#d62718');
    expect(WIRE_COLORS[9].hex).toBe('#8c7f70');
    expect(LED_HEX.red.on).toBe('#ff2a1a');
    expect(BAND_HEX.gold).toBe('#c9a227');
  });

  it('no circuit colour is empty or a non-hex literal, in any theme and scheme', () => {
    for (const def of bundledThemes) for (const scheme of ['light', 'dark'] as const) {
      refreshColors(resolveThemePalette(def, scheme));
      for (const [k, v] of Object.entries(C)) expect(v, `${def.id}/${scheme}/${k}`).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/);
      for (const w of WIRE_COLORS) expect(w.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('every theme keeps the breadboard light at night and legible (AA)', () => {
    for (const def of bundledThemes) for (const scheme of ['light', 'dark'] as const) {
      const t = resolveThemePalette(def, scheme);
      const k = t.circuits;
      const id = `${def.id}/${scheme}`;
      expect(relativeLuminance(k.board), `${id} board is light`).toBeGreaterThan(0.5);
      expect(contrastRatio(k.boardInk, k.board), `${id} board ink`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(k.boardMuted, k.board), `${id} board numbers`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(k.boardEdge, k.canvas), `${id} board edge / canvas`).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(k.wireCasing, k.board), `${id} wire casing / board`).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(k.silk, k.pcb), `${id} silkscreen`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
