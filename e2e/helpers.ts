import { expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

/** Phase-1 QA screenshots go next to the app (outside the repo) unless SCREENSHOT_DIR is set. Circuit e2e uses SCREENSHOT_DIR_CIRCUITS / ../screenshots-qa-circuits. */
export const SHOTS = process.env.SCREENSHOT_DIR ?? resolve(process.cwd(), '../screenshots-qa');
mkdirSync(SHOTS, { recursive: true });

export async function shot(page: Page, name: string) {
  await page.waitForTimeout(150);
  await page.screenshot({ path: resolve(SHOTS, `${name}.png`) });
}

/** Types the catalogue no longer offers (circuits focus): they are still valid in documents, so tests add them through the app API. */
const HIDDEN_TYPES = new Set(['sphere', 'cone', 'pyramid', 'wedge', 'roof', 'halfsphere', 'torus', 'tube', 'paraboloid', 'polygon', 'star', 'heart', 'gear']);

/** Opens the app the way the 3D editor tests expect: 3D mode, no first-run welcome example. Pass `{ fresh: true }` for the real first-run experience. */
export async function openApp(page: Page, opts: { fresh?: boolean } = {}) {
  if (!opts.fresh) {
    await page.addInitScript(() => {
      try { if (!localStorage.getItem('elecvocad:mode')) localStorage.setItem('elecvocad:mode', '3d'); localStorage.setItem('elecvocad:welcomed', '1'); } catch { /* */ }
    });
  }
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
}

export type Obj = { id: string; kind: string; hole: boolean; name: string; transform: { position: number[]; rotation: number[]; scale: number[] }; children?: Obj[]; mode?: string };

export const objects = (page: Page) => page.evaluate(() => (window as any).__elecvocad.store.doc.objects as Obj[]);
export const selection = (page: Page) => page.evaluate(() => (window as any).__elecvocad.store.selection as string[]);
export const metrics = (page: Page) => page.evaluate(() => (window as any).__elecvocad.metrics());

export async function canvasBox(page: Page) {
  const b = await page.getByTestId('viewport-canvas').boundingBox();
  if (!b) throw new Error('no canvas');
  return b;
}

/** Click a shape in the panel, then click the plane at the screen point of a world position. */
export async function placeShape(page: Page, type: string, world: [number, number, number] = [0, 0, 0]) {
  const p = await page.evaluate((w) => (window as any).__elecvocad.viewport.worldToScreen(w), world);
  if (HIDDEN_TYPES.has(type)) await page.evaluate(([t, w]) => (window as any).__elecvocad.app.addShape(t, w), [type, world] as const);
  else {
    await page.getByTestId(`shape-${type}`).click();
    await page.mouse.click(p.x, p.y);
  }
  await expect.poll(async () => (await objects(page)).length).toBeGreaterThan(0);
}

export async function setField(page: Page, testId: string, value: string) {
  const input = page.getByTestId(testId);
  await input.fill(value);
  await input.press('Enter');
}

export async function clickObject(page: Page, id: string, modifiers: ('Shift')[] = []) {
  const p = await page.evaluate((i) => (window as any).__elecvocad.viewport.projectToScreen(i), id);
  await page.mouse.move(p.x, p.y);
  if (modifiers.includes('Shift')) await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.up();
  if (modifiers.includes('Shift')) await page.keyboard.up('Shift');
}

/** «Nuevo» in the 3D editor now returns to Circuit mode with the blink example (C3D-US-06.1); tests that keep modelling go back to 3D design. */
export async function newProject3d(page: Page) {
  await page.getByTestId('btn-new').click();
  await expect(page.getByTestId('circuits')).toBeVisible();
  await page.getByTestId('mode-3d').click();
  await expect(page.getByTestId('viewport-canvas')).toBeVisible();
}
