import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { clickObject, objects, openApp, placeShape, shot } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

const panel = (page: Page) => page.getByTestId('physics-panel');
/** Where the viewport draws an object right now (the preview moves nodes without touching the document). */
const drawnAt = (page: Page, id: string) => page.evaluate((i) => { const m = (window as any).__elecvocad.viewport.nodes.get(i).node.matrix.elements; return [m[12], m[13], m[14]]; }, id);
const byName = async (page: Page, name: string) => (await objects(page)).find((o) => o.name === name)!;
const runAndWait = async (page: Page) => {
  await page.getByTestId('phys-run').click();
  await expect(panel(page)).not.toHaveAttribute('data-frames', '0', { timeout: 30000 });
};

test('F1-US-59/61/63/65: the example runs; scrub the timeline, paths and joints drawn; back to the design; light', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.getByTestId('btn-physics').click();
  await expect(panel(page)).toBeVisible();
  await page.getByTestId('phys-example').click();
  await expect.poll(async () => (await objects(page)).length).toBe(11);
  await expect(page.getByTestId('phys-joint')).toHaveCount(3);
  await runAndWait(page);
  await expect(panel(page)).toHaveAttribute('data-frames', '301');
  await expect(page.getByTestId('phys-status')).toContainText('7 cuerpos');
  const bob = await byName(page, 'Péndulo');
  const before = bob.transform.position;
  await page.getByTestId('phys-slider').fill('150');
  await expect(page.getByTestId('phys-time')).toHaveText('2,5 s');
  // The preview moves the bob on screen; the document keeps the design.
  const shown = await drawnAt(page, bob.id);
  expect(Math.hypot(shown[0] - before[0], shown[2] - before[2])).toBeGreaterThan(5);
  expect((await byName(page, 'Péndulo')).transform.position).toEqual(before);
  await expect(panel(page)).toHaveAttribute('data-traces', '6');
  await shot(page, 'f11-01-fisica-ejemplo-claro');
  // Play runs to the end on its own.
  await page.getByTestId('phys-play').click();
  await expect(page.getByTestId('phys-time')).toHaveText('5 s', { timeout: 20000 });
  await page.getByTestId('phys-back').click();
  await expect(panel(page)).toHaveAttribute('data-frames', '0');
  expect(await drawnAt(page, bob.id)).toEqual(before);
  expect(errors).toEqual([]);
});

test('F1-US-59/61/62: a shape gets role, material, speed and a motor hinge; night', async ({ page }) => {
  await placeShape(page, 'box', [0, 0, 0]);
  const [box] = await objects(page);
  await page.getByTestId('btn-physics').click();
  await clickObject(page, box.id);
  await expect(page.getByTestId('phys-body')).toBeVisible();
  await expect(page.getByTestId('phys-mass')).toContainText('9,9 g');
  await page.getByTestId('phys-material').selectOption('metal');
  await expect(page.getByTestId('phys-mass')).toContainText('62,8 g');
  await page.getByTestId('phys-v0-x').fill('300');
  await page.getByTestId('phys-v0-x').press('Enter');
  await page.getByTestId('phys-trace').check();
  await page.getByTestId('joint-add-hinge').click();
  await expect(page.getByTestId('phys-joint')).toHaveCount(1);
  await page.getByTestId('joint-motor').check();
  await expect(page.getByTestId('joint-rpm')).toHaveValue('30');
  await page.getByTestId('joint-rpm').fill('60');
  await page.getByTestId('joint-rpm').press('Enter');
  const p = await page.evaluate(() => (window as any).__elecvocad.app.phys.phys);
  expect(p.bodies[box.id]).toMatchObject({ role: 'dynamic', material: 'metal', v0: [300, 0, 0], trace: true });
  expect(p.joints[0]).toMatchObject({ kind: 'hinge', a: box.id, b: null, axis: 'z', motor: { rpm: 60, torque: 0.5 } });
  await runAndWait(page);
  // Hinged to the world at its centre: it turns in place and does not fall.
  // A quarter of a second at 60 rpm is about a quarter turn: the drawn x axis now points along ±Y.
  await page.getByTestId('phys-slider').fill('15');
  const xAxis = await page.evaluate((i) => { const m = (window as any).__elecvocad.viewport.nodes.get(i).node.matrix.elements; return [m[0], m[1]]; }, box.id);
  expect(Math.abs(xAxis[1]) / Math.hypot(xAxis[0], xAxis[1])).toBeGreaterThan(0.8);
  const c = await page.evaluate((i) => (window as any).__elecvocad.app.phys.centreNow(i), box.id);
  expect(c[2]).toBeCloseTo(10, 0);
  await page.getByTestId('scheme-dark').click();
  await shot(page, 'f11-02-fisica-motor-noche');
  await page.getByTestId('joint-delete').click();
  await expect(page.getByTestId('phys-joint')).toHaveCount(0);
});

test('F1-US-63: apply this moment is one undo step; data as CSV', async ({ page }) => {
  await placeShape(page, 'sphere', [0, 0, 0]);
  const [ball] = await objects(page);
  await page.evaluate((id) => { const s = (window as any).__elecvocad.store; s.run('lift', (d: any) => (window as any).__elecvocad.ops.setTransform(d, id, { position: [0, 0, 80] })); }, ball.id);
  await page.getByTestId('btn-physics').click();
  await runAndWait(page);
  await page.getByTestId('phys-slider').fill('300');
  const dl = page.waitForEvent('download');
  await page.getByTestId('phys-csv').click();
  const csv = readFileSync(await (await dl).path(), 'utf8').trim().split('\n');
  expect(csv[0]).toBe('t (s),cuerpo,x (mm),y (mm),z (mm),vx (mm/s),vy (mm/s),vz (mm/s),rapidez (mm/s)');
  expect(csv.length).toBe(302);
  // At 5 s the ball rests on the floor (its centre 10 mm up; its origin, the bottom point, turns as it rolls).
  const c = await page.evaluate((i) => (window as any).__elecvocad.app.phys.centreNow(i), ball.id);
  expect(c[2]).toBeCloseTo(10, 0);
  await page.getByTestId('phys-apply').click();
  await expect.poll(async () => (await objects(page))[0].transform.position[2]).toBeLessThan(25);
  expect((await objects(page))[0].transform.scale).toEqual(ball.transform.scale);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await objects(page))[0].transform.position[2]).toBe(80);
});

test('F1-US-64: physics is saved with the project and survives a reload; English', async ({ page }) => {
  await page.getByTestId('lang-picker').locator('select').selectOption('en');
  await page.getByTestId('btn-physics').click();
  await expect(page.getByTestId('physics-panel')).toContainText('Physics lab');
  await page.getByTestId('phys-example').click();
  await page.getByTestId('phys-duration').fill('3');
  await page.getByTestId('phys-duration').press('Enter');
  const saved = JSON.parse(await page.evaluate(() => (window as any).__elecvocad.serialize()));
  expect(saved.physics.settings.duration).toBe(3);
  expect(saved.physics.joints).toHaveLength(3);
  await runAndWait(page);
  await expect(page.getByTestId('phys-status')).toContainText('7 bodies');
  await page.getByTestId('phys-slider').fill('90');
  await shot(page, 'f11-03-physics-lab-en');
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => (window as any).__elecvocad?.ready === true);
  await page.getByTestId('btn-physics').click();
  await expect(page.getByTestId('phys-joint')).toHaveCount(3);
  await expect(page.getByTestId('phys-duration')).toHaveValue('3');
});
