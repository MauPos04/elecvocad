/**
 * Theme registry and runtime switch. UI and scene code read colours from
 * `currentTheme()` / CSS variables; they never hard-code a palette.
 */
import { APP_ID } from '../config';
import {
  CIRCUIT_VARS, CSS_VARS, EFFECT_VARS, UI_VARS,
  type ColorScheme, type SchemePreference, type Theme, type ThemeCss,
  type ThemeDefinition, type ThemePalette,
} from './tokens';
import { bundledThemes, defaultTheme, resolveThemePalette } from './themes';

export * from './tokens';
export * from './themes';

const THEME_KEY = `${APP_ID}:theme`;
const SCHEME_KEY = `${APP_ID}:scheme`;
const DEV_KEY = `${APP_ID}:theme-dev`;
const STYLE_ID = `${APP_ID}-theme`;
/** Older builds used id `default` for the graphite-teal palette; map it to `cobre`. */
const ALIASES: Record<string, string> = { default: 'cobre' };
const SCHEMES: SchemePreference[] = ['light', 'dark', 'system'];

const registry = new Map<string, ThemeDefinition>();
for (const t of bundledThemes) registry.set(t.id, t);

let schemePref: SchemePreference = 'system';
let active: Theme = defaultTheme;
const listeners = new Set<(theme: Theme) => void>();
let watchingSystem = false;

export function registerTheme(theme: Theme | ThemeDefinition): void {
  const def = isDefinition(theme) ? theme : definitionFromTheme(theme);
  if (!def.id) throw new Error('A theme needs an id.');
  registry.set(def.id, def);
}

function isDefinition(t: Theme | ThemeDefinition): t is ThemeDefinition {
  return 'light' in t && 'dark' in t && !('css' in t);
}

function definitionFromTheme(t: Theme): ThemeDefinition {
  const pal: ThemePalette = { css: t.css, ui: t.ui, effects: t.effects, scene: t.scene, shapes: t.shapes, circuits: t.circuits, parts: t.parts };
  return { id: t.id, name: t.name, fonts: t.fonts, light: pal, dark: pal };
}

export function resolveThemeId(id: string | null | undefined): string {
  if (!id) return defaultTheme.id;
  return ALIASES[id] ?? id;
}

export function listThemes(): ThemeDefinition[] {
  return [...registry.values()];
}

export function currentTheme(): Theme {
  return active;
}

export function currentSchemePref(): SchemePreference {
  return schemePref;
}

export function resolvedScheme(pref: SchemePreference = schemePref): ColorScheme {
  if (pref === 'light' || pref === 'dark') return pref;
  try {
    if (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch { /* jsdom / tests */ }
  return 'light';
}

export function onThemeChange(fn: (theme: Theme) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** All CSS custom properties for a theme (chrome, scene aliases, shapes, circuits, fonts). */
export function themeCssText(theme: Theme): string {
  const lines: string[] = [];
  for (const [k, name] of Object.entries(CSS_VARS) as [keyof ThemeCss, `--${string}`][]) {
    lines.push(`  ${name}: ${theme.css[k]};`);
  }
  for (const [k, name] of Object.entries(UI_VARS) as [keyof Theme['ui'], `--${string}`][]) lines.push(`  ${name}: ${theme.ui[k]};`);
  for (const [k, name] of Object.entries(EFFECT_VARS) as [keyof Theme['effects'], `--${string}`][]) lines.push(`  ${name}: ${theme.effects[k]};`);
  lines.push(`  --surface: ${theme.css.panel};`);
  lines.push(`  --surface-2: ${theme.css.panel2};`);
  lines.push(`  --primary: ${theme.css.accent};`);
  lines.push(`  --on-primary: ${theme.css.onAccent};`);
  lines.push(`  --toast-bg: ${theme.css.toast};`);
  lines.push(`  --focus: ${theme.css.accent2};`);
  lines.push(`  --select: ${theme.scene.select};`);
  lines.push(`  --viewport-bg: ${theme.scene.background};`);
  lines.push(`  --plane: ${theme.scene.plane};`);
  lines.push(`  --grid-minor: ${theme.scene.gridMinor};`);
  lines.push(`  --grid-major: ${theme.scene.gridMajor};`);
  lines.push(`  --shape-hole: ${theme.scene.hole};`);
  for (const [k, v] of Object.entries(theme.shapes)) lines.push(`  --shape-${k}: ${v};`);
  for (const [k, name] of Object.entries(CIRCUIT_VARS) as [keyof typeof CIRCUIT_VARS, `--${string}`][]) {
    lines.push(`  ${name}: ${theme.circuits[k]};`);
  }
  theme.circuits.wires.forEach((c, i) => lines.push(`  --wire-${i}: ${c};`));
  lines.push(`  --font-ui: ${theme.fonts.ui};`);
  lines.push(`  --font-mono: ${theme.fonts.mono};`);
  lines.push(`  --radius: ${theme.fonts.radius};`);
  lines.push(`  color-scheme: ${theme.scheme};`);
  return `:root {\n${lines.join('\n')}\n}\n`;
}

/** Write CSS custom properties so stylesheets can stay colour-agnostic. */
export function applyCssVars(theme: Theme, root: HTMLElement = document.documentElement): void {
  let tag = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement('style');
    tag.id = STYLE_ID;
    document.head.prepend(tag);
  }
  tag.textContent = themeCssText(theme);
  root.dataset.theme = theme.id;
  root.dataset.scheme = theme.scheme;
  root.style.colorScheme = theme.scheme;
  root.style.fontFamily = theme.fonts.ui;
}

function activate(def: ThemeDefinition, persistTheme: boolean, persistScheme: boolean): Theme {
  const theme = resolveThemePalette(def, resolvedScheme());
  active = theme;
  if (typeof document !== 'undefined') applyCssVars(theme);
  if (typeof localStorage !== 'undefined') {
    try {
      if (persistTheme) localStorage.setItem(THEME_KEY, def.id);
      if (persistScheme) localStorage.setItem(SCHEME_KEY, schemePref);
    } catch { /* ignore quota */ }
  }
  for (const fn of listeners) fn(theme);
  return theme;
}

function defOf(id: string): ThemeDefinition {
  return registry.get(resolveThemeId(id)) ?? registry.get(defaultTheme.id)!;
}

/**
 * Activate a registered theme. Unknown ids fall back to the default (cobre).
 * The current colour-scheme preference is kept. `persist` writes the theme id
 * to localStorage.
 */
export function setTheme(id: string, persist = true): Theme {
  return activate(defOf(id), persist, false);
}

/** Set the scheme preference: `light`, `dark`, or `system` (follows the OS). */
export function setScheme(pref: SchemePreference, persist = true): Theme {
  schemePref = SCHEMES.includes(pref) ? pref : 'system';
  watchSystem();
  return activate(defOf(active.id), false, persist);
}

export function isThemeDevEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).has('dev')) return true;
    return localStorage.getItem(DEV_KEY) === '1';
  } catch {
    return false;
  }
}

function watchSystem() {
  if (watchingSystem || typeof matchMedia !== 'function') return;
  watchingSystem = true;
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => { if (schemePref === 'system') activate(defOf(active.id), false, false); };
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
  else if (typeof mq.addListener === 'function') mq.addListener(onChange);
}

/**
 * Resolve the theme and scheme for this page load: `?theme=` / `?scheme=` win,
 * then the stored choice, then `cobre` + `system` (light unless the OS is dark).
 */
export function bootTheme(): Theme {
  if (typeof window === 'undefined') {
    schemePref = 'light';
    return activate(defOf(defaultTheme.id), false, false);
  }
  const params = new URLSearchParams(window.location.search);
  const fromQueryTheme = params.get('theme');
  const fromQueryScheme = params.get('scheme');
  let storedTheme = '';
  let storedScheme = '';
  try {
    storedTheme = localStorage.getItem(THEME_KEY) ?? '';
    storedScheme = localStorage.getItem(SCHEME_KEY) ?? '';
  } catch { /* ignore */ }
  const pref = (SCHEMES as string[]).includes(fromQueryScheme ?? '')
    ? fromQueryScheme as SchemePreference
    : (SCHEMES as string[]).includes(storedScheme) ? storedScheme as SchemePreference : 'system';
  schemePref = pref;
  watchSystem();
  return activate(defOf(fromQueryTheme || storedTheme || defaultTheme.id), false, false);
}

bootTheme();
