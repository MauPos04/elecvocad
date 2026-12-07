import { describe, expect, it } from 'vitest';
import {
  PANEL_KEY, RAIL_WIDTH, clampPanelWidth, columnWidth, defaultPanels, loadPanels, savePanels,
} from '../../src/ui/panels';

describe('side panels', () => {
  it('clamps widths and loads stored state', () => {
    expect(clampPanelWidth(100)).toBe(160);
    expect(clampPanelWidth(999)).toBe(420);
    expect(clampPanelWidth(210)).toBe(210);
    const mem: Record<string, string> = {};
    const storage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    const state = defaultPanels();
    state.left.collapsed = true;
    state.right.width = 300;
    savePanels(state, storage);
    expect(mem[PANEL_KEY]).toContain('300');
    const loaded = loadPanels(storage);
    expect(loaded.left.collapsed).toBe(true);
    expect(loaded.right.width).toBe(300);
    expect(columnWidth(loaded.left)).toBe(RAIL_WIDTH);
    expect(columnWidth(loaded.right)).toBe(300);
    expect(loadPanels({ getItem: () => 'not-json' }).left.width).toBe(236);
  });
});
