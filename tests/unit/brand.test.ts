import { describe, expect, it } from 'vitest';
import { BRAND, brandLogoSrc } from '../../src/brand';

describe('brand kit', () => {
  it('points every asset at public/brand/ with stable file names', () => {
    const paths = Object.values(BRAND);
    expect(paths).toEqual([
      './brand/logo.svg',
      './brand/logo-dark.svg',
      './brand/icon.svg',
      './brand/favicon.svg',
      './brand/favicon-32.png',
      './brand/favicon.ico',
      './brand/apple-touch-icon.png',
    ]);
    expect(paths.every((p) => p.startsWith('./brand/'))).toBe(true);
    expect(brandLogoSrc('light')).toBe(BRAND.logo);
    expect(brandLogoSrc('dark')).toBe(BRAND.logoDark);
  });
});
