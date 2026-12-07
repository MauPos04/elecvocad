/**
 * Replaceable product mark. All logo and favicon files live in `public/brand/`.
 * To change the identity, copy the new files over those names — see docs/BRANDING.md.
 * Do not hard-code another path in the UI or in index.html.
 */
export const BRAND = {
  /** Horizontal wordmark for light chrome. */
  logo: './brand/logo.svg',
  /** Horizontal wordmark for dark chrome. */
  logoDark: './brand/logo-dark.svg',
  /** App icon (64 px and up). */
  icon: './brand/icon.svg',
  favicon: './brand/favicon.svg',
  favicon32: './brand/favicon-32.png',
  faviconIco: './brand/favicon.ico',
  appleTouchIcon: './brand/apple-touch-icon.png',
} as const;

export type BrandAsset = (typeof BRAND)[keyof typeof BRAND];

/** Wordmark path for the active colour scheme. */
export function brandLogoSrc(scheme: 'light' | 'dark'): string {
  return scheme === 'dark' ? BRAND.logoDark : BRAND.logo;
}

/**
 * Ensure the document head points at the brand-kit favicons (same paths as
 * `index.html`, so a first paint without JS still matches).
 */
export function applyBrandIcons(doc: Document = document): void {
  const links: { rel: string; type?: string; sizes?: string; href: string }[] = [
    { rel: 'icon', sizes: '48x48', href: BRAND.faviconIco },
    { rel: 'icon', type: 'image/svg+xml', href: BRAND.favicon },
    { rel: 'icon', type: 'image/png', sizes: '32x32', href: BRAND.favicon32 },
    { rel: 'apple-touch-icon', href: BRAND.appleTouchIcon },
  ];
  for (const item of links) {
    const sel = [
      `link[rel="${item.rel}"]`,
      item.type ? `[type="${item.type}"]` : '',
      item.sizes ? `[sizes="${item.sizes}"]` : '',
    ].join('');
    let el = doc.querySelector<HTMLLinkElement>(sel);
    if (!el) {
      el = doc.createElement('link');
      el.setAttribute('rel', item.rel);
      if (item.type) el.setAttribute('type', item.type);
      if (item.sizes) el.setAttribute('sizes', item.sizes);
      doc.head.append(el);
    }
    el.setAttribute('href', item.href);
  }
}
