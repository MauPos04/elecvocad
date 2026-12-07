import { describe, expect, it } from 'vitest';
import { SHADOW_MAX_SHAPES, frameStats, shadowsAllowed } from '../../src/core/perf';

describe('contact-shadow budget', () => {
  it('turns shadows off above the measured threshold in auto mode', () => {
    expect(shadowsAllowed(0)).toBe(true);
    expect(shadowsAllowed(SHADOW_MAX_SHAPES)).toBe(true);
    expect(shadowsAllowed(SHADOW_MAX_SHAPES + 1)).toBe(false);
    expect(shadowsAllowed(200)).toBe(false);
  });
  it('honours explicit on/off and a custom threshold', () => {
    expect(shadowsAllowed(500, 'on')).toBe(true);
    expect(shadowsAllowed(1, 'off')).toBe(false);
    expect(shadowsAllowed(50, 'auto', 40)).toBe(false);
  });
  it('summarises frame times', () => {
    expect(frameStats([])).toEqual({ frames: 0, meanMs: 0, medianMs: 0, p95Ms: 0, fps: 0 });
    const s = frameStats([10, 10, 10, 10, 30]);
    expect(s.meanMs).toBe(14);
    expect(s.p95Ms).toBe(30);
    expect(s.medianMs).toBe(10);
    expect(s.fps).toBe(100);
  });
});
