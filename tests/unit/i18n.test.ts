import { afterEach, describe, expect, it } from 'vitest';
import { setLang } from '../../src/core/lang';
import { addPrimitive, group } from '../../src/core/ops';
import { emptyDocument } from '../../src/core/types';
import { parseProject } from '../../src/core/serialize';
import { parseIntelHex } from '../../src/circuits/mcu/hex';
import { EXAMPLES, SKETCHES_EN, SKETCHES_ES, sketches } from '../../src/circuits/examples';
import { pinLabel } from '../../src/circuits/i18n';
import { SimEngine } from '../../src/circuits/sim/engine';
import { CATALOG } from '../../src/circuits/catalog';
import { CATALOG_ITEMS } from '../../src/ui/catalog-state';
import { LANG_LABEL, LANG_OPTIONS, quote, themeName } from '../../src/ui/i18n';
import { listThemes } from '../../src/theme';

/** Accented letters and inverted marks only occur in Spanish text. */
const SPANISH = /[áéíóúñ¿¡]/i;

afterEach(() => setLang('es'));

describe('English UI: example sketches (v1.0.2)', () => {
  it('both languages offer the same sketches', () => {
    expect(Object.keys(SKETCHES_EN).sort()).toEqual(Object.keys(SKETCHES_ES).sort());
  });
  it('the English sketches have no Spanish comments or identifiers', () => {
    for (const [k, code] of Object.entries(SKETCHES_EN)) {
      expect(code, k).not.toMatch(SPANISH);
      expect(code, k).not.toMatch(/\b(encender|VERDE|AMARILLO|ROJO|pulsado|lectura|brazo|notas|se ejecuta|se repite)\b/);
    }
  });
  it('sketches() follows the language; Spanish stays the default', () => {
    expect(sketches()).toBe(SKETCHES_ES);
    setLang('en');
    expect(sketches()).toBe(SKETCHES_EN);
  });
  for (const ex of EXAMPLES) {
    it(`${ex.id}: the English example builds with English code and simulates without errors`, () => {
      setLang('en');
      const doc = ex.build();
      const board = doc.parts.find((p) => p.type === 'ev1');
      if (board) expect(Object.values(SKETCHES_EN)).toContain(board.props.code);
      const e = new SimEngine(doc);
      expect(e.start()).toEqual([]);
      for (let t = 0; t < 2000; t += 16) e.frame(16, 1e9);
    });
  }
});

describe('English UI: messages from the core and the circuits (v1.0.2)', () => {
  it('project file errors are translated', () => {
    expect(() => parseProject('{nope')).toThrow('El archivo no es JSON válido.');
    setLang('en');
    expect(() => parseProject('{nope')).toThrow('The file is not valid JSON.');
    expect(() => parseProject('{"format":"x"}')).toThrow(/^Not an .+ project\.$/);
  });
  it('.hex errors are translated', () => {
    setLang('en');
    expect(() => parseIntelHex(':zz')).toThrow('HEX: invalid line 1');
    expect(() => parseIntelHex('')).toThrow('HEX: no data');
  });
  it('group names follow the language', () => {
    let d = addPrimitive(emptyDocument(), 'box').doc;
    d = addPrimitive(d, 'cylinder').doc;
    setLang('en');
    const ids = d.objects.map((o) => o.id);
    expect(group(d, ids, 'union').doc.objects[0].name).toBe('Group');
    expect(group(d, ids, 'bundle').doc.objects[0].name).toBe('Bundle');
  });
  it('addPrimitive takes the display name from the caller', () => {
    expect(addPrimitive(emptyDocument(), 'box', { name: 'Box' }).doc.objects[0].name).toBe('Box');
    expect(addPrimitive(emptyDocument(), 'box').doc.objects[0].name).toBe('Caja');
  });
  it('every Spanish terminal name has an English label', () => {
    setLang('en');
    for (const def of Object.values(CATALOG)) for (const p of def.pins) expect(pinLabel(p.name), `${def.type}.${p.id}`).not.toMatch(SPANISH);
    expect(pinLabel('ánodo +')).toBe('anode +');
    expect(pinLabel('cursor')).toBe('wiper');
    setLang('es');
    expect(pinLabel('ánodo +')).toBe('ánodo +');
  });
});

describe('English UI: catalogue, themes and language picker (v1.0.2)', () => {
  it('the greeting text preset follows the language and keeps its id', () => {
    const hello = CATALOG_ITEMS.find((i) => i.id === 'text-hola')!;
    expect([hello.name, hello.params?.text]).toEqual(['Hola', 'Hola']);
    setLang('en');
    expect([hello.name, hello.params?.text]).toEqual(['Hello', 'Hello']);
  });
  it('built-in theme names are translated', () => {
    setLang('en');
    for (const th of listThemes()) expect(themeName(th.id, th.name), th.id).not.toMatch(SPANISH);
    expect(themeName('cobre', 'x')).toBe('Copper workshop');
    setLang('es');
    expect(themeName('cobre', 'x')).toBe('Taller de cobre');
  });
  it('quotation marks follow the language', () => {
    expect(quote('a')).toBe('«a»');
    setLang('en');
    expect(quote('a')).toBe('“a”');
  });
  it('the picker names each language in itself and is labelled in both', () => {
    expect(LANG_OPTIONS).toEqual([['es', 'Español'], ['en', 'English']]);
    expect(LANG_LABEL).toContain('Idioma');
    expect(LANG_LABEL).toContain('Language');
  });
});
