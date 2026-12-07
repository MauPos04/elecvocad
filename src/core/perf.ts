/**
 * Contact-shadow budget (design v2, P0). Measured in docs/PERFORMANCE.md:
 * above SHADOW_MAX_SHAPES visible solids the shadow pass is switched off.
 */
export const SHADOW_MAX_SHAPES = 80;

/** Frame budget used to decide the threshold (≈45 FPS). */
export const FRAME_BUDGET_MS = 22;

export type ShadowPref = 'auto' | 'on' | 'off';

/** Whether contact shadows should render for `count` visible solids. */
export function shadowsAllowed(count: number, pref: ShadowPref = 'auto', max = SHADOW_MAX_SHAPES): boolean {
  if (pref === 'off') return false;
  if (pref === 'on') return true;
  return count <= max;
}

/** Summary of a list of frame times (ms); fps is derived from the median (robust to CPU contention). */
export function frameStats(times: number[]): { frames: number; meanMs: number; medianMs: number; p95Ms: number; fps: number } {
  if (times.length === 0) return { frames: 0, meanMs: 0, medianMs: 0, p95Ms: 0, fps: 0 };
  const sorted = [...times].sort((a, b) => a - b);
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const r = (v: number) => Math.round(v * 100) / 100;
  const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  return { frames: times.length, meanMs: r(mean), medianMs: r(median), p95Ms: r(p95), fps: r(1000 / median) };
}
