/**
 * Single source of truth for every colour in the UI, the 3D scene and (phase 2)
 * the circuits editor. See docs/THEMING.md.
 */
import type { PrimitiveType } from '../core/types';

/** CSS colour: #rgb, #rrggbb or #rrggbbaa. */
export type CssColor = `#${string}`;

export type ShapeId = PrimitiveType | 'imported';

export interface ThemeCss {
  bg: CssColor;
  panel: CssColor;
  panel2: CssColor;
  line: CssColor;
  lineStrong: CssColor;
  text: CssColor;
  muted: CssColor;
  accent: CssColor;
  accentHover: CssColor;
  accent2: CssColor;
  onAccent: CssColor;
  secondary: CssColor;
  onSecondary: CssColor;
  deco: CssColor;
  success: CssColor;
  warning: CssColor;
  danger: CssColor;
  info: CssColor;
  overlay: CssColor;
  toast: CssColor;
  toastText: CssColor;
  backdrop: CssColor;
  shadow: CssColor;
  selectFill: CssColor;
  noteInk: CssColor;
}

export interface ThemeScene {
  background: CssColor;
  plane: CssColor;
  gridMinor: CssColor;
  gridMajor: CssColor;
  select: CssColor;
  hole: CssColor;
  holeEdge: CssColor;
  lightSky: CssColor;
  lightGround: CssColor;
  lightKey: CssColor;
  lightFill: CssColor;
  gizmoX: CssColor;
  gizmoY: CssColor;
  gizmoZ: CssColor;
  gizmoActive: CssColor;
  planeOpacity: number;
  gridMinorOpacity: number;
  gridMajorOpacity: number;
}

export interface ThemeCircuits {
  canvas: CssColor;
  board: CssColor;
  boardEdge: CssColor;
  hole: CssColor;
  railPos: CssColor;
  railNeg: CssColor;
  wireCasing: CssColor;
  select: CssColor;
  runBg: CssColor;
  runText: CssColor;
  stopBg: CssColor;
  stopText: CssColor;
  errBg: CssColor;
  errText: CssColor;
  serialBg: CssColor;
  serialText: CssColor;
  serialMuted: CssColor;
  serialHlBg: CssColor;
  serialHlText: CssColor;
  /**
   * Cable colours, shared by every theme: Okabe–Ito plus the red/black
   * convention (0 = GND, 1 = 5 V, 8 = white). Each cable should also carry a
   * 1 px casing (`wireCasing`) so yellow and white stay visible on light boards.
   */
  wires: readonly [CssColor, CssColor, CssColor, CssColor, CssColor, CssColor, CssColor, CssColor, CssColor];
  /** Design v2 (shared with the circuits editor, F2). */
  /** Own board (EV-1) PCB colour. */
  pcb: CssColor;
  /** Silkscreen text on the PCB. */
  silk: CssColor;
  /** Pin pads / header plating. */
  pinPad: CssColor;
  /** Female header body. */
  header: CssColor;
  /** Labels printed on the breadboard. */
  boardInk: CssColor;
  /** Secondary breadboard labels (row/column numbers). */
  boardMuted: CssColor;
  /** 1 px light halo outside the dark wire casing. */
  wireHalo: CssColor;
  /** Dot grid of the 2D circuit canvas. */
  canvasGrid: CssColor;
  /** Outline of the breadboard body (lighter than `boardEdge`, which is the AA graphic edge). */
  boardBorder: CssColor;
}

/** Colours of physical parts and instruments drawn in the circuit canvas. Real objects: identical in light and night. */
export interface ThemeParts {
  metal: CssColor; metalDark: CssColor; brass: CssColor; copper: CssColor;
  plastic: CssColor; plasticLight: CssColor;
  boardChip: CssColor; resistorBody: CssColor; ledOff: CssColor;
  batteryBody: CssColor; batteryLabel: CssColor; batteryAa: CssColor;
  servoBody: CssColor; servoArm: CssColor; motorBody: CssColor; piezoBody: CssColor;
  ldrBody: CssColor; ldrTrace: CssColor; tmpBody: CssColor;
  glow: CssColor; damaged: CssColor;
  instrumentBody: CssColor; instrumentDisplay: CssColor; instrumentInk: CssColor;
  /** Ceramic and electrolytic capacitor bodies, the electrolytic polarity stripe, inductor ferrite. */
  capCeramic: CssColor; capElectrolytic: CssColor; capStripe: CssColor; ferrite: CssColor;
  /** Light and shadow laid over part bodies at low opacity to give them volume (cylinders, domes, flat faces). */
  shine: CssColor; shade: CssColor;
  /** Oscilloscope screen, graticule and the two channel traces (Okabe–Ito yellow and sky blue). */
  scopeScreen: CssColor; scopeGrid: CssColor; scopeTrace1: CssColor; scopeTrace2: CssColor;
  /** Character LCD glass with the backlight on / off, and its dot colour, for the blue and the yellow-green panels. */
  lcdBlueLit: CssColor; lcdBlueDim: CssColor; lcdBlueInk: CssColor; lcdGreenLit: CssColor; lcdGreenDim: CssColor; lcdGreenInk: CssColor;
  /** Cable colour 9 («Gris»; the nine Okabe–Ito wires live in `circuits.wires`). */
  wireGrey: CssColor;
  /** PCB view (1.5.0): substrate, front and back copper, pads, silkscreen, drill holes, ratsnest and DRC markers. */
  pcbBoard: CssColor; pcbCopperF: CssColor; pcbCopperB: CssColor; pcbPad: CssColor; pcbSilk: CssColor; pcbDrill: CssColor; pcbRats: CssColor; pcbDrc: CssColor;
  /** 1.6.0 parts: solar cell, fruit skins, bulb glass and filament glow, flex and force sensor films, PIR dome. */
  solarCell: CssColor; fruitLemon: CssColor; fruitPotato: CssColor; bulbGlass: CssColor; bulbGlow: CssColor; sensorFilm: CssColor; pirDome: CssColor;
  /** LED lens colour when off / lit, by LED colour. */
  led: Record<'red' | 'yellow' | 'green' | 'blue' | 'white', { off: CssColor; on: CssColor }>;
  /** Resistor colour-code bands. */
  bands: Record<'black' | 'brown' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'grey' | 'white' | 'gold', CssColor>;
}

/** Design v2 chrome tokens (tooltips, kbd, tabs, chips, catalog, view cube). */
export interface ThemeUi {
  tooltipBg: CssColor;
  tooltipText: CssColor;
  kbdBg: CssColor;
  kbdText: CssColor;
  kbdBorder: CssColor;
  tabText: CssColor;
  tabActiveText: CssColor;
  tabIndicator: CssColor;
  statusBg: CssColor;
  chipBg: CssColor;
  thumbBg: CssColor;
  hoverBg: CssColor;
  viewcubeFace: CssColor;
  viewcubeText: CssColor;
  viewcubeEdge: CssColor;
  textureInk: CssColor;
}

/** Elevation and texture (values may contain colours, so they live in the theme). */
export interface ThemeEffects {
  shadowSm: string;
  shadowMd: string;
  shadowLg: string;
  shadowInset: string;
  /** Paper dot texture opacity (0–1, decorative). */
  textureOpacity: number;
  /** Contact-shadow opacity on the workplane (0–1). */
  contactShadow: number;
}

export interface ThemeFonts {
  /** CSS font-family stack for the chrome (auto-hosted Inter). */
  ui: string;
  /** CSS font-family stack for dimensions, serial, kbd (auto-hosted IBM Plex Mono). */
  mono: string;
  /** Button / control corner radius (e.g. '8px', '4px', '999px'). */
  radius: string;
}

export type ColorScheme = 'light' | 'dark';
export type SchemePreference = ColorScheme | 'system';

export interface ThemePalette {
  css: ThemeCss;
  ui: ThemeUi;
  effects: ThemeEffects;
  scene: ThemeScene;
  shapes: Record<ShapeId, CssColor>;
  circuits: ThemeCircuits;
  parts: ThemeParts;
}

export interface ThemeDefinition {
  id: string;
  name: string;
  fonts: ThemeFonts;
  light: ThemePalette;
  dark: ThemePalette;
}

/** A palette resolved for the active colour scheme. */
export interface Theme extends ThemePalette {
  id: string;
  name: string;
  fonts: ThemeFonts;
  scheme: ColorScheme;
}

/** Okabe–Ito + red/black convention; identical in every theme. */
export const WIRE_COLORS = [
  '#000000',
  '#d62718',
  '#e69f00',
  '#56b4e9',
  '#009e73',
  '#f0e442',
  '#0072b2',
  '#cc79a7',
  '#ffffff',
] as const satisfies ThemeCircuits['wires'];

export const GIZMO_COLORS = {
  gizmoX: '#ff0000',
  gizmoY: '#00ff00',
  gizmoZ: '#0000ff',
  gizmoActive: '#ffff00',
} as const;

/** Colours offered by the 3D code blocks (1.9.0); identical in every theme. */
export const BLOCK3D_COLORS = {
  red: '#d64541', orange: '#e67e22', yellow: '#f1c40f', green: '#27ae60', blue: '#2e86de',
  purple: '#8e44ad', grey: '#8c8c8c', white: '#f2f2f2', black: '#222222',
} as const;

/** Laser-cutter convention (1.9.0): red hairline = cut, blue = engrave; identical in every theme. */
export const LASER_COLORS = { cut: '#ff0000', engrave: '#0000ff' } as const;

/** 3D board view (1.10.0): solder mask, substrate edge, copper, silkscreen, holes and generic part bodies; identical in every theme. */
export const PCB3D_COLORS = {
  mask: '#1e6a3c', edge: '#c9b47a', copper: '#c98a3c', silk: '#f4f1ea', hole: '#1a1612',
  black: '#26231f', beige: '#d8c39a', blue: '#2c5d9e', green: '#2f8a4c', grey: '#8f8f8f', red: '#d6402f', clear: '#efe9dc', white: '#f2f2f2', metal: '#b8bec5',
  enclosure: '#9aa4ad',
} as const;

/** Physics lab (1.11.0): trace colours (one per body, in turn) and the joint markers; identical in every theme. */
export const PHYS_COLORS = {
  traces: ['#e0533d', '#2e86de', '#27ae60', '#d4a017', '#8e44ad', '#16a2a2'],
  joint: '#ff7a1a', spring: '#c2410c',
} as const;

/** CSS custom-property name for each `theme.css` key. */
export const CSS_VARS: Record<keyof ThemeCss, `--${string}`> = {
  bg: '--bg',
  panel: '--panel',
  panel2: '--panel-2',
  line: '--line',
  lineStrong: '--line-strong',
  text: '--text',
  muted: '--muted',
  accent: '--accent',
  accentHover: '--primary-hover',
  accent2: '--accent-2',
  onAccent: '--on-accent',
  secondary: '--secondary',
  onSecondary: '--on-secondary',
  deco: '--deco',
  success: '--success',
  warning: '--warning',
  danger: '--danger',
  info: '--info',
  overlay: '--overlay',
  toast: '--toast',
  toastText: '--toast-text',
  backdrop: '--backdrop',
  shadow: '--shadow',
  selectFill: '--select-fill',
  noteInk: '--note-ink',
};

export const UI_VARS: Record<keyof ThemeUi, `--${string}`> = {
  tooltipBg: '--tooltip-bg',
  tooltipText: '--tooltip-text',
  kbdBg: '--kbd-bg',
  kbdText: '--kbd-text',
  kbdBorder: '--kbd-border',
  tabText: '--tab-text',
  tabActiveText: '--tab-active-text',
  tabIndicator: '--tab-indicator',
  statusBg: '--status-bg',
  chipBg: '--chip-bg',
  thumbBg: '--thumb-bg',
  hoverBg: '--hover-bg',
  viewcubeFace: '--viewcube-face',
  viewcubeText: '--viewcube-text',
  viewcubeEdge: '--viewcube-edge',
  textureInk: '--texture-ink',
};

export const EFFECT_VARS: Record<keyof ThemeEffects, `--${string}`> = {
  shadowSm: '--shadow-sm',
  shadowMd: '--shadow-md',
  shadowLg: '--shadow-lg',
  shadowInset: '--shadow-inset',
  textureOpacity: '--texture-opacity',
  contactShadow: '--contact-shadow',
};

export const CIRCUIT_VARS: Record<Exclude<keyof ThemeCircuits, 'wires'>, `--${string}`> = {
  canvas: '--circ-canvas',
  board: '--circ-board',
  boardEdge: '--circ-board-edge',
  hole: '--circ-hole',
  railPos: '--circ-rail-pos',
  railNeg: '--circ-rail-neg',
  wireCasing: '--circ-wire-casing',
  select: '--circ-select',
  runBg: '--circ-run-bg',
  runText: '--circ-run-text',
  stopBg: '--circ-stop-bg',
  stopText: '--circ-stop-text',
  errBg: '--circ-err-bg',
  errText: '--circ-err-text',
  serialBg: '--circ-serial-bg',
  serialText: '--circ-serial-text',
  serialMuted: '--circ-serial-muted',
  serialHlBg: '--circ-serial-hl-bg',
  serialHlText: '--circ-serial-hl-text',
  pcb: '--pcb',
  silk: '--silk',
  pinPad: '--pin-pad',
  header: '--header',
  boardInk: '--board-ink',
  boardMuted: '--board-muted',
  wireHalo: '--wire-halo',
  canvasGrid: '--circ-canvas-grid',
  boardBorder: '--circ-board-border',
};

export const FONT_STACK_UI = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
export const FONT_STACK_MONO = "'IBM Plex Mono', ui-monospace, monospace";

/** Integer 0xRRGGBB for Three.js (`Color`, lights, materials). Alpha is dropped. */
export function hexToInt(color: CssColor): number {
  const h = color.slice(1);
  const rgb = h.length === 3 || h.length === 4
    ? [...h].map((c) => c + c).join('').slice(0, 6)
    : h.slice(0, 6);
  return parseInt(rgb, 16);
}

/** Relative luminance (sRGB, WCAG 2). */
export function relativeLuminance(color: CssColor): number {
  const n = hexToInt(color);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Contrast ratio of two colours (lighter / darker), WCAG 2. */
export function contrastRatio(a: CssColor, b: CssColor): number {
  const l1 = relativeLuminance(a), l2 = relativeLuminance(b);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}
