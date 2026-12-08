import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

/** Circuits focus (fase A): first run opens in Circuit mode with Blink running; 3D is reachable and (since 1.4.0) offers every shape again. */
test('first run: opens in Circuit mode with Blink on the EV-1, the LED blinks, 3D stays reachable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await openApp(page, { fresh: true });
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws);
  await expect(page.getByTestId('circuits')).toBeVisible();
  await expect(page.getByTestId('mode-circuit')).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.some((p: any) => p.type === 'ev1')), { timeout: 10_000 }).toBe(true);
  const led = page.locator('[data-type=led]').first();
  const seen = new Set<string>();
  await expect.poll(async () => { seen.add((await led.getAttribute('data-state')) ?? ''); return seen.has('on'); }, { timeout: 30_000 }).toBe(true);
  // Circuits-first parts catalogue (C3D-US-07) and the example name (C3D-US-06.2).
  await expect(page.getByTestId('example-blink')).toHaveText('LED parpadeante');
  const heads = await page.locator('.cx-plist h3').allTextContents();
  expect(heads).toEqual(['Placas', 'Básicos', 'Sensores', 'Semiconductores', 'Circuitos integrados', 'Lógica digital', 'Actuadores', 'Alimentación', 'Instrumentos', 'Cajas / accesorios']);
  await page.getByTestId('cx-search').fill('servo');
  await expect(page.getByTestId('part-servo')).toBeVisible();
  await page.getByTestId('cx-search').fill('');
  expect(await page.locator('[data-testid=mode-bar] button').first().textContent()).toBe('Circuito');
  // 3D mode is still there; box and cylinder (enclosures) come first, the other shapes are back (1.4.0).
  await page.getByTestId('mode-3d').click();
  await expect(page.getByTestId('shape-box')).toBeVisible();
  await expect(page.getByTestId('shape-cylinder')).toBeVisible();
  for (const s of ['cone', 'torus', 'pyramid', 'sphere', 'star']) await expect(page.getByTestId(`shape-${s}`)).toBeVisible();
  const first = await page.locator('.shape-list > [data-testid^="shape-"]').evaluateAll((els) => els.slice(0, 2).map((e) => e.getAttribute('data-testid')));
  expect(first).toEqual(['shape-box', 'shape-cylinder']);
  await page.getByTestId('tab-texto').click();
  await expect(page.getByTestId('shape-text-abc')).toBeVisible();
  expect(errors).toEqual([]);
  // Second visit: the example is not re-inserted over the user's work.
  await page.reload();
  // The circuit workspace exists before the app restores the saved project (that happens once the CSG engine is up),
  // so wait for both before reading the restored circuit.
  await page.waitForFunction(() => !!(window as any).__elecvocadCircuits?.ws && (window as any).__elecvocad?.ready === true);
  expect(await page.evaluate(() => (window as any).__elecvocadCircuits.store.doc.parts.filter((p: any) => p.type === 'ev1').length)).toBe(1);
});

test('an old project with legacy primitives (cone, torus) still loads', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { const E = (window as any).__elecvocad; E.app.addShape('cone', [0, 0, 0]); E.app.addShape('torus', [40, 0, 0]); });
  const json = await page.evaluate(() => { const E = (window as any).__elecvocad; return JSON.stringify(E.store.doc.objects.map((o: any) => o.primitive)); });
  expect(json).toBe('["cone","torus"]');
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  expect(await page.evaluate(() => (window as any).__elecvocad.store.doc.objects.map((o: any) => o.primitive))).toEqual(['cone', 'torus']);
});

test('a legacy 3D-only project opens in 3D mode and keeps its solids', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      if (localStorage.getItem('elecvocad:autosave')) return;
      localStorage.setItem('elecvocad:autosave', JSON.stringify({ format: 'elecvocad-project', version: 1, name: 'Viejo', savedAt: new Date().toISOString(), settings: {}, objects: [] }));
    } catch { /* */ }
  });
  await openApp(page, { fresh: true });
  // Build a 3D-only project through the app, then reload without a stored mode.
  await page.evaluate(() => { localStorage.removeItem('elecvocad:mode'); (window as any).__elecvocad.app.addShape('cone', [0, 0, 0]); });
  await page.waitForTimeout(1500);
  await page.evaluate(() => localStorage.removeItem('elecvocad:mode'));
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await expect(page.getByTestId('mode-3d')).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => (window as any).__elecvocad.store.doc.objects.length)).toBe(1);
});
