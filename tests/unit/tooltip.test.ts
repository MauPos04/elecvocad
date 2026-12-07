import { describe, expect, it } from 'vitest';
import { parseTitle } from '../../src/ui/tooltip';

describe('tooltip titles', () => {
  it('extracts shortcut keys from "Text (Keys)"', () => {
    expect(parseTitle('Deshacer (Ctrl+Z)')).toEqual({ text: 'Deshacer', keys: ['Ctrl', 'Z'] });
    expect(parseTitle('Separar (Ctrl+Shift+G)')).toEqual({ text: 'Separar', keys: ['Ctrl', 'Shift', 'G'] });
    expect(parseTitle('Mover (1)')).toEqual({ text: 'Mover', keys: ['1'] });
    expect(parseTitle('Borrar (Supr)')).toEqual({ text: 'Borrar', keys: ['Supr'] });
  });
  it('keeps plain text and non-shortcut parentheses', () => {
    expect(parseTitle('Vista inicial')).toEqual({ text: 'Vista inicial', keys: [] });
    expect(parseTitle('Escalado simétrico (centro fijo)')).toEqual({ text: 'Escalado simétrico (centro fijo)', keys: [] });
    expect(parseTitle('Plano (mm)')).toEqual({ text: 'Plano (mm)', keys: [] });
  });
});
