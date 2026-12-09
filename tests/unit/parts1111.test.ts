import { describe, expect, it } from 'vitest';
import { capCode } from '../../src/circuits/variants';

describe('v1.11.1 part drawings', () => {
  it('EIA code printed on ceramic capacitors: two digits and a power of ten in pF', () => {
    expect(capCode(100e-9)).toBe('104');
    expect(capCode(1e-6)).toBe('105');
    expect(capCode(10e-9)).toBe('103');
    expect(capCode(22e-12)).toBe('220');
    expect(capCode(4.7e-9)).toBe('472');
    expect(capCode(470e-12)).toBe('471');
    expect(capCode(10e-12)).toBe('100');
    expect(capCode(4.7e-12)).toBe('4R7');
    expect(capCode(0.999e-6)).toBe('105');
    expect(capCode(0)).toBe('');
  });
});
