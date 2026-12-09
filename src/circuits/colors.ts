/**
 * Every colour used by the circuits workspace, with semantic names. There are NO colour literals here:
 * each entry is read from the active theme (`src/theme`): chrome from `css`, canvas / breadboard / wires /
 * board from `circuits` and physical parts from `parts`. `C`, `WIRE_COLORS`, `LED_HEX` and `BAND_HEX` are live
 * objects, refreshed in place by `refreshColors` whenever the theme or the colour scheme changes
 * (the breadboard stays light at night, it is a physical object).
 */
import { currentTheme, onThemeChange, type Theme } from '../theme';

function build(t: Theme) {
  const { css: c, circuits: k, parts: p } = t;
  return {
    // chrome
    bg: c.bg, surface: c.panel, surface2: c.panel2, border: c.line, borderStrong: c.lineStrong,
    text: c.text, textMuted: c.muted, primary: c.accent, primaryHover: c.accentHover, onPrimary: c.onAccent,
    secondary: c.secondary, deco: c.deco, success: c.success, warn: c.warning, danger: c.danger, info: c.info,
    focus: c.accent2, select: k.select,
    // canvas and breadboard
    canvasBg: k.canvas, canvasGrid: k.canvasGrid, breadboardBody: k.board, breadboardBorder: k.boardBorder, boardEdge: k.boardEdge,
    wireHalo: k.wireHalo, breadboardHole: k.hole, railPos: k.railPos, railNeg: k.railNeg, netHighlight: k.select, pinHover: c.deco,
    wireBorder: k.wireCasing,
    // simulation status (text / background)
    simRunText: k.runText, simRunBg: k.runBg, simStopText: k.stopText, simStopBg: k.stopBg, simErrText: k.errText, simErrBg: k.errBg,
    simWarn: c.warning, simDanger: c.danger, simDisconnected: c.warning,
    // serial monitor / code
    serialBg: k.serialBg, serialText: k.serialText, serialMuted: k.serialMuted, serialHlText: k.serialHlText, serialHlBg: k.serialHlBg,
    codeBg: c.panel, consoleError: k.errText,
    // instruments
    instrumentBody: p.instrumentBody, instrumentDisplay: p.instrumentDisplay, instrumentInk: p.instrumentInk,
    // part drawing
    metal: p.metal, metalDark: p.metalDark, brass: p.brass, copper: p.copper, plastic: p.plastic, plasticLight: p.plasticLight,
    boardPcb: k.pcb, boardSilk: k.silk, pinPad: k.pinPad, header: k.header, boardInk: k.boardInk, boardMuted: k.boardMuted,
    boardChip: p.boardChip, resistorBody: p.resistorBody, ledOff: p.ledOff,
    batteryBody: p.batteryBody, batteryLabel: p.batteryLabel, batteryAa: p.batteryAa, servoBody: p.servoBody, servoArm: p.servoArm,
    motorBody: p.motorBody, piezoBody: p.piezoBody, ldrBody: p.ldrBody, ldrTrace: p.ldrTrace, tmpBody: p.tmpBody,
    glow: p.glow, damaged: p.damaged,
    capCeramic: p.capCeramic, capElectrolytic: p.capElectrolytic, capStripe: p.capStripe, ferrite: p.ferrite, shine: p.shine, shade: p.shade,
    scopeScreen: p.scopeScreen, scopeGrid: p.scopeGrid, scopeTrace1: p.scopeTrace1, scopeTrace2: p.scopeTrace2,
    pcbBoard: p.pcbBoard, pcbCopperF: p.pcbCopperF, pcbCopperB: p.pcbCopperB, pcbPad: p.pcbPad, pcbSilk: p.pcbSilk, pcbDrill: p.pcbDrill, pcbRats: p.pcbRats, pcbDrc: p.pcbDrc,
    solarCell: p.solarCell, fruitLemon: p.fruitLemon, fruitPotato: p.fruitPotato, bulbGlass: p.bulbGlass, bulbGlow: p.bulbGlow, sensorFilm: p.sensorFilm, pirDome: p.pirDome,
    lcdBlueLit: p.lcdBlueLit, lcdBlueDim: p.lcdBlueDim, lcdBlueInk: p.lcdBlueInk, lcdGreenLit: p.lcdGreenLit, lcdGreenDim: p.lcdGreenDim, lcdGreenInk: p.lcdGreenInk,
  };
}

export type CircuitColors = ReturnType<typeof build>;
export const C: { [K in keyof CircuitColors]: string } = build(currentTheme());

/** Wire colours 0–9 (Okabe-Ito + red/black convention, from the theme), with names for the menu. */
const WIRE_NAMES: { from: number | 'grey'; es: string; en: string }[] = [
  { from: 0, es: 'Negro', en: 'Black' },
  { from: 1, es: 'Rojo', en: 'Red' },
  { from: 2, es: 'Naranja', en: 'Orange' },
  { from: 5, es: 'Amarillo', en: 'Yellow' },
  { from: 4, es: 'Verde azulado', en: 'Teal green' },
  { from: 6, es: 'Azul', en: 'Blue' },
  { from: 3, es: 'Azul cielo', en: 'Sky blue' },
  { from: 7, es: 'Púrpura', en: 'Purple' },
  { from: 8, es: 'Blanco', en: 'White' },
  { from: 'grey', es: 'Gris', en: 'Grey' },
];
export const WIRE_COLORS: { hex: string; es: string; en: string }[] = WIRE_NAMES.map((w) => ({ hex: '', es: w.es, en: w.en }));

/** LED colours: body when off and light when on. */
export const LED_HEX: Record<string, { off: string; on: string }> = {};

/** Resistor band colours. */
export const BAND_HEX: Record<string, string> = {};

/** Re-read every live colour object from `theme`. */
export function refreshColors(theme: Theme = currentTheme()): void {
  Object.assign(C, build(theme));
  WIRE_NAMES.forEach((w, i) => { WIRE_COLORS[i].hex = w.from === 'grey' ? theme.parts.wireGrey : theme.circuits.wires[w.from]; });
  for (const [k, v] of Object.entries(theme.parts.led)) LED_HEX[k] = { ...v };
  Object.assign(BAND_HEX, theme.parts.bands);
}
refreshColors();
onThemeChange((t) => refreshColors(t));

/** CSS custom properties consumed by circuits.css. */
export function cssVars(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(C)) out[`--cx-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`] = v;
  return out;
}

/** Block category hues (Blockly hue numbers 0–360, not colour literals), chosen near the palette. */
export const BLOCK_HUES = { program: 20, output: 20, input: 205, control: 40, math: 230, logic: 210, variables: 330, text: 160, notes: 60 } as const;
