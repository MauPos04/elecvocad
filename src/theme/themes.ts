/**
 * Registered palettes. `cobre` («Taller de cobre») is the default, decided by
 * the project owner on 2026-12-07 from the three design directions.
 * Each theme has a light and a dark scheme. The default is Taller de cobre
 * in light; the scheme follows `prefers-color-scheme` unless the user picks
 * light or dark by hand. `clasico` is the previous graphite-and-teal look.
 * `plano` and `bloques` are the other two directions. Dark variants of those
 * three keep their accents and invert the chrome; design v2 may refine them.
 */
import {
  FONT_STACK_MONO, FONT_STACK_UI, GIZMO_COLORS, WIRE_COLORS, contrastRatio,
  type ColorScheme, type CssColor, type Theme, type ThemeCircuits, type ThemeCss,
  type ThemeDefinition, type ThemeEffects, type ThemeFonts, type ThemePalette, type ThemeParts, type ThemeScene, type ThemeUi,
} from './tokens';

type V2CircuitKeys = 'pcb' | 'silk' | 'pinPad' | 'header' | 'boardInk' | 'boardMuted' | 'wireHalo' | 'canvasGrid' | 'boardBorder';
type BaseCircuits = Omit<ThemeCircuits, V2CircuitKeys>;
/** A palette as written by hand; v2 tokens are derived unless given in `v2`. */
interface BasePalette {
  css: ThemeCss;
  scene: ThemeScene;
  shapes: ThemePalette['shapes'];
  circuits: BaseCircuits;
  v2?: { ui?: Partial<ThemeUi>; effects?: Partial<ThemeEffects>; circuits?: Partial<Pick<ThemeCircuits, V2CircuitKeys>> };
}

const wires = WIRE_COLORS;
const gizmos = GIZMO_COLORS;

function lightScene(partial: Pick<ThemeScene, 'background' | 'plane' | 'gridMinor' | 'gridMajor' | 'select' | 'hole' | 'holeEdge'>): ThemeScene {
  return {
    ...partial,
    lightSky: '#fffaf4',
    lightGround: '#8a7d6e',
    lightKey: '#fff6ec',
    lightFill: '#e8eef5',
    ...gizmos,
    planeOpacity: 1,
    gridMinorOpacity: 0.55,
    gridMajorOpacity: 0.9,
  };
}

function darkScene(partial: Pick<ThemeScene, 'background' | 'plane' | 'gridMinor' | 'gridMajor' | 'select' | 'hole' | 'holeEdge'>): ThemeScene {
  return {
    ...partial,
    lightSky: '#c8c0b6',
    lightGround: '#2a241e',
    lightKey: '#f0e6d8',
    lightFill: '#8a9bb0',
    ...gizmos,
    planeOpacity: 1,
    gridMinorOpacity: 0.45,
    gridMajorOpacity: 0.85,
  };
}

function circuits(c: Omit<BaseCircuits, 'wires'>): BaseCircuits {
  return { ...c, wires };
}

const LIGHT_EFFECTS: ThemeEffects = {
  shadowSm: '0 1px 2px #14100c14',
  shadowMd: '0 2px 6px #14100c1a, 0 1px 2px #14100c0f',
  shadowLg: '0 12px 32px #14100c29, 0 2px 8px #14100c14',
  shadowInset: 'inset 0 1px 0 #ffffffb3',
  textureOpacity: 0.1,
  contactShadow: 0.2,
};
const DARK_EFFECTS: ThemeEffects = {
  shadowSm: '0 1px 2px #00000066',
  shadowMd: '0 2px 8px #00000073, 0 1px 2px #00000059',
  shadowLg: '0 14px 36px #0000008c, 0 2px 8px #00000066',
  shadowInset: 'inset 0 1px 0 #ffffff0f',
  textureOpacity: 0.05,
  contactShadow: 0.45,
};

/** Whichever candidate reads best on `bg`. */
function bestOn(bg: CssColor, ...candidates: CssColor[]): CssColor {
  return candidates.reduce((a, b) => (contrastRatio(b, bg) > contrastRatio(a, bg) ? b : a));
}

/** Physical parts and instruments: the same objects in every theme and scheme. */
const PARTS: ThemeParts = {
  metal: '#b9b2a8', metalDark: '#7d756b', brass: '#c98a2e', copper: '#a4502a',
  plastic: '#2b2723', plasticLight: '#f3eee7',
  boardChip: '#26221e', resistorBody: '#e7c9a0', ledOff: '#d8cfc3',
  batteryBody: '#2b2723', batteryLabel: '#f0e442', batteryAa: '#5e6e7e',
  servoBody: '#2f5b87', servoArm: '#ffffff', motorBody: '#9aa3ad', piezoBody: '#26221e',
  ldrBody: '#e6c07a', ldrTrace: '#b3261e', tmpBody: '#26221e',
  glow: '#ffe2c2', damaged: '#4a4137',
  instrumentBody: '#3a332b', instrumentDisplay: '#dce7d2', instrumentInk: '#1f1b16',
  capCeramic: '#d9a441', capElectrolytic: '#1f4e79', capStripe: '#dfe6ee', ferrite: '#4a4540',
  scopeScreen: '#13201a', scopeGrid: '#3d5c4b', scopeTrace1: '#f0e442', scopeTrace2: '#56b4e9',
  lcdBlueLit: '#2b5bd6', lcdBlueDim: '#1b2c57', lcdBlueInk: '#eef4ff', lcdGreenLit: '#b4cf3c', lcdGreenDim: '#6f7d3c', lcdGreenInk: '#1f2a10',
  wireGrey: '#8c7f70',
  pcbBoard: '#24513a', pcbCopperF: '#d9822b', pcbCopperB: '#4f8fd6', pcbPad: '#d8b23a', pcbSilk: '#f2ebdd', pcbDrill: '#14110e', pcbRats: '#f0e9da', pcbDrc: '#ff3b6b',
  solarCell: '#1d3a66', fruitLemon: '#f2d23c', fruitPotato: '#a77b4b', bulbGlass: '#e8eef2', bulbGlow: '#ffd36b', sensorFilm: '#3b3b3f', pirDome: '#f4f1ea',
  led: {
    red: { off: '#b9675f', on: '#ff2a1a' }, yellow: { off: '#c9b75a', on: '#ffe53b' }, green: { off: '#6e9c7a', on: '#38e070' },
    blue: { off: '#6f86b0', on: '#3d8bff' }, white: { off: '#d8d2c8', on: '#ffffff' },
  },
  bands: {
    black: '#000000', brown: '#7a4a21', red: '#d62718', orange: '#e69f00', yellow: '#f0e442', green: '#2e8b57', blue: '#0072b2',
    violet: '#7e57c2', grey: '#8c8c8c', white: '#ffffff', gold: '#c9a227',
  },
};

/** Fill in the design-v2 tokens from the base palette (explicit `v2` values win). */
export function finishPalette(base: BasePalette, scheme: ColorScheme): ThemePalette {
  const c = base.css;
  const dark = scheme === 'dark';
  const ui: ThemeUi = {
    tooltipBg: c.toast,
    tooltipText: c.toastText,
    kbdBg: c.panel2,
    kbdText: c.text,
    kbdBorder: c.lineStrong,
    tabText: c.muted,
    tabActiveText: c.text,
    tabIndicator: c.accent,
    statusBg: dark ? c.bg : c.panel2,
    chipBg: dark ? c.panel2 : c.panel,
    thumbBg: c.panel2,
    hoverBg: c.panel2,
    viewcubeFace: dark ? c.panel2 : c.panel,
    viewcubeText: c.text,
    viewcubeEdge: c.lineStrong,
    textureInk: dark ? c.text : c.lineStrong,
    ...base.v2?.ui,
  };
  const effects: ThemeEffects = { ...(dark ? DARK_EFFECTS : LIGHT_EFFECTS), ...base.v2?.effects };
  const board = base.circuits.board;
  const circuitsFull: ThemeCircuits = {
    ...base.circuits,
    pcb: '#1f3d2e',
    silk: '#f2ebdd',
    pinPad: '#c9a227',
    header: dark ? '#0f0c09' : '#1a1714',
    boardInk: bestOn(board, '#1f1b16', c.text),
    boardMuted: bestOn(board, '#5c5247', c.muted),
    wireHalo: bestOn(base.circuits.wireCasing, board, c.text),
    canvasGrid: base.scene.gridMinor,
    boardBorder: base.circuits.boardEdge,
    ...base.v2?.circuits,
  };
  return { css: base.css, ui, effects, scene: base.scene, shapes: base.shapes, circuits: circuitsFull, parts: PARTS };
}

function pack(fonts: ThemeFonts, light: BasePalette, dark: BasePalette, id: string, name: string): ThemeDefinition {
  return { id, name, fonts, light: finishPalette(light, 'light'), dark: finishPalette(dark, 'dark') };
}

const interFonts = (radius: string): ThemeFonts => ({ ui: FONT_STACK_UI, mono: FONT_STACK_MONO, radius });

const cobreLight: BasePalette = {
  css: {
    bg: '#f6f3ee',
    panel: '#ffffff',
    panel2: '#efe9e1',
    line: '#d9d0c3',
    lineStrong: '#8c7f70',
    text: '#1f1b16',
    muted: '#5c5247',
    accent: '#a4502a',
    accentHover: '#8a4120',
    accent2: '#2f6fd6',
    onAccent: '#ffffff',
    secondary: '#2f5b87',
    onSecondary: '#ffffff',
    deco: '#c98a2e',
    success: '#2e6b47',
    warning: '#8a5a00',
    danger: '#b3261e',
    info: '#2f5b87',
    overlay: '#ffffffe6',
    toast: '#1f1b16',
    toastText: '#ffffff',
    backdrop: '#14100c59',
    shadow: '#14100c29',
    selectFill: '#2f6fd622',
    noteInk: '#1f1b16',
  },
  scene: lightScene({
    background: '#ece6dd',
    plane: '#fbf8f3',
    gridMinor: '#c9bca9',
    gridMajor: '#a0907a',
    select: '#2f6fd6',
    hole: '#8e97a1',
    holeEdge: '#8c7f70',
  }),
  shapes: {
    box: '#c4683a',
    cylinder: '#d9a441',
    sphere: '#4f7cac',
    cone: '#8c5a8e',
    torus: '#b5533c',
    wedge: '#7a8a99',
    pyramid: '#c98a2e',
    tube: '#3e6e8f',
    roof: '#a65e46',
    halfsphere: '#6f93c2',
    paraboloid: '#d4a35a',
    polygon: '#9c6b4e',
    star: '#e0b03a',
    heart: '#c4566a',
    gear: '#8c99a6',
    text: '#5d4a8a',
    imported: '#8a7b6c',
  },
  circuits: circuits({
    canvas: '#f4efe7',
    board: '#fbf8f2',
    boardEdge: '#8c7f70',
    hole: '#8c7f70',
    railPos: '#b3261e',
    railNeg: '#2f5b87',
    wireCasing: '#1f1b16',
    select: '#2f6fd6',
    runBg: '#e3eef9',
    runText: '#1d4e80',
    stopBg: '#efe9e1',
    stopText: '#4a4137',
    errBg: '#fbe7e5',
    errText: '#9c1f18',
    serialBg: '#1f1b16',
    serialText: '#f3eee7',
    serialMuted: '#bdb2a4',
    serialHlBg: '#5a3a1e',
    serialHlText: '#ffe2c2',
  }),
  v2: {
    ui: {
      tooltipBg: '#1f1b16', tooltipText: '#ffffff', kbdBg: '#efe9e1', kbdText: '#1f1b16', kbdBorder: '#8c7f70',
      tabText: '#5c5247', tabActiveText: '#1f1b16', tabIndicator: '#a4502a', statusBg: '#efe9e1', chipBg: '#ffffff',
      thumbBg: '#f4efe7', hoverBg: '#f4eee6', viewcubeFace: '#ffffff', viewcubeText: '#1f1b16', viewcubeEdge: '#8c7f70',
      textureInk: '#8c7f70',
    },
    circuits: { boardInk: '#1f1b16', boardMuted: '#5c5247', wireHalo: '#fbf8f2', header: '#1a1714', canvasGrid: '#e4dacb', boardBorder: '#cfc3b2' },
  },
};

/**
 * «Taller de cobre — noche» (design v2): the dark scheme of Taller de
 * cobre. The breadboard stays light at night (a physical object), so wires keep
 * their dark casing. boardEdge #8c7f70 per the design AA note.
 */
const cobreDark: BasePalette = {
  css: {
    bg: '#17130f',
    panel: '#211c17',
    panel2: '#2b241d',
    line: '#3d342b',
    lineStrong: '#8a7b6b',
    text: '#f3ece3',
    muted: '#bfb2a3',
    accent: '#e08a5c',
    accentHover: '#eb9e74',
    accent2: '#6fa3ff',
    onAccent: '#1a0f08',
    secondary: '#8db4e0',
    onSecondary: '#0e1a27',
    deco: '#d9a441',
    success: '#6cc08f',
    warning: '#e0b04a',
    danger: '#f08a80',
    info: '#8db4e0',
    overlay: '#211c17e6',
    toast: '#f3ece3',
    toastText: '#1f1b16',
    backdrop: '#00000080',
    shadow: '#00000073',
    selectFill: '#6fa3ff26',
    noteInk: '#1f1b16',
  },
  scene: {
    background: '#1c1814',
    plane: '#2a241e',
    gridMinor: '#3e352c',
    gridMajor: '#6a5c4c',
    select: '#6fa3ff',
    hole: '#9aa3ad',
    holeEdge: '#bfb2a3',
    lightSky: '#fff3e6',
    lightGround: '#3a3128',
    lightKey: '#fff1e2',
    lightFill: '#c9d6e6',
    ...gizmos,
    planeOpacity: 1,
    gridMinorOpacity: 0.7,
    gridMajorOpacity: 0.95,
  },
  shapes: cobreLight.shapes,
  circuits: circuits({
    canvas: '#1c1814',
    board: '#e4dccf',
    boardEdge: '#8c7f70',
    hole: '#6e6254',
    railPos: '#b3261e',
    railNeg: '#2f5b87',
    wireCasing: '#1f1b16',
    select: '#2f6fd6',
    runBg: '#1f3a2a',
    runText: '#9be0b5',
    stopBg: '#2b241d',
    stopText: '#e6dccf',
    errBg: '#3d1a17',
    errText: '#ffb4ab',
    serialBg: '#0f0c09',
    serialText: '#f3ece3',
    serialMuted: '#a89a8a',
    serialHlBg: '#5a3a1e',
    serialHlText: '#ffe2c2',
  }),
  v2: {
    ui: {
      tooltipBg: '#f3ece3', tooltipText: '#1f1b16', kbdBg: '#2b241d', kbdText: '#f3ece3', kbdBorder: '#8a7b6b',
      tabText: '#bfb2a3', tabActiveText: '#f3ece3', tabIndicator: '#e08a5c', statusBg: '#1c1814', chipBg: '#2b241d',
      thumbBg: '#2b241d', hoverBg: '#2e2720', viewcubeFace: '#2b241d', viewcubeText: '#f3ece3', viewcubeEdge: '#8a7b6b',
      textureInk: '#f3ece3',
    },
    circuits: { boardInk: '#1f1b16', boardMuted: '#5c5247', wireHalo: '#f3ece3', header: '#0f0c09' },
  },
};

const clasicoDark: BasePalette = {
  css: {
    bg: '#1e2327',
    panel: '#252b30',
    panel2: '#2d343a',
    line: '#3a434b',
    lineStrong: '#a9b4bd',
    text: '#e8ecef',
    muted: '#a9b4bd',
    accent: '#3ddc97',
    accentHover: '#2bb87e',
    accent2: '#ffb547',
    onAccent: '#10251b',
    secondary: '#5d7f99',
    onSecondary: '#ffffff',
    deco: '#ffb547',
    success: '#3ddc97',
    warning: '#ffb547',
    danger: '#ff7a7a',
    info: '#6c9bd2',
    overlay: '#252b30e6',
    toast: '#111619',
    toastText: '#e8ecef',
    backdrop: '#0009',
    shadow: '#0008',
    selectFill: '#ffb54722',
    noteInk: '#10221b',
  },
  scene: {
    background: '#1e2327',
    plane: '#2a3431',
    gridMinor: '#2ec4b6',
    gridMajor: '#2ec4b6',
    select: '#ffb547',
    hole: '#9aa3ad',
    holeEdge: '#d8dde3',
    lightSky: '#ffffff',
    lightGround: '#445055',
    lightKey: '#ffffff',
    lightFill: '#ffffff',
    ...gizmos,
    planeOpacity: 0.92,
    gridMinorOpacity: 0.08,
    gridMajorOpacity: 0.3,
  },
  shapes: {
    box: '#5bc4a8',
    cylinder: '#d39b2a',
    sphere: '#7b6fd6',
    cone: '#c4577a',
    torus: '#4c8f4a',
    wedge: '#b8743a',
    pyramid: '#8a8f3c',
    tube: '#5d7f99',
    roof: '#c8794f',
    halfsphere: '#6c9bd2',
    paraboloid: '#d4a03c',
    polygon: '#5bc4a8',
    star: '#e0b43a',
    heart: '#d9667b',
    gear: '#8aa0b4',
    text: '#9a5fb0',
    imported: '#6f8f7a',
  },
  circuits: circuits({
    canvas: '#1e2327',
    // The breadboard is a physical object: it stays light at night so wires keep their dark casing.
    board: '#e3e8ea',
    boardEdge: '#8a949c',
    hole: '#59636c',
    railPos: '#b3261e',
    railNeg: '#2f5b87',
    wireCasing: '#14181b',
    select: '#ffb547',
    runBg: '#1a2e24',
    runText: '#3ddc97',
    stopBg: '#2d343a',
    stopText: '#a9b4bd',
    errBg: '#3a2020',
    errText: '#ff7a7a',
    serialBg: '#111619',
    serialText: '#e8ecef',
    serialMuted: '#a9b4bd',
    serialHlBg: '#3a2a10',
    serialHlText: '#ffb547',
  }),
};

/** Light counterpart of the previous teal palette, so the scheme toggle always has both sides. */
const clasicoLight: BasePalette = {
  css: {
    bg: '#f4f6f7',
    panel: '#ffffff',
    panel2: '#e8ecef',
    line: '#c5cdd3',
    lineStrong: '#5c6970',
    text: '#1e2327',
    muted: '#4a555c',
    accent: '#1b7a54',
    accentHover: '#156446',
    accent2: '#b36b0a',
    onAccent: '#ffffff',
    secondary: '#3a5a72',
    onSecondary: '#ffffff',
    deco: '#c47a12',
    success: '#18714d',
    warning: '#8a5a00',
    danger: '#b3261e',
    info: '#2f5b87',
    overlay: '#ffffffe6',
    toast: '#1e2327',
    toastText: '#ffffff',
    backdrop: '#14100c59',
    shadow: '#14100c29',
    selectFill: '#1b7a5422',
    noteInk: '#10221b',
  },
  scene: lightScene({
    background: '#e6ebef',
    plane: '#f7fafb',
    gridMinor: '#b7c4c8',
    gridMajor: '#7a8f8c',
    select: '#b36b0a',
    hole: '#9aa3ad',
    holeEdge: '#5c6970',
  }),
  shapes: clasicoDark.shapes,
  circuits: circuits({
    canvas: '#eef2f4',
    board: '#ffffff',
    boardEdge: '#7d8890',
    hole: '#5c6970',
    railPos: '#b3261e',
    railNeg: '#2f5b87',
    wireCasing: '#1e2327',
    select: '#b36b0a',
    runBg: '#e3f6ee',
    runText: '#146044',
    stopBg: '#e8ecef',
    stopText: '#4a555c',
    errBg: '#fbe7e5',
    errText: '#9c1f18',
    serialBg: '#1e2327',
    serialText: '#e8ecef',
    serialMuted: '#a9b4bd',
    serialHlBg: '#3a2a10',
    serialHlText: '#ffb547',
  }),
};

const planoLight: BasePalette = {
  css: {
    bg: '#f3f5f9',
    panel: '#ffffff',
    panel2: '#e8ecf3',
    line: '#d1d8e4',
    lineStrong: '#6e7c95',
    text: '#131a2b',
    muted: '#4c5871',
    accent: '#2850c8',
    accentHover: '#1f40a6',
    accent2: '#2850c8',
    onAccent: '#ffffff',
    secondary: '#5b3cc4',
    onSecondary: '#ffffff',
    deco: '#e8590c',
    success: '#1f6e43',
    warning: '#8a5300',
    danger: '#b42318',
    info: '#2850c8',
    overlay: '#ffffffe6',
    toast: '#131a2b',
    toastText: '#ffffff',
    backdrop: '#14100c59',
    shadow: '#14100c29',
    selectFill: '#e8590c22',
    noteInk: '#131a2b',
  },
  scene: lightScene({
    background: '#e4e9f1',
    plane: '#ffffff',
    gridMinor: '#c3cee0',
    gridMajor: '#8195b8',
    select: '#e8590c',
    hole: '#8d96a8',
    holeEdge: '#6e7c95',
  }),
  shapes: {
    box: '#3d6fe0',
    cylinder: '#f08a24',
    sphere: '#c2428f',
    cone: '#7a5af8',
    torus: '#e6b800',
    wedge: '#f06a5f',
    pyramid: '#2f9bd6',
    tube: '#8e6cef',
    roof: '#e07b39',
    halfsphere: '#5a8dee',
    paraboloid: '#f2a93b',
    polygon: '#d45d9e',
    star: '#f2c230',
    heart: '#e8505b',
    gear: '#7d8aa3',
    text: '#3a4ba8',
    imported: '#7d8aa3',
  },
  circuits: circuits({
    canvas: '#f0f3f8',
    board: '#ffffff',
    boardEdge: '#808ca3',
    hole: '#6e7c95',
    railPos: '#b42318',
    railNeg: '#2850c8',
    wireCasing: '#131a2b',
    select: '#e8590c',
    runBg: '#e5ecfb',
    runText: '#1f40a6',
    stopBg: '#e8ecf3',
    stopText: '#3b465c',
    errBg: '#fde8e6',
    errText: '#a01f15',
    serialBg: '#131a2b',
    serialText: '#eef2f9',
    serialMuted: '#a9b4c8',
    serialHlBg: '#2b3e7a',
    serialHlText: '#ffffff',
  }),
};

const planoDark: BasePalette = {
  css: {
    bg: '#12161f',
    panel: '#1a1f2b',
    panel2: '#232a3a',
    line: '#343c50',
    lineStrong: '#a9b4c8',
    text: '#eef2f9',
    muted: '#a9b4c8',
    accent: '#7b9ef5',
    accentHover: '#9db6f8',
    accent2: '#7b9ef5',
    onAccent: '#12161f',
    secondary: '#b9a0ff',
    onSecondary: '#12161f',
    deco: '#ff8a4a',
    success: '#6fbf8a',
    warning: '#e0b03a',
    danger: '#ff8a80',
    info: '#7b9ef5',
    overlay: '#1a1f2be6',
    toast: '#0c0e14',
    toastText: '#eef2f9',
    backdrop: '#00000099',
    shadow: '#00000080',
    selectFill: '#ff8a4a33',
    noteInk: '#131a2b',
  },
  scene: darkScene({
    background: '#10141c',
    plane: '#1c2230',
    gridMinor: '#3a4660',
    gridMajor: '#6a7a98',
    select: '#ff8a4a',
    hole: '#8d96a8',
    holeEdge: '#a9b4c8',
  }),
  shapes: planoLight.shapes,
  circuits: circuits({
    canvas: '#10141c',
    board: '#e8ecf5',
    boardEdge: '#8d96a8',
    hole: '#5a6478',
    railPos: '#b3261e',
    railNeg: '#2f4fa8',
    wireCasing: '#0c0e14',
    select: '#ff8a4a',
    runBg: '#1a2744',
    runText: '#b7c8f8',
    stopBg: '#232a3a',
    stopText: '#a9b4c8',
    errBg: '#3a201c',
    errText: '#ff8a80',
    serialBg: '#0c0e14',
    serialText: '#eef2f9',
    serialMuted: '#a9b4c8',
    serialHlBg: '#2b3e7a',
    serialHlText: '#ffffff',
  }),
};

const bloquesLight: BasePalette = {
  css: {
    bg: '#fffbf4',
    panel: '#ffffff',
    panel2: '#fff1de',
    line: '#eedcc2',
    lineStrong: '#8a7a66',
    text: '#251f2e',
    muted: '#5b526b',
    accent: '#6a3bd3',
    accentHover: '#5329b3',
    accent2: '#6a3bd3',
    onAccent: '#ffffff',
    secondary: '#c23a2e',
    onSecondary: '#ffffff',
    deco: '#ffc531',
    success: '#23704a',
    warning: '#8a5200',
    danger: '#b42318',
    info: '#2266c4',
    overlay: '#ffffffeb',
    toast: '#251f2e',
    toastText: '#ffffff',
    backdrop: '#14100c59',
    shadow: '#14100c29',
    selectFill: '#2266c422',
    noteInk: '#251f2e',
  },
  scene: lightScene({
    background: '#f8eedf',
    plane: '#fff8ec',
    gridMinor: '#eccfa6',
    gridMajor: '#c9a06a',
    select: '#2266c4',
    hole: '#9a94a8',
    holeEdge: '#8a7a66',
  }),
  shapes: {
    box: '#7b4dff',
    cylinder: '#ff6b5a',
    sphere: '#3ba7ff',
    cone: '#ffb020',
    torus: '#ff7ab6',
    wedge: '#ff9f1c',
    pyramid: '#5c6bff',
    tube: '#e8554e',
    roof: '#f28c38',
    halfsphere: '#6ec1ff',
    paraboloid: '#ffc531',
    polygon: '#b05cff',
    star: '#ffd23f',
    heart: '#ff5c8a',
    gear: '#8e8aa8',
    text: '#4b3aa8',
    imported: '#8e8aa8',
  },
  circuits: circuits({
    canvas: '#fff6e8',
    board: '#fffdf8',
    boardEdge: '#8f7a5a',
    hole: '#8a7a66',
    railPos: '#b42318',
    railNeg: '#2266c4',
    wireCasing: '#251f2e',
    select: '#6a3bd3',
    runBg: '#e6eefb',
    runText: '#1a55a8',
    stopBg: '#fff1de',
    stopText: '#4d4459',
    errBg: '#fde6e4',
    errText: '#a01f15',
    serialBg: '#251f2e',
    serialText: '#fbf6ee',
    serialMuted: '#b9afc8',
    serialHlBg: '#4a2f8f',
    serialHlText: '#ffffff',
  }),
};

const bloquesDark: BasePalette = {
  css: {
    bg: '#1a1620',
    panel: '#221c2a',
    panel2: '#2c2536',
    line: '#3d3548',
    lineStrong: '#c4b8ac',
    text: '#fbf6ee',
    muted: '#c4b8d4',
    accent: '#b794ff',
    accentHover: '#c9a4ff',
    accent2: '#b794ff',
    onAccent: '#1a1620',
    secondary: '#ff8a80',
    onSecondary: '#1a1620',
    deco: '#ffc531',
    success: '#6fbf8a',
    warning: '#e0b03a',
    danger: '#ff8a80',
    info: '#6ec1ff',
    overlay: '#221c2ae6',
    toast: '#120f16',
    toastText: '#fbf6ee',
    backdrop: '#00000099',
    shadow: '#00000080',
    selectFill: '#6ec1ff33',
    noteInk: '#251f2e',
  },
  scene: darkScene({
    background: '#141018',
    plane: '#2a2433',
    gridMinor: '#5a4e42',
    gridMajor: '#8a7a6a',
    select: '#6ec1ff',
    hole: '#9a94a8',
    holeEdge: '#c4b8ac',
  }),
  shapes: bloquesLight.shapes,
  circuits: circuits({
    canvas: '#141018',
    board: '#efe9f3',
    boardEdge: '#9a94a8',
    hole: '#645d72',
    railPos: '#b3261e',
    railNeg: '#2a5f8f',
    wireCasing: '#120f16',
    select: '#b794ff',
    runBg: '#1a2744',
    runText: '#b7d4f5',
    stopBg: '#2c2536',
    stopText: '#c4b8d4',
    errBg: '#3a201c',
    errText: '#ff8a80',
    serialBg: '#120f16',
    serialText: '#fbf6ee',
    serialMuted: '#b9afc8',
    serialHlBg: '#4a2f8f',
    serialHlText: '#ffffff',
  }),
};

export const cobreDef = pack(interFonts('8px'), cobreLight, cobreDark, 'cobre', 'Taller de cobre');
/** Display name of the dark scheme of the default theme. */
export const COBRE_NOCHE_NAME = 'Taller de cobre — noche';
export const clasicoDef = pack(interFonts('7px'), clasicoLight, clasicoDark, 'clasico', 'Clásico');
export const planoDef = pack(interFonts('4px'), planoLight, planoDark, 'plano', 'Plano de ingeniería');
export const bloquesDef = pack(interFonts('999px'), bloquesLight, bloquesDark, 'bloques', 'Caja de bloques');

export const bundledThemes: ThemeDefinition[] = [cobreDef, clasicoDef, planoDef, bloquesDef];

export function resolveThemePalette(def: ThemeDefinition, scheme: ColorScheme): Theme {
  const pal = scheme === 'dark' ? def.dark : def.light;
  return { id: def.id, name: def.name, fonts: def.fonts, scheme, ...pal };
}

/** Default theme (owner decision, 2026-12-07): Taller de cobre, light scheme. */
export const defaultTheme: Theme = resolveThemePalette(cobreDef, 'light');

export type { ThemeCss };
