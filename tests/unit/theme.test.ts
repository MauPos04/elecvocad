import { afterEach, describe, expect, it } from 'vitest';
import {
  CIRCUIT_VARS, CSS_VARS, WIRE_COLORS, bundledThemes, contrastRatio,
  currentSchemePref, currentTheme, defaultTheme, hexToInt, listThemes,
  registerTheme, resolveThemePalette, setScheme, setTheme,
} from '../../src/theme';
import { addPrimitive, holeColor, SHAPE_DEFAULTS } from '../../src/core/ops';
import { emptyDocument } from '../../src/core/types';

describe('theme tokens', () => {
  afterEach(() => {
    setScheme('light', false);
    setTheme(defaultTheme.id, false);
  });

  it('defaults to Taller de cobre light and keeps the previous palette as clasico', () => {
    expect(defaultTheme.id).toBe('cobre');
    expect(currentTheme().id).toBe('cobre');
    expect(currentTheme().scheme).toBe('light');
    expect(defaultTheme.css.bg).toBe('#f6f3ee');
    expect(defaultTheme.css.accent).toBe('#a4502a');
    expect(defaultTheme.scene.plane).toBe('#fbf8f3');
    expect(defaultTheme.shapes.box).toBe('#c4683a');
    expect(listThemes().map((t) => t.id)).toEqual(['cobre', 'clasico', 'plano', 'bloques']);
    setTheme('clasico', false);
    expect(currentTheme().css.accent).toBe('#1b7a54'); // light clasico
    setScheme('dark', false);
    expect(currentTheme().id).toBe('clasico');
    expect(currentTheme().scheme).toBe('dark');
    expect(currentTheme().css.accent).toBe('#3ddc97');
    expect(currentTheme().shapes.box).toBe('#5bc4a8');
    setScheme('light', false);
    setTheme('default', false); // alias → cobre
    expect(currentTheme().id).toBe('cobre');
    expect(currentTheme().scheme).toBe('light');
    expect(hexToInt('#1e2327')).toBe(0x1e2327);
    expect(hexToInt('#fff')).toBe(0xffffff);
    expect(Object.values(CSS_VARS)).toContain('--accent-2');
    expect(Object.values(CIRCUIT_VARS)).toContain('--circ-board');
  });

  it('switches Taller de cobre to its dark scheme and back', () => {
    setScheme('dark', false);
    expect(currentTheme().id).toBe('cobre');
    expect(currentTheme().scheme).toBe('dark');
    expect(currentTheme().css.bg).toBe('#17130f'); // cobre-noche (design v2)
    expect(currentTheme().css.accent).toBe('#e08a5c');
    expect(currentTheme().circuits.board).toBe('#e4dccf');
    expect(currentTheme().circuits.boardEdge).toBe('#8c7f70');
    setScheme('system', false);
    expect(currentSchemePref()).toBe('system');
    expect(currentTheme().scheme).toBe('light'); // no dark OS preference in tests
  });

  it('new shapes and imported-mesh defaults follow the active theme', () => {
    expect(SHAPE_DEFAULTS.box.color).toBe('#c4683a');
    expect(addPrimitive(emptyDocument(), 'box').doc.objects[0].color).toBe('#c4683a');
    expect(holeColor()).toBe('#8e97a1');
    const alt = {
      ...defaultTheme,
      id: 'test-alt',
      name: 'Test',
      shapes: { ...defaultTheme.shapes, box: '#abcdef' as const },
      scene: { ...defaultTheme.scene, hole: '#123456' as const },
    };
    registerTheme(alt);
    setTheme('test-alt', false);
    expect(SHAPE_DEFAULTS.box.color).toBe('#abcdef');
    expect(addPrimitive(emptyDocument(), 'box').doc.objects[0].color).toBe('#abcdef');
    expect(holeColor()).toBe('#123456');
  });

  it('publishes the same Okabe–Ito wire palette on every theme and scheme', () => {
    for (const t of bundledThemes) {
      expect([...t.light.circuits.wires]).toEqual([...WIRE_COLORS]);
      expect([...t.dark.circuits.wires]).toEqual([...WIRE_COLORS]);
    }
    expect(WIRE_COLORS[0]).toBe('#000000');
    expect(WIRE_COLORS[1]).toBe('#d62718');
  });

  it('meets WCAG AA for primary text pairs on every bundled theme and scheme', () => {
    const failures: string[] = [];
    for (const def of bundledThemes) {
      for (const scheme of ['light', 'dark'] as const) {
        const t = resolveThemePalette(def, scheme);
        const pairs: [string, string, string, number][] = [
          ['texto / fondo', t.css.text, t.css.bg, 4.5],
          ['texto / panel', t.css.text, t.css.panel, 4.5],
          ['texto / panel-2', t.css.text, t.css.panel2, 4.5],
          ['secundario / fondo', t.css.muted, t.css.bg, 4.5],
          ['secundario / panel', t.css.muted, t.css.panel, 4.5],
          ['sobre acento', t.css.onAccent, t.css.accent, 4.5],
          ['toast', t.css.toastText, t.css.toast, 4.5],
          ['enlace / panel', t.css.accent, t.css.panel, 4.5],
          ['éxito / panel', t.css.success, t.css.panel, 4.5],
          ['aviso / panel', t.css.warning, t.css.panel, 4.5],
          ['error / panel', t.css.danger, t.css.panel, 4.5],
          ['simulación on', t.circuits.runText, t.circuits.runBg, 4.5],
          ['serie', t.circuits.serialText, t.circuits.serialBg, 4.5],
          ['foco / panel (gráfico)', t.css.accent2, t.css.panel, 3],
          ['selección / plano (gráfico)', t.scene.select, t.scene.plane, 3],
          ['tooltip', t.ui.tooltipText, t.ui.tooltipBg, 4.5],
          ['kbd', t.ui.kbdText, t.ui.kbdBg, 4.5],
          ['pestaña / panel', t.ui.tabText, t.css.panel, 4.5],
          ['pestaña activa / panel', t.ui.tabActiveText, t.css.panel, 4.5],
          ['texto / barra de estado', t.css.text, t.ui.statusBg, 4.5],
          ['secundario / barra de estado', t.css.muted, t.ui.statusBg, 4.5],
          ['chip', t.css.text, t.ui.chipBg, 4.5],
          ['texto / miniatura', t.css.text, t.ui.thumbBg, 4.5],
          ['texto / hover', t.css.text, t.ui.hoverBg, 4.5],
          ['cubo de vista: texto', t.ui.viewcubeText, t.ui.viewcubeFace, 4.5],
          ['cubo de vista: arista / visor (gráfico)', t.ui.viewcubeEdge, t.scene.background, 3],
          ['foco / visor (gráfico)', t.css.accent2, t.scene.background, 3],
          ['etiqueta X / panel-2', t.css.danger, t.css.panel2, 4.5],
          ['etiqueta Y / panel-2', t.css.success, t.css.panel2, 4.5],
          ['protoboard: etiquetas', t.circuits.boardInk, t.circuits.board, 4.5],
          ['placa: serigrafía', t.circuits.silk, t.circuits.pcb, 4.5],
        ];
        if (def.id === 'cobre') {
          pairs.push(
            ['primario como texto / panel-2', t.css.accent, t.css.panel2, 4.5],
            ['etiqueta Z / panel-2', t.css.secondary, t.css.panel2, 4.5],
            ['protoboard: números', t.circuits.boardMuted, t.circuits.board, 4.5],
            ['protoboard / lienzo (canto, gráfico)', t.circuits.boardEdge, t.circuits.canvas, 3],
          );
        }
        for (const [label, fg, bg, min] of pairs) {
          const r = contrastRatio(fg as `#${string}`, bg as `#${string}`);
          if (r + 1e-6 < min) failures.push(`${t.id}/${scheme} ${label}: ${r.toFixed(2)} < ${min} (${fg} on ${bg})`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
