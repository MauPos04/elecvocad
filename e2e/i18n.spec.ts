import { expect, test, type Page } from '@playwright/test';
import { openApp, placeShape } from './helpers';

/** Accented letters and inverted marks only occur in Spanish text; the language names in the picker are the only allowed exception. */
const SPANISH = /[áéíóúñ¿¡]/i;
const ALLOWED = new Set(['Español', 'Idioma / Language']);

const english = (page: Page) => page.addInitScript(() => { try { if (!localStorage.getItem('elecvocad:lang')) localStorage.setItem('elecvocad:lang', 'en'); } catch { /* */ } });

/** Every text node and every title / aria-label / placeholder / alt in the document (open or closed panels and dialogs). */
async function spanishLeftovers(page: Page): Promise<string[]> {
  const items = await page.evaluate(() => {
    const out: string[] = [];
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = tw.nextNode())) { const s = n.textContent?.trim(); if (s && !n.parentElement?.closest('script,style')) out.push(s); }
    for (const el of document.body.querySelectorAll('*')) for (const a of ['title', 'aria-label', 'placeholder', 'alt']) { const v = el.getAttribute(a); if (v) out.push(v); }
    out.push(document.title);
    return out;
  });
  return [...new Set(items)].filter((s) => SPANISH.test(s) && !ALLOWED.has(s));
}

test('v1.0.2: Spanish by default; the language picker is visible in both modes and the choice survives a reload', async ({ page }) => {
  await openApp(page, { fresh: true });
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByTestId('cx-lang-picker')).toBeVisible();
  await expect(page.getByTestId('cx-lang-picker')).toHaveAttribute('title', 'Idioma / Language');
  await expect(page.getByTestId('cx-lang')).toHaveValue('es');
  await expect(page.getByTestId('example-blink')).toHaveText('LED parpadeante');

  await page.getByTestId('cx-lang').selectOption('en');
  await expect(page.getByTestId('example-blink')).toHaveText('Blinking LED');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.reload();
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws && (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('cx-lang')).toHaveValue('en');
  await expect(page.getByTestId('example-blink')).toHaveText('Blinking LED');
  await expect(page.getByTestId('cx-start')).toContainText('Start');

  await page.getByTestId('mode-3d').click();
  await expect(page.getByTestId('lang-picker')).toBeVisible();
  await expect(page.getByTestId('lang-select')).toHaveValue('en');
  await expect(page.getByTestId('lang-select').locator('option')).toHaveText(['Español', 'English']);
  await page.getByTestId('lang-select').selectOption('es');
  await expect(page.getByTestId('btn-ortho')).toHaveText('Perspectiva');
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('lang-select')).toHaveValue('es');
});

test('v1.0.2: with English chosen, the circuit workspace, code panel, blocks, 3D view and case dialog show no Spanish', async ({ page }) => {
  await english(page);
  await openApp(page, { fresh: true });
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  // First run: the Blink example comes with English code.
  await expect.poll(() => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.find((p: any) => p.type === 'ev1')?.props.code ?? '')).toContain('// Blink:');
  await expect(page.getByTestId('cx-time')).toHaveText(/^\d\d:\d\d\.\d$/);
  expect(await spanishLeftovers(page)).toEqual([]);

  await page.getByTestId('cx-code-toggle').click();
  await page.getByTestId('code-examples').selectOption('traffic');
  await expect(page.getByTestId('code-editor')).toContainText('const int GREEN = 10;');
  const dialogs: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept(); });
  await page.getByTestId('code-mode-blocks').click();
  await expect(page.locator('.cx-blocks .blocklyMainBackground')).toBeVisible({ timeout: 20_000 });
  expect(dialogs.filter((m) => SPANISH.test(m))).toEqual([]);
  await page.getByTestId('tab-console').click();
  expect(await spanishLeftovers(page)).toEqual([]);

  await page.getByTestId('circuit-view-3d').click();
  await expect(page.getByTestId('cx-3d')).toBeVisible();
  await page.getByTestId('circuit-view-2d').click();
  await page.getByTestId('part-gencase').click();
  await expect(page.getByTestId('case-dialog')).toBeVisible();
  await expect(page.getByTestId('case-info')).toContainText('Outside');
  expect(await spanishLeftovers(page)).toEqual([]);
  await page.getByTestId('case-close').click();
});

test('v1.0.2: English terminal names, .hex errors and sketches in the circuit editor', async ({ page }) => {
  await english(page);
  await openApp(page, { fresh: true });
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await page.locator('.cx-pin[data-name="ánodo +"]').first().dispatchEvent('pointerover', { bubbles: true, clientX: 300, clientY: 300 });
  await expect(page.getByTestId('cx-tip')).toHaveText('anode +');

  await page.getByTestId('cx-code-toggle').click();
  await page.getByTestId('hex-input').setInputFiles({ name: 'broken.hex', mimeType: 'text/plain', buffer: Buffer.from(':zz\n') });
  await page.getByTestId('cx-start').click();
  await page.getByTestId('tab-console').click();
  await expect(page.getByTestId('cx-console')).toContainText('Invalid .hex file: HEX: invalid line 1');
});

test('v1.0.2: with English chosen, the 3D editor names shapes, presets and errors in English', async ({ page }) => {
  await english(page);
  await openApp(page);
  await expect(page.getByTestId('btn-ortho')).toHaveText('Perspective');
  await page.getByTestId('btn-ortho').click();
  await expect(page.getByTestId('btn-ortho')).toHaveText('Orthographic');
  await expect(page.getByTestId('btn-delete')).toHaveAttribute('aria-label', 'Delete (Del)');

  await placeShape(page, 'box', [0, 0, 0]);
  await expect(page.getByTestId('insp-name')).toHaveValue('Box');
  await page.getByTestId('tab-texto').click();
  await expect(page.getByTestId('shape-text-hola')).toHaveAttribute('aria-label', 'Add: Hello');
  await page.getByTestId('shape-search').fill('zzz');
  await expect(page.getByTestId('shape-empty')).toContainText('No results for \u201czzz\u201d');
  await page.getByTestId('shape-search').fill('');

  await page.getByTestId('open-input').setInputFiles({ name: 'broken.elecvocad.json', mimeType: 'application/json', buffer: Buffer.from('{nope') });
  await expect(page.getByTestId('toast')).toContainText('Could not open the project: The file is not valid JSON.');

  await page.getByTestId('btn-help').click();
  await expect(page.getByTestId('help-dialog')).toBeVisible();
  expect(await spanishLeftovers(page)).toEqual([]);
});
