/** Original SVG drawings of every part (local grid units, 1 = 0.1 in). */
import { BB_RAILS, BB_ROWS, BB_ROW_Y, bbColumns, bbRailXs, bodyOf, CATALOG, formatSi, formatValue, pinsOf as pinDefs, resistorBands, UNO_H, UNO_W } from '../catalog';
import { BAND_HEX, C, LED_HEX, WIRE_COLORS } from '../colors';
import type { CPart, PartType } from '../model';
import { KEYPAD_KEYS, SCOPE_POINTS, SEG4_DIGITS, SEG7_SEGS, type PartState } from '../sim/circuit';
import { glyphRows, lcdSize } from '../sim/hd44780';
import { bulbOf, capCan, capCode, capPolar, capVolts, counterGate, dipSwitchN, encPpr, encRatio, expanderAddr, fruitOf, gearRatio, headerN, logicTdiv, parsePattern, patternRate, pinoutOf, pkgOf, regPinout, regulatorOf, relayCoil, RES_WATTS_DEFAULT, resSize, resWatts, seg7Common, solarOf, stripN, wattsLabel, zenerVolts } from '../variants';
import { getLang } from '../../ui/i18n';
import { shadeOver } from './shade';
import { s } from './svg';

export interface Drawn { g: SVGGElement; update(st: PartState | undefined, running: boolean): void }

const lead = (x1: number, y1: number, x2: number, y2: number) => s('line', { x1, y1, x2, y2, stroke: C.metal, 'stroke-width': 0.12, 'stroke-linecap': 'round' });
const pinDot = (id: string, x: number, y: number, name: string) => s('circle', { class: 'cx-pin', 'data-pin': id, 'data-name': name, cx: x, cy: y, r: 0.24, fill: C.metalDark });
const label = (x: number, y: number, text: string, size = 0.7, fill: string = C.boardInk, anchor = 'middle') => s('text', { x, y, 'font-size': size, fill, stroke: C.breadboardBody, 'stroke-width': size * 0.22, 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'text-anchor': anchor, 'font-family': 'Inter, system-ui, sans-serif', 'pointer-events': 'none' }, text);
/** Label printed on a dark instrument face: no light halo. */
const ink = (x: number, y: number, text: string, size: number, fill: string) => { const t = label(x, y, text, size, fill); t.setAttribute('stroke', 'none'); return t; };
const fmt = (v: number, u: string) => formatSi(v, u, getLang());

function pinsOf(part: CPart, g: SVGGElement, withLeads = true) {
  for (const p of pinDefs(part)) g.append(pinDot(p.id, p.at[0], p.at[1], p.name));
  void withLeads;
}

function breadboard(part: CPart, g: SVGGElement): Drawn {
  const cols = bbColumns(part.type);
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.4, fill: C.breadboardBody, stroke: C.boardEdge, 'stroke-width': 0.08 }));
  g.append(s('rect', { x: x0 + 0.3, y: 7.75, width: x1 - x0 - 0.6, height: 0.5, rx: 0.2, fill: C.breadboardBorder, 'pointer-events': 'none' }));
  for (const r of BB_RAILS) {
    const xs = bbRailXs(part.type);
    const ly = r.y + (r.id === 'tp' || r.id === 'bp' ? -0.55 : 0.55);
    g.append(s('line', { x1: xs[0] - 0.5, y1: ly, x2: xs[xs.length - 1] + 0.5, y2: ly, stroke: r.sign === '+' ? C.railPos : C.railNeg, 'stroke-width': 0.08, 'pointer-events': 'none' }));
    g.append(label(xs[0] - 1.1, r.y + 0.25, r.sign === '+' ? '+' : '−', 0.7, r.sign === '+' ? C.railPos : C.railNeg));
    xs.forEach((x, i) => g.append(s('rect', { class: 'cx-pin cx-hole', 'data-pin': `${r.id}${i + 1}`, 'data-name': `${r.sign}${i + 1}`, x: x - 0.17, y: r.y - 0.17, width: 0.34, height: 0.34, rx: 0.06, fill: C.breadboardHole })));
  }
  for (let c = 1; c <= cols; c++) {
    if (c === 1 || c % 5 === 0) { g.append(label(c, 2.35, String(c), 0.5, C.boardMuted)); g.append(label(c, 14.95, String(c), 0.5, C.boardMuted)); }
    BB_ROWS.split('').forEach((r, i) => g.append(s('rect', { class: 'cx-pin cx-hole', 'data-pin': `${c}${r}`, 'data-name': `${c}${r}`, x: c - 0.17, y: BB_ROW_Y[i] - 0.17, width: 0.34, height: 0.34, rx: 0.06, fill: C.breadboardHole })));
  }
  BB_ROWS.split('').forEach((r, i) => g.append(label(0.1, BB_ROW_Y[i] + 0.18, r, 0.5, C.boardMuted)));
  return { g, update() {} };
}

function resistor(part: CPart, g: SVGGElement): Drawn {
  // ¼ W is the 1.0 drawing (2.6 × 0.84 units); other ratings scale it and spread the leads (variants.ts).
  const sz = resSize(part.props.watts), kl = sz.len / 6.3, kd = sz.dia / 2.4, span = sz.span, len = 2.6 * kl, hh = 0.42 * kd, x0 = (span - len) / 2;
  g.append(lead(0, 0, span, 0));
  // Carbon-film profile: end caps wider than the waist, rounded ends.
  const x1 = x0 + len, c = 0.6 * kl, n = hh * 0.8, e = Math.min(hh * 0.75, 0.3 * kl), k = 0.16 * kl;
  const d = `M${x0 + e},${-hh} L${x0 + c - k},${-hh} C${x0 + c},${-hh} ${x0 + c},${-n} ${x0 + c + k},${-n} L${x1 - c - k},${-n} C${x1 - c},${-n} ${x1 - c},${-hh} ${x1 - c + k},${-hh} `
    + `L${x1 - e},${-hh} Q${x1},${-hh} ${x1},0 Q${x1},${hh} ${x1 - e},${hh} L${x1 - c + k},${hh} C${x1 - c},${hh} ${x1 - c},${n} ${x1 - c - k},${n} `
    + `L${x0 + c + k},${n} C${x0 + c},${n} ${x0 + c},${hh} ${x0 + c - k},${hh} L${x0 + e},${hh} Q${x0},${hh} ${x0},0 Q${x0},${-hh} ${x0 + e},${-hh} Z`;
  const body = s('path', { class: 'cx-body', d, fill: C.resistorBody, stroke: C.metalDark, 'stroke-width': 0.04 });
  g.append(body);
  const ohms = Number(part.props.ohms ?? 1000);
  resistorBands(ohms).forEach((b, i) => {
    const bx = x0 + (0.35 + i * 0.5 + (i === 3 ? 0.25 : 0)) * kl, bw = 0.22 * kl, bh = bx + bw <= x0 + c - k || bx >= x1 - c + k ? hh : n;
    g.append(s('rect', { x: bx, y: -bh + 0.02, width: bw, height: 2 * bh - 0.04, fill: BAND_HEX[b], 'pointer-events': 'none' }));
  });
  g.append(shadeOver(body, 'x'));
  const w = resWatts(part.props.watts);
  g.append(label(span / 2, -hh - 0.28, formatValue(ohms, 'Ω', getLang()) + (w !== RES_WATTS_DEFAULT ? ` ${wattsLabel(w)}` : ''), 0.55, C.boardInk));
  const warn = warnBadge(x0 + len + 0.1, -hh - 0.5);
  g.append(warn);
  pinsOf(part, g);
  return { g, update(st, running) { warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden'); } };
}

function warnBadge(x: number, y: number) {
  const b = s('g', { class: 'cx-warn', transform: `translate(${x},${y})`, visibility: 'hidden', 'pointer-events': 'none' },
    s('path', { d: 'M0,-0.55 L0.55,0.4 L-0.55,0.4 Z', fill: C.simWarn }), label(0, 0.3, '!', 0.6, C.onPrimary));
  return b;
}
function dmgBadge(x: number, y: number) {
  return s('g', { class: 'cx-dmg', transform: `translate(${x},${y})`, visibility: 'hidden', 'pointer-events': 'none' },
    s('circle', { r: 0.45, fill: C.simDanger }), label(0, 0.22, '✕', 0.6, C.onPrimary));
}

function led(part: CPart, g: SVGGElement): Drawn {
  const col = LED_HEX[String(part.props.color ?? 'red')] ?? LED_HEX.red;
  g.append(lead(0, 0, 0, -0.6), lead(1, 0, 1, -0.6));
  const glow = s('circle', { cx: 0.5, cy: -1.25, r: 1.3, fill: col.on, opacity: 0, 'pointer-events': 'none', class: 'cx-glow' });
  // 5 mm epoxy lens: dome, base flange with the flat on the cathode side, lead frame seen through the epoxy.
  const dome = s('path', { class: 'cx-body', d: 'M-0.32,-0.55 L-0.32,-0.8 L-0.2,-0.8 L-0.2,-1.3 A0.7,0.7 0 0 1 1.2,-1.3 L1.2,-0.8 L1.25,-0.8 L1.25,-0.55 Z', fill: col.off, stroke: C.metalDark, 'stroke-width': 0.05 });
  const frame = s('g', { 'pointer-events': 'none', opacity: 0.4 },
    s('path', { d: 'M-0.04,-0.56 L-0.04,-1.12 L0.22,-1.2 L0.22,-1.08 L0.1,-1.04 L0.1,-0.56 Z', fill: C.metalDark }),
    s('path', { d: 'M0.86,-0.56 L0.86,-1.0 L0.5,-1.12 L0.5,-1.26 L1.0,-1.26 L1.0,-0.56 Z', fill: C.metalDark }),
    s('path', { d: 'M0.22,-1.18 Q0.42,-1.5 0.66,-1.26', fill: 'none', stroke: C.metalDark, 'stroke-width': 0.03 }));
  const rim = s('line', { x1: -0.32, y1: -0.8, x2: 1.25, y2: -0.8, stroke: C.shade, 'stroke-opacity': 0.25, 'stroke-width': 0.04, 'pointer-events': 'none' });
  const streak = s('rect', { x: 0.02, y: -1.72, width: 0.13, height: 0.82, rx: 0.065, fill: C.shine, opacity: 0.55, 'pointer-events': 'none' });
  g.append(glow, dome, frame, rim, shadeOver(dome, 'y'), streak, label(-0.15, 0.85, '+', 0.6, C.boardMuted));
  const warn = warnBadge(1.6, -1.6), dmg = dmgBadge(0.5, -1.2);
  g.append(warn, dmg);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const b = running && st ? st.brightness ?? 0 : 0;
      glow.setAttribute('opacity', String(Math.min(0.85, b * 0.85)));
      dome.setAttribute('fill', st?.damaged && running ? C.damaged : b > 0.02 ? col.on : col.off);
      dome.setAttribute('fill-opacity', b > 0.02 ? String(0.55 + 0.45 * Math.min(1, b)) : '1');
      frame.setAttribute('opacity', b > 0.02 ? String(0.4 * (1 - Math.min(1, b))) : '0.4');
      g.dataset.brightness = b.toFixed(3);
      g.dataset.state = !running ? 'off' : st?.damaged ? 'damaged' : st?.over ? 'over' : b > 0.02 ? 'on' : 'off';
      warn.setAttribute('visibility', running && st?.over && !st.damaged ? 'visible' : 'hidden');
      dmg.setAttribute('visibility', running && st?.damaged ? 'visible' : 'hidden');
    },
  };
}

function ledRgb(part: CPart, g: SVGGElement): Drawn {
  for (let i = 0; i < 4; i++) g.append(lead(i, 0, i, -0.6));
  const dome = s('path', { class: 'cx-body', d: 'M0,-0.55 L0,-1.4 A1.5,1.1 0 0 1 3,-1.4 L3,-0.55 Z', fill: C.ledOff, stroke: C.metalDark, 'stroke-width': 0.05 });
  const glow = s('circle', { cx: 1.5, cy: -1.3, r: 1.6, fill: C.glow, opacity: 0, 'pointer-events': 'none' });
  const dmg = dmgBadge(1.5, -1.3);
  g.append(glow, dome, label(0, 0.85, 'R', 0.5, C.boardMuted), label(2, 0.85, 'G', 0.5, C.boardMuted), label(3, 0.85, 'B', 0.5, C.boardMuted), dmg);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const [r, gg, b] = running && st?.rgb ? st.rgb : [0, 0, 0];
      const m = Math.max(r, gg, b);
      const hex = (v: number) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0');
      glow.setAttribute('fill', `#${hex(r / (m || 1))}${hex(gg / (m || 1))}${hex(b / (m || 1))}`);
      glow.setAttribute('opacity', String(Math.min(0.85, m * 0.85)));
      g.dataset.rgb = [r, gg, b].map((x) => x.toFixed(2)).join(',');
      dmg.setAttribute('visibility', running && st?.damaged ? 'visible' : 'hidden');
    },
  };
}

function diode(part: CPart, g: SVGGElement): Drawn {
  // Moulded rectifier body (black, silver cathode band).
  const body = s('rect', { class: 'cx-body', x: 0.7, y: -0.35, width: 1.6, height: 0.7, rx: 0.2, fill: C.plastic });
  g.append(lead(0, 0, 3, 0), body, s('rect', { x: 1.95, y: -0.35, width: 0.22, height: 0.7, fill: C.metal, 'pointer-events': 'none' }), shadeOver(body, 'x'));
  pinsOf(part, g);
  return { g, update() {} };
}

function battery(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  const n = Math.min(4, Math.max(1, Number(part.props.count ?? 1)));
  if (part.type === 'coin3v') {
    // Lithium coin cell seen on its + face: stepped rim, stamped marking.
    const cell = s('circle', { class: 'cx-body', cx: 1, cy: -2, r: 1.6, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.08 });
    g.append(cell, s('circle', { cx: 1, cy: -2, r: 1.38, fill: 'none', stroke: C.metalDark, 'stroke-opacity': 0.45, 'stroke-width': 0.05, 'pointer-events': 'none' }),
      ink(1, -2.25, 'CR2032', 0.42, C.metalDark), label(1, -1.45, '3 V', 0.6, C.boardInk), shadeOver(cell, 'dome'));
  } else {
    const body = s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.3, fill: part.type === 'battery9v' ? C.batteryBody : C.batteryAa, stroke: C.metalDark, 'stroke-width': 0.06 });
    g.append(body, shadeOver(body, part.type === 'battery9v' ? 'y' : 'flat'));
    // 9 V: crimped steel ends of the jacket.
    if (part.type === 'battery9v') for (const y of [y0, y1 - 0.35]) g.append(s('rect', { x: x0 + 0.05, y, width: x1 - x0 - 0.1, height: 0.35, rx: 0.15, fill: C.metal, 'fill-opacity': 0.8, 'pointer-events': 'none' }));
    g.append(label((x0 + x1) / 2, (y0 + y1) / 2 + 0.3, part.type === 'battery9v' ? '9 V' : `${(1.5 * n).toFixed(1).replace('.', getLang() === 'es' ? ',' : '.')} V`, 0.9, C.batteryLabel));
    if (part.type === 'battery_aa') g.append(label((x0 + x1) / 2, (y0 + y1) / 2 + 1.3, `${n} × AA`, 0.55, C.plasticLight));
  }
  const pins = CATALOG[part.type].pins;
  g.append(lead(pins[0].at[0], pins[0].at[1], pins[0].at[0], -0.5), lead(pins[1].at[0], 0, pins[1].at[0], -0.5));
  g.append(label(pins[0].at[0], -0.75, '+', 0.6, C.railPos), label(pins[1].at[0], -0.75, '−', 0.6, C.railNeg));
  pinsOf(part, g);
  return { g, update() {} };
}

function button(part: CPart, g: SVGGElement): Drawn {
  const base = s('rect', { class: 'cx-body cx-press', x: -0.35, y: -0.35, width: 2.7, height: 2.7, rx: 0.25, fill: C.plastic });
  g.append(base, shadeOver(base, 'flat'));
  // Tactile switch: steel cover plate with its four corner rivets, round actuator.
  g.append(s('rect', { x: -0.12, y: -0.12, width: 2.24, height: 2.24, rx: 0.12, fill: C.metal, 'fill-opacity': 0.35, stroke: C.metal, 'stroke-width': 0.05, 'pointer-events': 'none' }));
  for (const [x, y] of [[0.2, 0.2], [1.8, 0.2], [0.2, 1.8], [1.8, 1.8]]) g.append(s('circle', { cx: x, cy: y, r: 0.13, fill: C.plastic, stroke: C.metal, 'stroke-width': 0.04, 'pointer-events': 'none' }));
  const cap = s('circle', { class: 'cx-body cx-press', cx: 1, cy: 1, r: 0.8, fill: C.metalDark, stroke: C.metal, 'stroke-width': 0.08 });
  g.append(cap, s('circle', { cx: 1, cy: 1, r: 0.55, fill: 'none', stroke: C.shade, 'stroke-opacity': 0.25, 'stroke-width': 0.05, 'pointer-events': 'none' }), shadeOver(cap, 'dome'));
  pinsOf(part, g);
  return { g, update(st, running) { cap.setAttribute('fill', running && st?.pressed ? C.deco : C.metalDark); g.dataset.pressed = String(!!st?.pressed); } };
}

function slide(part: CPart, g: SVGGElement): Drawn {
  for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.4));
  g.append(s('rect', { class: 'cx-body cx-toggle', x: -0.5, y: -1.6, width: 3, height: 1.25, rx: 0.2, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.06 }));
  const knob = s('rect', { class: 'cx-body cx-toggle', x: part.props.pos === 'r' ? 1.15 : -0.15, y: -1.45, width: 1, height: 0.95, rx: 0.15, fill: C.plastic });
  g.append(knob);
  pinsOf(part, g);
  return { g, update() {} };
}

function pot(part: CPart, g: SVGGElement): Drawn {
  for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.4));
  const body = s('rect', { class: 'cx-body', x: -0.6, y: -2.8, width: 3.2, height: 2.5, rx: 0.3, fill: C.servoBody });
  g.append(body, shadeOver(body, 'flat'));
  // Knurled knob (the ridges turn with it) over a fixed shading.
  const ridges = Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return s('line', { x1: Math.sin(a) * 0.78, y1: -Math.cos(a) * 0.78, x2: Math.sin(a) * 0.93, y2: -Math.cos(a) * 0.93, stroke: C.metalDark, 'stroke-opacity': 0.6, 'stroke-width': 0.05 }); });
  const knob = s('g', { transform: 'translate(1,-1.55)', 'pointer-events': 'none' }, s('circle', { r: 0.95, fill: C.plasticLight, stroke: C.metalDark, 'stroke-width': 0.06 }), ...ridges, s('line', { x1: 0, y1: 0, x2: 0, y2: -0.72, stroke: C.plastic, 'stroke-width': 0.16, 'stroke-linecap': 'round' }));
  g.append(knob, shadeOver(s('circle', { cx: 1, cy: -1.55, r: 0.95 }), 'dome'));
  pinsOf(part, g);
  const upd = (pos: number) => knob.setAttribute('transform', `translate(1,-1.55) rotate(${-135 + 270 * pos})`);
  upd(Number(part.props.pos ?? 0.5));
  return { g, update() {} , ...{ setPos: upd } } as Drawn;
}

function ldr(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0.5, -0.6), lead(2, 0, 1.5, -0.6));
  g.append(s('circle', { class: 'cx-body', cx: 1, cy: -0.95, r: 0.75, fill: C.ldrBody, stroke: C.metalDark, 'stroke-width': 0.05 }),
    s('path', { d: 'M0.5,-1.3 h0.9 v0.2 h-0.9 v0.2 h0.9 v0.2 h-0.9 v0.2 h0.9', fill: 'none', stroke: C.ldrTrace, 'stroke-width': 0.07, 'pointer-events': 'none' }));
  pinsOf(part, g);
  return { g, update() {} };
}

function tmp36(part: CPart, g: SVGGElement): Drawn {
  for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.4));
  g.append(s('path', { class: 'cx-body', d: 'M-0.5,-0.4 L-0.5,-1 A1.5,1 0 0 1 2.5,-1 L2.5,-0.4 Z', fill: C.tmpBody }), label(1, -0.65, 'TEMP', 0.45, C.plasticLight));
  pinsOf(part, g);
  return { g, update() {} };
}

function piezo(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0.3, -0.6), lead(2, 0, 1.7, -0.6), s('circle', { class: 'cx-body', cx: 1, cy: -1.8, r: 1.5, fill: C.piezoBody }), s('circle', { cx: 1, cy: -1.8, r: 0.25, fill: C.metalDark, 'pointer-events': 'none' }), label(0, 0.85, '+', 0.6, C.boardMuted));
  const waves = s('g', { visibility: 'hidden', 'pointer-events': 'none' }, s('path', { d: 'M2.8,-2.8 Q3.4,-1.8 2.8,-0.8', fill: 'none', stroke: C.deco, 'stroke-width': 0.12 }), s('path', { d: 'M3.3,-3.2 Q4.1,-1.8 3.3,-0.4', fill: 'none', stroke: C.deco, 'stroke-width': 0.12 }));
  const fl = label(1, -3.6, '', 0.55, C.boardInk);
  g.append(waves, fl);
  pinsOf(part, g);
  return { g, update(st, running) { const f = running ? st?.freq ?? 0 : 0; waves.setAttribute('visibility', f ? 'visible' : 'hidden'); fl.textContent = f ? `${Math.round(f)} Hz` : ''; g.dataset.freq = String(f); } };
}

function servo(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, -1, 0.7, -1), lead(0, 0, 0.7, 0), lead(0, 1, 0.7, 1));
  g.append(s('rect', { class: 'cx-body', x: 0.7, y: -2.2, width: 7.3, height: 4.4, rx: 0.3, fill: C.servoBody }), label(-0.3, -1.25, '−', 0.5, C.boardMuted, 'end'), label(-0.3, 0.2, '+', 0.5, C.boardMuted, 'end'), label(-0.3, 1.2, 'S', 0.5, C.boardMuted, 'end'));
  const arm = s('g', { transform: 'translate(5.4,0) rotate(0)', 'pointer-events': 'none' }, s('path', { d: 'M-0.4,0 L0,-3.2 L0.4,0 Z', fill: C.servoArm, stroke: C.metalDark, 'stroke-width': 0.05 }), s('circle', { r: 0.6, fill: C.servoArm, stroke: C.metalDark, 'stroke-width': 0.05 }));
  const al = label(2.6, 1.6, '90°', 0.7, C.onPrimary);
  g.append(arm, al);
  pinsOf(part, g);
  return { g, update(st) { const a = st?.angle ?? 90; arm.setAttribute('transform', `translate(5.4,0) rotate(${a - 90})`); al.textContent = `${Math.round(a)}°`; g.dataset.angle = a.toFixed(1); } };
}

function motor(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0, -0.5), lead(2, 0, 2, -0.5), s('circle', { class: 'cx-body', cx: 1, cy: -2.6, r: 2.2, fill: C.motorBody, stroke: C.metalDark, 'stroke-width': 0.08 }));
  let ang = 0;
  const shaft = s('g', { transform: 'translate(1,-2.6)', 'pointer-events': 'none' }, s('rect', { x: -0.15, y: -1.6, width: 0.3, height: 3.2, fill: C.plastic }), s('circle', { r: 0.4, fill: C.metal }));
  g.append(shaft);
  pinsOf(part, g);
  return { g, update(st, running) { const sp = running ? st?.speed ?? 0 : 0; ang = (ang + sp * 25) % 360; shaft.setAttribute('transform', `translate(1,-2.6) rotate(${ang})`); g.dataset.speed = sp.toFixed(3); } };
}

function multimeter(part: CPart, g: SVGGElement): Drawn {
  g.append(s('rect', { class: 'cx-body', x: -1, y: -9, width: 7, height: 8.6, rx: 0.5, fill: C.instrumentBody }));
  g.append(s('rect', { x: -0.5, y: -8.4, width: 6, height: 2.6, rx: 0.2, fill: C.instrumentDisplay, 'pointer-events': 'none' }));
  const disp = s('text', { x: 5.2, y: -6.5, 'font-size': 1.3, 'text-anchor': 'end', fill: C.instrumentInk, 'font-family': '"IBM Plex Mono", ui-monospace, monospace', 'pointer-events': 'none', class: 'cx-reading' }, '—');
  const mode = String(part.props.mode ?? 'V');
  g.append(disp, label(2.5, -4, mode === 'R' ? 'Ω' : mode, 1.4, C.plasticLight));
  g.append(lead(0, 0, 0, -0.4), lead(5, 0, 5, -0.4), label(0, -1, 'V/A/Ω', 0.5, C.railPos), label(5, -1, 'COM', 0.5, C.plasticLight));
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const r = st?.reading;
      let txt = '—';
      if (running && r) txt = r.ol ? 'OL' : Number.isFinite(r.value) ? fmt(r.value, r.unit) : '—';
      disp.textContent = txt;
      g.dataset.reading = running && r && Number.isFinite(r.value) ? String(r.value) : '';
    },
  };
}

function uno(_part: CPart, g: SVGGElement): Drawn {
  g.append(s('rect', { class: 'cx-body', x: 0, y: 0, width: UNO_W, height: UNO_H, rx: 0.6, fill: C.boardPcb }));
  g.append(s('rect', { x: 5.5, y: -0.45, width: 10.9, height: 0.9, fill: C.header, 'pointer-events': 'none' }), s('rect', { x: 16.5, y: -0.45, width: 8.9, height: 0.9, fill: C.plastic, 'pointer-events': 'none' }));
  g.append(s('rect', { x: 7.5, y: UNO_H - 0.45, width: 7.9, height: 0.9, fill: C.plastic, 'pointer-events': 'none' }), s('rect', { x: 16.5, y: UNO_H - 0.45, width: 6.9, height: 0.9, fill: C.plastic, 'pointer-events': 'none' }));
  // Own EV-1 layout: USB-C, power jack, RESET button, status LEDs, chip.
  g.append(s('rect', { x: -0.9, y: 3.6, width: 2.6, height: 3.2, rx: 0.9, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.08, 'pointer-events': 'none' }), label(2.6, 5.4, 'USB-C', 0.5, C.boardSilk));
  g.append(s('rect', { x: -1.1, y: 13.2, width: 3.8, height: 4, rx: 0.3, fill: C.plastic, 'pointer-events': 'none' }), s('circle', { cx: 0.8, cy: 15.2, r: 0.9, fill: C.header, 'pointer-events': 'none' }), label(0.8, 18.1, 'DC 7–12 V', 0.45, C.boardSilk));
  g.append(s('rect', { x: 3.2, y: 1.6, width: 1.6, height: 1.6, rx: 0.2, fill: C.metal, 'pointer-events': 'none' }), s('circle', { cx: 4, cy: 2.4, r: 0.5, fill: C.danger, 'pointer-events': 'none' }), label(4, 3.9, 'RESET', 0.45, C.boardSilk));
  g.append(s('rect', { x: 0.4, y: 0.4, width: 26.2, height: 19.2, rx: 0.5, fill: 'none', stroke: C.boardSilk, 'stroke-width': 0.05, opacity: 0.35, 'pointer-events': 'none' }));
  g.append(s('rect', { x: 11, y: 11.5, width: 12, height: 3, rx: 0.2, fill: C.boardChip, 'pointer-events': 'none' }), label(17, 13.3, 'ATmega328P', 0.7, C.boardSilk));
  g.append(label(14.5, 8.3, 'EV-1', 2.2, C.boardSilk), label(14.5, 9.8, 'ELECVO · 16 MHz · 5 V', 0.6, C.boardSilk));
  for (const p of CATALOG.ev1.pins) {
    const top = p.at[1] === 0;
    g.append(s('text', { x: p.at[0], y: top ? 1.5 : UNO_H - 1.1, 'font-size': 0.48, fill: C.boardSilk, 'text-anchor': 'middle', 'font-family': 'Inter, system-ui, sans-serif', transform: `rotate(-90 ${p.at[0]} ${top ? 1.5 : UNO_H - 1.1})`, 'dominant-baseline': 'middle', 'pointer-events': 'none' },
      p.name.replace(/^D/, '').replace(/^GND\d$/, 'GND')));
  }
  const l13 = s('rect', { x: 9.5, y: 3.2, width: 0.9, height: 0.6, rx: 0.1, fill: C.ledOff, 'pointer-events': 'none', class: 'cx-l13' });
  const on = s('rect', { x: 21, y: 3.2, width: 0.9, height: 0.6, rx: 0.1, fill: C.ledOff, 'pointer-events': 'none' });
  const tx = s('rect', { x: 11, y: 3.2, width: 0.9, height: 0.6, rx: 0.1, fill: C.ledOff, 'pointer-events': 'none' });
  const rx = s('rect', { x: 12.5, y: 3.2, width: 0.9, height: 0.6, rx: 0.1, fill: C.ledOff, 'pointer-events': 'none' });
  g.append(l13, label(9.95, 4.7, 'L', 0.55, C.boardSilk), tx, label(11.45, 4.7, 'TX', 0.5, C.boardSilk), rx, label(12.95, 4.7, 'RX', 0.5, C.boardSilk), on, label(21.45, 4.7, 'ON', 0.55, C.boardSilk));
  const warn = warnBadge(26, 1.5);
  g.append(warn);
  for (const p of CATALOG.ev1.pins) g.append(s('rect', { class: 'cx-pin', 'data-pin': p.id, 'data-name': p.name, x: p.at[0] - 0.22, y: p.at[1] - 0.22, width: 0.44, height: 0.44, fill: C.pinPad }));
  return {
    g, update(st, running) {
      tx.setAttribute('fill', running && st?.tx ? LED_HEX.yellow.on : C.ledOff);
      const lv = running && st?.volts !== undefined ? st.volts : 0;
      l13.setAttribute('fill', lv > 0.5 ? LED_HEX.yellow.on : C.ledOff);
      l13.setAttribute('opacity', String(lv > 0.5 ? 0.4 + 0.6 * Math.min(1, lv) : 1));
      on.setAttribute('fill', running ? LED_HEX.green.on : C.ledOff);
      g.dataset.l13 = lv.toFixed(2);
      warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden');
    },
  };
}


function capacitor(part: CPart, g: SVGGElement): Drawn {
  const f = Number(part.props.farads ?? 10e-6);
  const electro = capPolar(part.props.kind, f);
  const vr = capVolts(part.props.vmax);
  let top: number;
  if (electro) {
    g.append(lead(0, 0, 0, -0.6), lead(2, 0, 2, -0.6));
    // Can size from C·V (variants.ts); 10 µF 25 V (6.3 × 11 mm) is the 2.9 × 2.3 reference drawing.
    const can = capCan(f, vr), w = 2.9 * (can.dia / 6.3), hgt = 2.3 * (can.h / 11), x = 1 - w / 2, bot = -0.5;
    top = bot - hgt;
    // Aluminium top peeking over the sleeve, rubber seal under it, crimp groove near the bottom.
    g.append(s('rect', { x: x + 0.22, y: bot - 0.04, width: w - 0.44, height: 0.14, rx: 0.05, fill: C.plastic, 'pointer-events': 'none' }));
    const body = s('rect', { class: 'cx-body', x, y: top, width: w, height: hgt, rx: 0.3, fill: C.capElectrolytic, stroke: C.metalDark, 'stroke-width': 0.04 });
    g.append(body);
    // Polarity stripe on the − side with its row of minus signs.
    const sx = x + w - 0.68, sw = 0.5;
    g.append(s('rect', { x: sx, y: top, width: sw, height: hgt, fill: C.capStripe, 'pointer-events': 'none' }));
    const marks = Math.max(1, Math.floor((hgt - 0.4) / 0.5)), step = (hgt - 0.4) / marks;
    for (let i = 0; i < marks; i++) g.append(s('rect', { x: sx + sw / 2 - 0.13, y: top + 0.2 + step * (i + 0.5) - 0.035, width: 0.26, height: 0.07, fill: C.capElectrolytic, 'pointer-events': 'none' }));
    const gy = bot - Math.min(0.42, hgt * 0.18);
    g.append(s('line', { x1: x, y1: gy, x2: x + w, y2: gy, stroke: C.shade, 'stroke-opacity': 0.35, 'stroke-width': 0.07, 'pointer-events': 'none' }),
      s('line', { x1: x, y1: gy + 0.07, x2: x + w, y2: gy + 0.07, stroke: C.shine, 'stroke-opacity': 0.3, 'stroke-width': 0.04, 'pointer-events': 'none' }));
    // Printed rating, read bottom to top as on a real sleeve, when it fits.
    const text = `${formatValue(f, 'F', getLang())} ${formatValue(vr, 'V', getLang())}`, fs = Math.min(0.42, (w - 0.9) * 0.45);
    if (fs >= 0.25 && text.length * fs * 0.55 < hgt - 0.6) {
      const tx = x + (w - 0.7) / 2 + 0.06, ty = top + hgt / 2 - 0.12;
      g.append(s('text', { x: tx, y: ty, 'font-size': fs, fill: C.capStripe, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-family': 'Inter, system-ui, sans-serif', transform: `rotate(-90 ${tx} ${ty})`, 'pointer-events': 'none' }, text));
    }
    g.append(shadeOver(body, 'y'), s('rect', { x: x + 0.28, y: top - 0.1, width: w - 0.56, height: 0.14, rx: 0.06, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.03, 'pointer-events': 'none' }));
    g.append(label(-0.05, 0.85, '+', 0.6, C.railPos));
  } else {
    // Dipped ceramic disc: the coating runs down onto the kinked leads; EIA value code printed on the face.
    top = -2.55;
    for (const [px, bx] of [[0, 0.62], [2, 1.38]]) g.append(s('polyline', { points: `${px},0 ${px},-0.32 ${bx},-0.78`, fill: 'none', stroke: C.metal, 'stroke-width': 0.12, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'none' }));
    g.append(s('path', { d: 'M0.2,-1.3 C0.3,-0.78 0.45,-0.66 0.62,-0.68 L1.38,-0.68 C1.55,-0.66 1.7,-0.78 1.8,-1.3 Z', fill: C.capCeramic, stroke: C.metalDark, 'stroke-width': 0.04, 'pointer-events': 'none' }));
    const disc = s('ellipse', { class: 'cx-body', cx: 1, cy: -1.58, rx: 1.12, ry: 0.97, fill: C.capCeramic, stroke: C.metalDark, 'stroke-width': 0.05 });
    g.append(disc, s('text', { x: 1, y: -1.38, 'font-size': 0.6, fill: C.plastic, 'fill-opacity': 0.75, 'text-anchor': 'middle', 'font-family': '"IBM Plex Mono", ui-monospace, monospace', 'font-weight': 600, 'pointer-events': 'none' }, capCode(f)), shadeOver(disc, 'dome'));
  }
  g.append(label(1, top - 0.25, `${formatValue(f, 'F', getLang())} ${formatValue(vr, 'V', getLang())}`, 0.5, C.boardInk));
  const warn = warnBadge(2.6, top - 0.2);
  g.append(warn);
  pinsOf(part, g);
  return { g, update(st, running) { g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden'); } };
}

function inductor(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 4, 0));
  // Ferrite drum with enamelled copper turns: back of each turn darker, front with a highlight.
  const core = s('rect', { class: 'cx-body', x: 0.7, y: -0.5, width: 2.6, height: 1, rx: 0.25, fill: C.ferrite, stroke: C.metalDark, 'stroke-width': 0.05 });
  g.append(core);
  for (let i = 0; i < 6; i++) {
    const cx = 0.95 + i * 0.42;
    g.append(s('ellipse', { cx, cy: 0, rx: 0.16, ry: 0.52, fill: 'none', stroke: C.copper, 'stroke-width': 0.13, 'pointer-events': 'none' }),
      s('path', { d: `M${cx + 0.02},-0.46 Q${cx + 0.15},0 ${cx + 0.02},0.46`, fill: 'none', stroke: C.shine, 'stroke-opacity': 0.35, 'stroke-width': 0.04, 'pointer-events': 'none' }));
  }
  g.append(shadeOver(core, 'x'));
  g.append(label(2, -0.8, formatValue(Number(part.props.henries ?? 10e-3), 'H', getLang()), 0.55, C.boardInk));
  pinsOf(part, g);
  return { g, update() {} };
}

/** Transistors: TO-92 (half-round, small signal) or TO-220 (metal tab, power) by `pkg`; pin letters follow `pinout`. */
function transistor(part: CPart, g: SVGGElement): Drawn {
  const pkg = part.type === 'darlington' || part.type === 'regulator' ? 'to220' : pkgOf(part.type, part.props.pkg);
  const name = part.type === 'pnp' ? 'PNP' : part.type === 'npn' ? 'NPN' : part.type === 'pmos' ? 'P-MOS' : part.type === 'darlington' ? 'DARL' : part.type === 'regulator' ? `${regulatorOf(part.props.vout).vout} V` : 'N-MOS';
  const letters = part.type === 'darlington' ? 'BCE' : part.type === 'regulator' ? regPinout(part.props.vout).map((x) => x[0].toUpperCase()).join('') : pinoutOf(part.type, part.props.pinout);
  let warn: SVGElement;
  if (pkg === 'to92') {
    for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.45));
    const body = s('path', { class: 'cx-body', d: 'M-0.5,-0.45 L-0.5,-1.0 A1.5,0.9 0 0 1 2.5,-1.0 L2.5,-0.45 Z', fill: C.plastic });
    // Flat face toward the viewer, ejector-pin dimple, printed type.
    g.append(body, s('circle', { cx: 0.15, cy: -1.15, r: 0.12, fill: C.shade, 'fill-opacity': 0.35, 'pointer-events': 'none' }), ink(1, -0.75, name, 0.45, C.plasticLight), shadeOver(body, 'y'));
    warn = warnBadge(2.4, -1.8);
  } else {
    // Leads with their wider shoulders, tinned tab with its mounting hole, moulded body.
    for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.5), s('rect', { x: i - 0.13, y: -0.85, width: 0.26, height: 0.4, fill: C.metal, 'pointer-events': 'none' }));
    const tab = s('rect', { class: 'cx-body', x: -0.8, y: -4.5, width: 3.6, height: 1.6, rx: 0.1, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.05 });
    g.append(tab, shadeOver(tab, 'flat'), s('circle', { cx: 1, cy: -3.75, r: 0.38, fill: C.metalDark, 'pointer-events': 'none' }),
      s('circle', { cx: 1, cy: -3.75, r: 0.38, fill: 'none', stroke: C.shine, 'stroke-opacity': 0.5, 'stroke-width': 0.05, 'stroke-dasharray': '0.6 1.8', 'pointer-events': 'none' }));
    const body = s('rect', { class: 'cx-body', x: -0.8, y: -3, width: 3.6, height: 2.5, rx: 0.1, fill: C.plastic });
    g.append(body, s('line', { x1: -0.8, y1: -2.75, x2: 2.8, y2: -2.75, stroke: C.shine, 'stroke-opacity': 0.12, 'stroke-width': 0.05, 'pointer-events': 'none' }));
    g.append(ink(1, -1.5, name, 0.5, C.plasticLight), shadeOver(body, 'flat'));
    warn = warnBadge(2.6, -4.7);
  }
  letters.split('').forEach((n, i) => g.append(label(i, 0.85, n, 0.45, C.boardMuted)));
  g.dataset.pkg = pkg;
  g.append(warn);
  pinsOf(part, g);
  return { g, update(st, running) { warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden'); g.dataset.current = running && st?.current !== undefined ? st.current.toExponential(3) : ''; g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; } };
}

const WAVE_ICON: Record<string, string> = {
  sine: 'M0,0 C0.5,-1.3 1,-1.3 1.5,0 S2.5,1.3 3,0',
  square: 'M0,0.6 L0,-0.6 L1.5,-0.6 L1.5,0.6 L3,0.6 L3,-0.6',
  triangle: 'M0,0.6 L0.75,-0.6 L1.5,0.6 L2.25,-0.6 L3,0.6',
};
function funcgen(part: CPart, g: SVGGElement): Drawn {
  g.append(s('rect', { class: 'cx-body', x: -1, y: -7.4, width: 10, height: 7, rx: 0.5, fill: C.instrumentBody }));
  g.append(s('rect', { x: -0.4, y: -6.8, width: 8.8, height: 3, rx: 0.2, fill: C.instrumentDisplay, 'pointer-events': 'none' }));
  const icon = s('path', { d: '', transform: 'translate(0.2,-5.3)', fill: 'none', stroke: C.instrumentInk, 'stroke-width': 0.14, 'pointer-events': 'none' });
  const mono = { 'font-family': '"IBM Plex Mono", ui-monospace, monospace', 'pointer-events': 'none', fill: C.instrumentInk };
  const fText = s('text', { x: 8.1, y: -5.5, 'font-size': 0.95, 'text-anchor': 'end', ...mono, class: 'cx-gen-f' }, '');
  const aText = s('text', { x: 8.1, y: -4.2, 'font-size': 0.7, 'text-anchor': 'end', ...mono }, '');
  g.append(icon, fText, aText);
  g.append(ink(4, -2.6, '∿ GEN', 0.6, C.plasticLight));
  g.append(lead(0, 0, 0, -0.4), lead(3, 0, 3, -0.4), ink(0, -1.1, 'COM', 0.5, C.plasticLight), ink(3, -1.0, '+', 0.7, C.railPos));
  pinsOf(part, g);
  const show = (wave: string, f: number, amp: number, off: number) => {
    const lang = getLang();
    icon.setAttribute('d', WAVE_ICON[wave] ?? WAVE_ICON.sine);
    fText.textContent = formatValue(f, 'Hz', lang);
    aText.textContent = `±${formatValue(amp, 'V', lang)}${off ? ` ${off > 0 ? '+' : '−'}${formatValue(Math.abs(off), 'V', lang)}` : ''}`;
    g.dataset.wave = wave; g.dataset.freq = String(f);
  };
  const pr = part.props;
  show(String(pr.wave ?? 'sine'), Number(pr.freq ?? 1000), Number(pr.amp ?? 2), Number(pr.offset ?? 0));
  return { g, update(st) { if (st?.gen) show(st.gen.wave, st.gen.freq, st.gen.amp, st.gen.offset); else show(String(pr.wave ?? 'sine'), Number(pr.freq ?? 1000), Number(pr.amp ?? 2), Number(pr.offset ?? 0)); } };
}

/** Oscilloscope: 10 × 8 divisions of 1.2 grid units; two traces; labels with V/div and time/div. */
export const SCOPE_DIV = 1.2;
const SCR_X = 0, SCR_Y = -12.2, SCR_W = 10 * SCOPE_DIV, SCR_H = 8 * SCOPE_DIV, SCR_MID = SCR_Y + SCR_H / 2;
function scope(part: CPart, g: SVGGElement): Drawn {
  g.append(s('rect', { class: 'cx-body', x: -1.4, y: -12.8, width: 17.8, height: 12.4, rx: 0.5, fill: C.instrumentBody }));
  g.append(s('rect', { x: SCR_X, y: SCR_Y, width: SCR_W, height: SCR_H, fill: C.scopeScreen, 'pointer-events': 'none' }));
  const grid = s('g', { 'pointer-events': 'none', stroke: C.scopeGrid, 'stroke-width': 0.035 });
  for (let i = 1; i < 10; i++) grid.append(s('line', { x1: SCR_X + i * SCOPE_DIV, y1: SCR_Y, x2: SCR_X + i * SCOPE_DIV, y2: SCR_Y + SCR_H, 'stroke-width': i === 5 ? 0.07 : 0.035 }));
  for (let i = 1; i < 8; i++) grid.append(s('line', { x1: SCR_X, y1: SCR_Y + i * SCOPE_DIV, x2: SCR_X + SCR_W, y2: SCR_Y + i * SCOPE_DIV, 'stroke-width': i === 4 ? 0.07 : 0.035 }));
  g.append(grid);
  const tr = (c: string, cls: string) => s('polyline', { class: cls, points: '', fill: 'none', stroke: c, 'stroke-width': 0.1, 'stroke-linejoin': 'round', 'pointer-events': 'none' });
  const t1 = tr(C.scopeTrace1, 'cx-trace1'), t2 = tr(C.scopeTrace2, 'cx-trace2');
  g.append(t1, t2);
  // Right-hand readout column (x 12.5 … 16.2): channel name above its scale so the longest value ("500 mV/div") fits the body.
  const mono = (y: number, fill: string, size = 0.55, text = '') => s('text', { x: 12.5, y, 'font-size': size, fill, 'font-family': '"IBM Plex Mono", ui-monospace, monospace', 'pointer-events': 'none' }, text);
  const l1 = mono(-10.9, C.scopeTrace1), l2 = mono(-8.9, C.scopeTrace2), lt = mono(-7.3, C.plasticLight), lg = mono(-6.4, C.plasticLight, 0.5);
  g.append(mono(-11.6, C.scopeTrace1, 0.55, 'CH1'), mono(-9.6, C.scopeTrace2, 0.55, 'CH2'), l1, l2, lt, lg);
  const idle = label(SCR_X + SCR_W / 2, SCR_MID + 0.2, '', 0.6, C.scopeGrid);
  idle.setAttribute('stroke', 'none');
  g.append(idle);
  g.append(lead(0, 0, 0, -0.4), lead(4, 0, 4, -0.4), lead(8, 0, 8, -0.4));
  g.append(ink(0, -1.1, 'CH1', 0.5, C.scopeTrace1), ink(4, -1.1, 'CH2', 0.5, C.scopeTrace2), ink(8, -1.1, 'GND', 0.5, C.plasticLight));
  pinsOf(part, g);
  const lang = () => getLang();
  const perDiv = (v: number, u: string) => `${formatValue(v, u, lang())}/div`;
  const pts = (a: Float32Array, n: number, vdiv: number) => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      const y = Math.max(SCR_Y, Math.min(SCR_Y + SCR_H, SCR_MID - (a[i] / vdiv) * SCOPE_DIV));
      out.push(`${(SCR_X + (i * SCR_W) / SCOPE_POINTS).toFixed(3)},${y.toFixed(3)}`);
    }
    return out.join(' ');
  };
  const stopped = () => {
    t1.setAttribute('points', ''); t2.setAttribute('points', '');
    l1.textContent = '—'; l2.textContent = '—';
    lt.textContent = perDiv(Number(part.props.tdiv ?? 1e-3), 's'); lg.textContent = '';
    idle.textContent = '';
    g.dataset.n = '0';
  };
  stopped();
  return {
    g, update(st, running) {
      const v = st?.scope;
      if (!running || !v) { stopped(); return; }
      t1.setAttribute('points', v.ch[0] ? pts(v.ch[0], v.n, v.vdiv[0]) : '');
      t2.setAttribute('points', v.ch[1] ? pts(v.ch[1], v.n, v.vdiv[1]) : '');
      l1.textContent = v.ch[0] ? perDiv(v.vdiv[0], 'V') : '—';
      l2.textContent = v.ch[1] ? perDiv(v.vdiv[1], 'V') : '—';
      lt.textContent = perDiv(v.tdiv, 's');
      lg.textContent = v.triggered ? 'TRIG ↑' : 'AUTO';
      g.dataset.n = String(v.n); g.dataset.triggered = String(v.triggered);
      g.dataset.vdiv1 = v.ch[0] ? String(v.vdiv[0]) : ''; g.dataset.vdiv2 = v.ch[1] ? String(v.vdiv[1]) : ''; g.dataset.tdiv = String(v.tdiv);
    },
  };
}

/** Text printed on each chip (generic function names; 555 and 595 are the usual family numbers). */
const CHIP_TEXT: Partial<Record<PartType, string>> = {
  gate_and: 'AND ×4', gate_or: 'OR ×4', gate_nand: 'NAND ×4', gate_nor: 'NOR ×4', gate_xor: 'XOR ×4', gate_not: 'NOT ×6', timer555: '555', opamp: 'OP-AMP', shift595: '595',
  timer556: '556', comparator: 'CMP ×2', optocoupler: 'OPTO', hbridge: 'H-BRIDGE', schmitt: 'NOT ST ×6', dff: 'D-FF ×2', jkff: 'JK-FF ×2', latch573: 'LATCH ×8',
  counter393: 'CNT 4b ×2', johnson4017: '4017', adder283: 'ADD 4b', bcd7seg: 'BCD→7', relay_dpdt: 'DPDT',
};
/** Dual in-line chip seen from above: notch on the left, pin 1 at the bottom left, pin names outside the body. */
function chip(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  const pins = pinDefs(part), half = pins.length / 2;
  for (const q of pins) {
    const up = q.at[1] < -1, edge = up ? y0 : y1;
    // DIP leg: wide shoulder at the moulding, then the narrow lead.
    g.append(lead(q.at[0], q.at[1], q.at[0], edge), s('rect', { x: q.at[0] - 0.2, y: up ? edge - 0.26 : edge, width: 0.4, height: 0.26, rx: 0.04, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.02, 'pointer-events': 'none' }));
  }
  const body = s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.08, fill: C.boardChip, stroke: C.metalDark, 'stroke-width': 0.04 });
  g.append(body, shadeOver(body, 'flat'), s('rect', { x: x0 + 0.14, y: y0 + 0.14, width: x1 - x0 - 0.28, height: y1 - y0 - 0.28, rx: 0.06, fill: 'none', stroke: C.shine, 'stroke-opacity': 0.1, 'stroke-width': 0.04, 'pointer-events': 'none' }));
  g.append(s('path', { d: `M${x0},${(y0 + y1) / 2 - 0.3} A0.3,0.3 0 0 1 ${x0},${(y0 + y1) / 2 + 0.3}`, fill: C.plasticLight, 'pointer-events': 'none' }));
  g.append(s('circle', { cx: x0 + 0.3, cy: y1 - 0.25, r: 0.1, fill: C.plasticLight, 'pointer-events': 'none' }));
  g.append(ink((x0 + x1) / 2 + 0.15, (y0 + y1) / 2 + 0.2, CHIP_TEXT[part.type] ?? '', 0.55, C.plasticLight));
  pins.forEach((q, i) => g.append(label(q.at[0], i < half ? 0.72 : -2.45, q.name, 0.3, C.boardMuted)));
  pinsOf(part, g);
  if (part.type === 'relay_dpdt') g.append(ink((x0 + x1) / 2 + 0.15, (y0 + y1) / 2 + 0.75, `${relayCoil(part.props.coil).volts} V`, 0.35, C.plasticLight));
  return { g, update(st, running) { g.dataset.logic = running && st?.logic ? st.logic.map((x) => (x ? 1 : 0)).join('') : ''; g.dataset.on = running && st?.on ? '1' : ''; g.dataset.bits = running && st?.bits !== undefined ? String(st.bits) : ''; } };
}

/** Segment outlines of one digit (local units, the digit box is 1.6 × 2.4 starting at the origin). */
const SEG_PATH: Record<string, string> = {
  a: 'M0.25,0 L1.35,0 L1.15,0.2 L0.45,0.2 Z', b: 'M1.4,0.05 L1.4,1.15 L1.2,1.05 L1.2,0.25 Z', c: 'M1.4,1.25 L1.4,2.35 L1.2,2.15 L1.2,1.35 Z',
  d: 'M0.25,2.4 L1.35,2.4 L1.15,2.2 L0.45,2.2 Z', e: 'M0.2,1.25 L0.2,2.35 L0.4,2.15 L0.4,1.35 Z', f: 'M0.2,0.05 L0.2,1.15 L0.4,1.05 L0.4,0.25 Z',
  g: 'M0.3,1.2 L0.5,1.1 L1.1,1.1 L1.3,1.2 L1.1,1.3 L0.5,1.3 Z',
};
function seg7(part: CPart, g: SVGGElement): Drawn {
  const col = LED_HEX[String(part.props.color ?? 'red')] ?? LED_HEX.red;
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.15, fill: C.boardChip }));
  const box = s('g', { transform: 'translate(1.25,-3.25) skewX(-6)', 'pointer-events': 'none' });
  const lit = SEG7_SEGS.map((sg) => {
    const shape = (fill: string, op: number) => (sg === 'dp' ? s('circle', { cx: 1.75, cy: 2.3, r: 0.12, fill, opacity: op }) : s('path', { d: SEG_PATH[sg], fill, opacity: op }));
    box.append(shape(col.off, 0.22)); // unlit segments: faint, as on a real display
    const on = shape(col.on, 0);
    on.setAttribute('class', 'cx-seg');
    on.setAttribute('data-seg', sg);
    box.append(on);
    return on;
  });
  g.append(box);
  g.append(ink(x1 - 0.55, y0 + 0.45, seg7Common(part.props.common) === 'anode' ? 'CA' : 'CC', 0.32, C.plasticLight));
  for (const q of pinDefs(part)) g.append(label(q.at[0], q.at[1] === 0 ? 0.72 : -4.45, q.name, 0.3, C.boardMuted));
  const warn = warnBadge(x1 + 0.2, y0), dmg = dmgBadge((x0 + x1) / 2, (y0 + y1) / 2);
  g.append(warn, dmg);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const segs = running && st?.segs ? st.segs : [];
      lit.forEach((el, i) => el.setAttribute('opacity', String(segs[i] ? 0.25 + 0.75 * segs[i] : 0)));
      g.dataset.segs = segs.map((b) => (b > 0.1 ? 1 : 0)).join('');
      warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden');
      dmg.setAttribute('visibility', st?.damaged ? 'visible' : 'hidden');
    },
  };
}

function relayPart(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.2, fill: C.servoBody, stroke: C.metalDark, 'stroke-width': 0.04 }));
  // Coil symbol over pins 1–2 and a contact arm from COM to NC (rest) or NO (energised).
  g.append(s('path', { d: 'M-0.1,-1.6 a0.25,0.25 0 0 1 0.5,0 a0.25,0.25 0 0 1 0.5,0 a0.25,0.25 0 0 1 0.5,0', fill: 'none', stroke: C.plasticLight, 'stroke-width': 0.08, 'pointer-events': 'none' }));
  g.append(s('line', { x1: 0, y1: -1.6, x2: 0, y2: -0.3, stroke: C.plasticLight, 'stroke-width': 0.06 }), s('line', { x1: 1, y1: -1.6, x2: 1, y2: -0.3, stroke: C.plasticLight, 'stroke-width': 0.06 }));
  for (const x of [3, 4, 5]) g.append(s('line', { x1: x, y1: -0.3, x2: x, y2: -1.3, stroke: C.plasticLight, 'stroke-width': 0.06, 'pointer-events': 'none' }));
  const arm = s('line', { class: 'cx-arm', x1: 3, y1: -1.3, x2: 4, y2: -2, stroke: C.brass, 'stroke-width': 0.14, 'stroke-linecap': 'round', 'pointer-events': 'none' });
  g.append(arm);
  g.append(ink(2.5, -3.2, `${relayCoil(part.props.coil).volts} V`, 0.55, C.plasticLight));
  for (const q of pinDefs(part)) g.append(label(q.at[0], 0.72, q.name, 0.3, C.boardMuted));
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const on = running && !!st?.on;
      arm.setAttribute('x2', on ? '5' : '4');
      g.dataset.on = on ? '1' : '';
    },
  };
}

/** Dot geometry of the character cells (grid units): 5 × 8 dots per cell. */
const LCD_DOT = 0.232, LCD_DOT_SIZE = 0.2, LCD_PITCH_X = 1.4, LCD_PITCH_Y = 2.3;
function lcdPart(part: CPart, g: SVGGElement): Drawn { return lcdDraw(part, g, false); }
/** Character LCD with an I2C backpack: same glass and characters, four-pin header, backlight from the backpack (`on`). */
function lcdI2cPart(part: CPart, g: SVGGElement): Drawn { return lcdDraw(part, g, true); }
function lcdDraw(part: CPart, g: SVGGElement, i2c: boolean): Drawn {
  const [x0, y0, x1, y1] = bodyOf(part);
  const { cols, rows } = lcdSize(part.props.size);
  const green = String(part.props.backlight ?? 'blue') === 'green';
  const lit = green ? C.lcdGreenLit : C.lcdBlueLit, dim = green ? C.lcdGreenDim : C.lcdBlueDim, inkCol = green ? C.lcdGreenInk : C.lcdBlueInk;
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.3, fill: C.boardPcb, stroke: C.metalDark, 'stroke-width': 0.05 }));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - 0.6;
  const tw = cols * LCD_PITCH_X, th = rows * LCD_PITCH_Y, tx = cx - tw / 2, ty = cy - th / 2;
  g.append(s('rect', { x: tx - 1.6, y: ty - 1.5, width: tw + 3.2, height: th + 3, rx: 0.2, fill: C.boardChip, 'pointer-events': 'none' }));
  const glass = s('rect', { class: 'cx-lcd-glass', x: tx - 0.7, y: ty - 0.6, width: tw + 1.4, height: th + 1.2, fill: dim, 'pointer-events': 'none' });
  g.append(glass);
  // Faint dot matrix of every cell, and the lit dots drawn as one path.
  let grid = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) grid += `M${(tx + c * LCD_PITCH_X).toFixed(3)},${(ty + r * LCD_PITCH_Y).toFixed(3)}h${(5 * LCD_DOT).toFixed(3)}v${(8 * LCD_DOT).toFixed(3)}h${(-5 * LCD_DOT).toFixed(3)}z`;
  g.append(s('path', { d: grid, fill: inkCol, opacity: 0.08, 'pointer-events': 'none' }));
  const dots = s('path', { class: 'cx-lcd-dots', d: '', fill: inkCol, 'pointer-events': 'none' });
  g.append(dots);
  if (i2c) {
    // Backpack soldered on the header: expander chip, contrast trimmer and the address printed beside it.
    g.append(s('rect', { x: -0.7, y: -2.5, width: 5.4, height: 2.05, rx: 0.15, fill: C.boardPcb, stroke: C.boardSilk, 'stroke-width': 0.04, 'pointer-events': 'none' }));
    g.append(s('rect', { x: 0.2, y: -2.3, width: 1.7, height: 0.8, rx: 0.08, fill: C.boardChip, 'pointer-events': 'none' }), ink(1.05, -1.72, '8574', 0.3, C.plasticLight));
    g.append(s('circle', { cx: 3.5, cy: -1.85, r: 0.38, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.04, 'pointer-events': 'none' }), s('line', { x1: 3.2, y1: -1.85, x2: 3.8, y2: -1.85, stroke: C.metalDark, 'stroke-width': 0.06, 'pointer-events': 'none' }));
    const tag = ink(x1 - 0.8, y1 - 0.9, `I2C ${String(part.props.addr ?? '0x27')}  ${cols}×${rows}`, 0.5, C.boardSilk);
    tag.setAttribute('text-anchor', 'end');
    g.append(tag);
    ['GND', 'VCC', 'SDA', 'SCL'].forEach((n, i) => g.append(ink(i, -0.75, n, 0.28, C.boardSilk)));
  } else {
    g.append(ink(x0 + 1.4, y1 - 0.9, `${cols}×${rows}`, 0.5, C.boardSilk));
    ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K'].forEach((n, i) => g.append(ink(i, -0.75, n, 0.28, C.boardSilk)));
  }
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const v = running ? st?.lcd?.view : undefined;
      const on = !!(v && st?.lcd?.powered && v.on);
      const bl = running && (i2c ? !!st?.on : (st?.brightness ?? 0) > 0.1);
      glass.setAttribute('fill', bl ? lit : dim);
      // Without backlight the characters stay readable, only fainter.
      dots.setAttribute('opacity', String(on ? Math.max(0.05, (st?.lcd?.contrast ?? 1) * (i2c && !bl ? 0.55 : 1)) : 0));
      let d = '';
      const lines: string[] = [];
      if (v && on) {
        const blinkOn = Math.floor(performance.now() / 530) % 2 === 0;
        v.codes.forEach((code, i) => {
          const r = Math.floor(i / v.cols), c = i % v.cols, bx = tx + c * LCD_PITCH_X, by = ty + r * LCD_PITCH_Y;
          const rowsBits = glyphRows(code, v.cgram);
          if (i === v.cursor && v.underline) rowsBits[7] = 31;
          if (i === v.cursor && v.blink && blinkOn) rowsBits.fill(31);
          rowsBits.forEach((bits, yy) => { for (let xx = 0; xx < 5; xx++) if (bits & (16 >> xx)) d += `M${(bx + xx * LCD_DOT).toFixed(3)},${(by + yy * LCD_DOT).toFixed(3)}h${LCD_DOT_SIZE}v${LCD_DOT_SIZE}h-${LCD_DOT_SIZE}z`; });
        });
        for (let r = 0; r < v.rows; r++) lines.push(v.codes.slice(r * v.cols, (r + 1) * v.cols).map((x) => (x >= 0x20 && x <= 0x7e ? String.fromCharCode(x) : x < 8 ? String(x) : '?')).join(''));
      }
      dots.setAttribute('d', d);
      g.dataset.lines = lines.join('|');
      g.dataset.on = on ? '1' : '';
      g.dataset.backlight = bl ? '1' : '';
    },
  };
}

function ultrasonicPart(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.25, fill: C.boardPcb, stroke: C.metalDark, 'stroke-width': 0.05 }));
  for (const x of [-2.6, 5.6]) {
    g.append(s('circle', { cx: x, cy: -4.3, r: 2.9, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.08, 'pointer-events': 'none' }));
    g.append(s('circle', { cx: x, cy: -4.3, r: 2.2, fill: C.metalDark, opacity: 0.55, 'pointer-events': 'none' }));
  }
  g.append(ink(-2.6, -7.5, 'T', 0.45, C.boardSilk), ink(5.6, -7.5, 'R', 0.45, C.boardSilk));
  const dist = ink(1.5, -2.2, '', 0.5, C.boardSilk);
  const echo = s('circle', { cx: 1.5, cy: -4.9, r: 0.3, fill: C.metalDark, 'pointer-events': 'none' });
  g.append(dist, echo);
  for (const q of pinDefs(part)) g.append(ink(q.at[0], -0.75, q.name, 0.28, C.boardSilk));
  pinsOf(part, g);
  const show = (cm: number) => { dist.textContent = `${Math.round(cm)} cm`; g.dataset.dist = String(cm); };
  show(Number(part.props.dist ?? 50));
  return {
    g, update(st, running) {
      show(st?.dist ?? Number(part.props.dist ?? 50));
      const e = running && !!st?.echo;
      echo.setAttribute('fill', e ? C.simWarn : C.metalDark);
      g.dataset.echo = e ? '1' : '';
    },
  };
}

// ---------------------------------------------------------------- 1.6.0 parts

const pinNames = (part: CPart, g: SVGGElement, y: number, size = 0.28, onBoard = true) => { for (const q of pinDefs(part)) g.append(onBoard ? ink(q.at[0], y, q.name, size, C.boardSilk) : label(q.at[0], y, q.name, size, C.boardMuted)); };
/** Small sensor or driver module: board with the header row on y = 0 and pin names printed above it. */
function moduleBoard(part: CPart, g: SVGGElement, x0: number, y0: number, x1: number, y1: number) {
  for (const q of pinDefs(part)) g.append(lead(q.at[0], 0, q.at[0], -0.45));
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.25, fill: C.boardPcb, stroke: C.metalDark, 'stroke-width': 0.05 }));
  g.append(s('rect', { x: -0.45, y: -0.45, width: pinDefs(part).length - 0.1, height: 0.5, fill: C.header, 'pointer-events': 'none' }));
  pinNames(part, g, -0.85);
}
/** Status LED on a module (lit while `on`). */
const statusLed = (x: number, y: number) => s('rect', { class: 'cx-led', x: x - 0.3, y: y - 0.2, width: 0.6, height: 0.4, rx: 0.08, fill: C.ledOff, 'pointer-events': 'none' });
const lightLed = (el: SVGElement, on: boolean, col = LED_HEX.red.on) => el.setAttribute('fill', on ? col : C.ledOff);
const levelText = (x: number, y: number) => ink(x, y, '', 0.45, C.boardSilk);

function photodiode(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0, -0.6), lead(1, 0, 1, -0.6));
  g.append(s('path', { class: 'cx-body', d: 'M-0.2,-0.55 L-0.2,-1.3 A0.7,0.7 0 0 1 1.2,-1.3 L1.2,-0.55 Z', fill: C.metalDark, stroke: C.metalDark, 'stroke-width': 0.05 }));
  g.append(s('rect', { x: 0.05, y: -1.55, width: 0.9, height: 0.5, fill: C.plasticLight, opacity: 0.5, 'pointer-events': 'none' }), label(1.25, 0.85, 'K', 0.5, C.boardMuted));
  const lv = label(0.5, -2.3, '', 0.5, C.boardInk);
  g.append(lv);
  pinsOf(part, g);
  return { g, update(st, running) { lv.textContent = running && st?.level !== undefined ? `${Math.round(st.level)} %` : ''; g.dataset.current = running && st?.current !== undefined ? st.current.toExponential(3) : ''; } };
}

function lightSensor(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  moduleBoard(part, g, x0, y0, x1, y1);
  g.append(s('circle', { cx: 1, cy: -3.8, r: 0.7, fill: C.plasticLight, stroke: C.metalDark, 'stroke-width': 0.05, 'pointer-events': 'none' }), ink(1, -2.2, 'LUX', 0.45, C.boardSilk));
  const lv = levelText(1, -5.2);
  g.append(lv);
  pinsOf(part, g);
  return { g, update(st, running) { lv.textContent = running && st?.level !== undefined ? `${Math.round(st.level)} %` : ''; g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; } };
}

function flex(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0, -0.4), lead(1, 0, 1, -0.4));
  const strip = s('rect', { class: 'cx-body', x: -0.35, y: -9.4, width: 1.7, height: 9.1, rx: 0.2, fill: C.sensorFilm, stroke: C.metalDark, 'stroke-width': 0.04 });
  g.append(strip);
  for (let i = 0; i < 7; i++) g.append(s('line', { x1: -0.1, y1: -8.6 + i * 1.1, x2: 1.1, y2: -8.6 + i * 1.1, stroke: C.copper, 'stroke-width': 0.06, opacity: 0.6, 'pointer-events': 'none' }));
  const lv = label(0.5, -9.9, '', 0.5, C.boardInk);
  g.append(lv);
  pinsOf(part, g);
  return { g, update(st, running) { lv.textContent = running && st?.level !== undefined ? `${Math.round(st.level)}°` : ''; } };
}

function fsr(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0, -0.4), lead(1, 0, 1, -0.4));
  g.append(s('rect', { class: 'cx-body', x: -0.2, y: -2, width: 1.4, height: 1.7, fill: C.sensorFilm, 'pointer-events': 'none' }));
  g.append(s('circle', { class: 'cx-body', cx: 0.5, cy: -3.6, r: 1.9, fill: C.sensorFilm, stroke: C.metalDark, 'stroke-width': 0.05 }));
  g.append(s('circle', { cx: 0.5, cy: -3.6, r: 1.4, fill: 'none', stroke: C.copper, 'stroke-width': 0.08, opacity: 0.6, 'pointer-events': 'none' }));
  const lv = ink(0.5, -3.4, '', 0.5, C.plasticLight);
  g.append(lv);
  pinsOf(part, g);
  return { g, update(st, running) { lv.textContent = running && st?.level !== undefined ? `${(Math.round(st.level * 10) / 10).toString().replace('.', getLang() === 'es' ? ',' : '.')} N` : ''; } };
}

function pir(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  moduleBoard(part, g, x0, y0, x1, y1);
  g.append(s('circle', { cx: 1, cy: -5.2, r: 3.4, fill: C.pirDome, stroke: C.metalDark, 'stroke-width': 0.06, 'pointer-events': 'none' }));
  for (let i = -2; i <= 2; i++) g.append(s('line', { x1: 1 + i * 1.1, y1: -8.2 + Math.abs(i) * 0.4, x2: 1 + i * 1.1, y2: -2.2 - Math.abs(i) * 0.4, stroke: C.plasticLight, 'stroke-width': 0.05, 'pointer-events': 'none' }));
  const led = statusLed(4.2, -1.8);
  g.append(led);
  pinsOf(part, g);
  return { g, update(st, running) { const on = running && !!st?.on; lightLed(led, on); g.dataset.on = on ? '1' : ''; } };
}

function soil(part: CPart, g: SVGGElement): Drawn {
  for (const q of pinDefs(part)) g.append(lead(q.at[0], 0, q.at[0], -0.45));
  g.append(s('rect', { class: 'cx-body', x: -1, y: -14, width: 1.3, height: 9, rx: 0.1, fill: C.copper, stroke: C.metalDark, 'stroke-width': 0.04 }), s('rect', { class: 'cx-body', x: 1.7, y: -14, width: 1.3, height: 9, rx: 0.1, fill: C.copper, stroke: C.metalDark, 'stroke-width': 0.04 }));
  g.append(s('rect', { class: 'cx-body', x: -1, y: -5.6, width: 4, height: 5.2, rx: 0.25, fill: C.boardPcb, stroke: C.metalDark, 'stroke-width': 0.05 }));
  pinNames(part, g, -0.85);
  const lv = levelText(1, -3);
  g.append(lv);
  pinsOf(part, g);
  return { g, update(st, running) { lv.textContent = running && st?.level !== undefined ? `${Math.round(st.level)} %` : ''; g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; } };
}

function tilt(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0, -0.4), lead(1, 0, 1, -0.4));
  g.append(s('rect', { class: 'cx-body', x: -0.4, y: -3.1, width: 1.8, height: 2.75, rx: 0.4, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.05 }));
  const ball = s('circle', { cx: 0.5, cy: -0.95, r: 0.42, fill: C.metalDark, 'pointer-events': 'none' });
  g.append(ball);
  pinsOf(part, g);
  return { g, update(st, running) { const closed = running ? !!st?.on : !Number(part.props.tilted ?? 0); ball.setAttribute('cy', closed ? '-0.95' : '-2.5'); g.dataset.on = running && closed ? '1' : ''; } };
}

function gas(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  moduleBoard(part, g, x0, y0, x1, y1);
  g.append(s('circle', { cx: 1.5, cy: -5, r: 2.6, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.08, 'pointer-events': 'none' }));
  for (let i = -2; i <= 2; i++) g.append(s('line', { x1: 1.5 + i * 0.8, y1: -7.2, x2: 1.5 + i * 0.8, y2: -2.8, stroke: C.metalDark, 'stroke-width': 0.05, 'pointer-events': 'none' }));
  const led = statusLed(4, -1.8), lv = levelText(1.5, -1.4);
  g.append(led, lv);
  pinsOf(part, g);
  return { g, update(st, running) { const on = running && !!st?.on; lightLed(led, on); lv.textContent = running && st?.level !== undefined ? `${Math.round(st.level)} %` : ''; g.dataset.on = on ? '1' : ''; } };
}

function irReceiver(part: CPart, g: SVGGElement): Drawn {
  for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.4));
  g.append(s('rect', { class: 'cx-body', x: -0.5, y: -2.4, width: 3, height: 2.05, rx: 0.2, fill: C.plastic }));
  g.append(s('circle', { cx: 1, cy: -1.4, r: 0.65, fill: C.metalDark, stroke: C.plasticLight, 'stroke-width': 0.05, 'pointer-events': 'none' }));
  pinNames(part, g, 0.72, 0.3, false);
  const rx = s('circle', { cx: 2.2, cy: -2.2, r: 0.18, fill: C.ledOff, 'pointer-events': 'none' });
  g.append(rx);
  pinsOf(part, g);
  return { g, update(st, running) { const on = running && !!st?.on; rx.setAttribute('fill', on ? C.simWarn : C.ledOff); g.dataset.on = on ? '1' : ''; } };
}

function zener(part: CPart, g: SVGGElement): Drawn {
  // Glass body: the lead slugs and the die show through; black cathode band.
  const body = s('rect', { class: 'cx-body', x: 0.7, y: -0.35, width: 1.6, height: 0.7, rx: 0.3, fill: C.capCeramic, 'fill-opacity': 0.85, stroke: C.metalDark, 'stroke-width': 0.03 });
  g.append(lead(0, 0, 3, 0), body,
    s('rect', { x: 0.85, y: -0.13, width: 0.5, height: 0.26, rx: 0.06, fill: C.metal, 'pointer-events': 'none' }), s('rect', { x: 1.6, y: -0.13, width: 0.45, height: 0.26, rx: 0.06, fill: C.metal, 'pointer-events': 'none' }),
    s('rect', { x: 1.38, y: -0.1, width: 0.18, height: 0.2, fill: C.metalDark, 'pointer-events': 'none' }),
    s('rect', { x: 1.95, y: -0.35, width: 0.22, height: 0.7, fill: C.plastic, 'pointer-events': 'none' }), shadeOver(body, 'x'));
  g.append(label(1.5, -0.65, `${String(zenerVolts(part.props.vz)).replace('.', getLang() === 'es' ? ',' : '.')} V`, 0.5, C.boardInk));
  pinsOf(part, g);
  return { g, update(st, running) { g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; } };
}

function dipSwitch(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = bodyOf(part), n = dipSwitchN(part.props.n);
  for (const q of pinDefs(part)) g.append(lead(q.at[0], q.at[1], q.at[0], q.at[1] < -1 ? y0 : y1));
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.08, fill: C.danger, stroke: C.metalDark, 'stroke-width': 0.04 }));
  const knobs: SVGElement[] = [];
  for (let i = 0; i < n; i++) {
    g.append(s('rect', { x: i - 0.22, y: -1.6, width: 0.44, height: 1.2, rx: 0.05, fill: C.plastic, 'pointer-events': 'none' }));
    const k = s('rect', { class: 'cx-body cx-toggle', 'data-sw': String(i + 1), x: i - 0.2, y: -1.0, width: 0.4, height: 0.55, rx: 0.05, fill: C.plasticLight });
    knobs.push(k); g.append(k);
    g.append(label(i, 0.72, String(i + 1), 0.3, C.boardMuted));
  }
  g.append(ink(x0 + 0.5, -1.4, 'ON', 0.25, C.plasticLight));
  pinsOf(part, g);
  const show = (bits: number) => { knobs.forEach((k, i) => k.setAttribute('y', (bits >> i) & 1 ? '-1.55' : '-1.0')); g.dataset.sw = String(bits); };
  show(Number(part.props.sw ?? 0));
  return { g, update(st) { show(st?.bits ?? Number(part.props.sw ?? 0)); } };
}

function keypad(part: CPart, g: SVGGElement): Drawn {
  for (const q of pinDefs(part)) g.append(lead(q.at[0], 0, q.at[0], -1.5));
  g.append(s('rect', { x: -0.5, y: -1.6, width: 8, height: 1.1, fill: C.sensorFilm, 'pointer-events': 'none' }));
  g.append(s('rect', { class: 'cx-body', x: -1.5, y: -17.5, width: 10, height: 15.8, rx: 0.4, fill: C.plasticLight, stroke: C.metalDark, 'stroke-width': 0.06 }));
  const keys: SVGElement[] = [];
  KEYPAD_KEYS.forEach((k, i) => {
    const r = Math.floor(i / 4), c = i % 4, x = -1 + c * 2.35, y = -17 + r * 3.7;
    const key = s('rect', { class: 'cx-body cx-press', 'data-key': `r${r + 1}c${c + 1}`, x, y, width: 1.95, height: 3.2, rx: 0.3, fill: /[A-D]/.test(k) ? C.danger : C.plastic });
    keys.push(key);
    g.append(key, ink(x + 0.97, y + 1.85, k, 1, C.plasticLight));
  });
  pinNames(part, g, 0.72, 0.3, false);
  pinsOf(part, g);
  return { g, update(st, running) { const b = running ? st?.bits ?? 0 : 0; keys.forEach((k, i) => k.setAttribute('opacity', (b >> i) & 1 ? '0.55' : '1')); g.dataset.keys = String(b); } };
}

function header(part: CPart, g: SVGGElement): Drawn {
  const n = headerN(part.props.n);
  g.append(s('rect', { class: 'cx-body', x: -0.5, y: -0.5, width: n, height: 1, rx: 0.05, fill: C.plastic }));
  for (let i = 0; i < n; i++) g.append(s('rect', { x: i - 0.15, y: -0.15, width: 0.3, height: 0.3, fill: C.brass, 'pointer-events': 'none' }), label(i, 1.2, String(i + 1), 0.4, C.boardMuted));
  pinsOf(part, g);
  return { g, update() {} };
}

/** Addressable LEDs: one LED board, a stick of 8 or a ring of 12 / 16, coloured from the data line. */
function ledStrip(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = bodyOf(part), n = stripN(part.props.n);
  for (const q of pinDefs(part)) g.append(lead(q.at[0], 0, q.at[0], -0.45));
  const ring = n >= 12, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - 0.3;
  if (ring) {
    const r = (x1 - x0) / 2 - 0.2;
    g.append(s('circle', { class: 'cx-body', cx, cy, r, fill: C.boardPcb, stroke: C.metalDark, 'stroke-width': 0.05 }), s('circle', { cx, cy, r: r * 0.55, fill: C.canvasBg, 'pointer-events': 'none' }));
  } else g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.3, fill: C.boardPcb, stroke: C.metalDark, 'stroke-width': 0.05 }));
  const leds: SVGElement[] = [];
  for (let i = 0; i < n; i++) {
    let x: number, y: number;
    if (ring) { const r = (x1 - x0) / 2 - 1, a = -Math.PI / 2 + (2 * Math.PI * i) / n; x = cx + r * Math.cos(a); y = cy + r * Math.sin(a); }
    else if (n === 1) { x = 1.5; y = -1.8; }
    else { x = x0 + 0.5 + (i * (x1 - x0 - 1)) / (n - 1); y = -2.2; }
    g.append(s('rect', { x: x - 0.42, y: y - 0.42, width: 0.84, height: 0.84, rx: 0.08, fill: C.plasticLight, 'pointer-events': 'none' }));
    const l = s('circle', { class: 'cx-pixel', cx: x, cy: y, r: 0.3, fill: C.ledOff, 'pointer-events': 'none' });
    leds.push(l); g.append(l);
  }
  pinNames(part, g, -0.85, 0.25);
  pinsOf(part, g);
  const hex = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  return {
    g, update(st, running) {
      const px = running ? st?.pixels ?? [] : [];
      leds.forEach((l, i) => {
        const c = px[i] ?? [0, 0, 0], m = Math.max(...c);
        // Shown at full saturation with the opacity giving the brightness, so dim colours stay recognisable.
        l.setAttribute('fill', m > 0.004 ? `#${hex(c[0] / m)}${hex(c[1] / m)}${hex(c[2] / m)}` : C.ledOff);
        l.setAttribute('opacity', m > 0.004 ? String(0.35 + 0.65 * m) : '1');
      });
      g.dataset.pixels = px.map((c) => c.map(hex).join('')).join(',');
    },
  };
}

function bulb(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0, -0.5), lead(2, 0, 2, -0.5), s('rect', { class: 'cx-body', x: -0.5, y: -1.4, width: 3, height: 1, rx: 0.15, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.04 }));
  const glow = s('circle', { cx: 1, cy: -3, r: 2.4, fill: C.bulbGlow, opacity: 0, 'pointer-events': 'none' });
  g.append(glow, s('circle', { class: 'cx-body', cx: 1, cy: -3, r: 1.6, fill: C.bulbGlass, 'fill-opacity': 0.6, stroke: C.metalDark, 'stroke-width': 0.05 }));
  const fil = s('path', { d: 'M0.5,-1.4 L0.6,-3.2 Q0.8,-3.6 1,-3.2 Q1.2,-3.6 1.4,-3.2 L1.5,-1.4', fill: 'none', stroke: C.metalDark, 'stroke-width': 0.07, 'pointer-events': 'none' });
  g.append(fil, label(1, -4.9, `${bulbOf(part.props.volts).volts} V`, 0.5, C.boardInk));
  const warn = warnBadge(2.6, -4.4);
  g.append(warn);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const b = running ? st?.brightness ?? 0 : 0;
      glow.setAttribute('opacity', String(Math.min(0.9, b)));
      fil.setAttribute('stroke', b > 0.05 ? C.bulbGlow : C.metalDark);
      g.dataset.brightness = b.toFixed(3);
      warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden');
    },
  };
}

function vibration(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0.2, -0.8), lead(1, 0, 0.8, -0.8));
  const disc = s('circle', { class: 'cx-body', cx: 0.5, cy: -1.6, r: 1, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.06 });
  g.append(disc, label(-0.15, 0.85, '+', 0.6, C.railPos));
  pinsOf(part, g);
  let k = 0;
  return { g, update(st, running) { const sp = running ? st?.speed ?? 0 : 0; k++; disc.setAttribute('cx', String(0.5 + (sp > 0.05 ? (k % 2 ? 0.08 : -0.08) * Math.min(1.5, sp) : 0))); g.dataset.speed = sp.toFixed(3); } };
}

function gearmotor(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 0, -0.5), lead(2, 0, 2, -0.5));
  g.append(s('rect', { class: 'cx-body', x: -1.4, y: -4.6, width: 4.8, height: 4.2, rx: 0.3, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.06 }));
  g.append(s('rect', { class: 'cx-body', x: -1.4, y: -9, width: 4.8, height: 4.4, rx: 0.3, fill: C.fruitLemon, stroke: C.metalDark, 'stroke-width': 0.06 }));
  let ang = 0;
  const shaft = s('g', { transform: 'translate(1,-6.8)', 'pointer-events': 'none' }, s('rect', { x: -0.25, y: -1.4, width: 0.5, height: 2.8, rx: 0.1, fill: C.plasticLight }), s('circle', { r: 0.45, fill: C.plasticLight, stroke: C.metalDark, 'stroke-width': 0.04 }));
  const rpm = ink(1, -2.3, `1:${gearRatio(part.props.ratio)}`, 0.5, C.plastic);
  g.append(shaft, rpm);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const r = running ? st?.rpm ?? 0 : 0;
      ang = (ang + r * 0.1) % 360;
      shaft.setAttribute('transform', `translate(1,-6.8) rotate(${ang})`);
      rpm.textContent = running ? `${Math.round(r)} rpm` : `1:${gearRatio(part.props.ratio)}`;
      g.dataset.rpm = r.toFixed(1);
    },
  };
}

function seg7x4(part: CPart, g: SVGGElement): Drawn {
  const col = LED_HEX[String(part.props.color ?? 'red')] ?? LED_HEX.red;
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.15, fill: C.boardChip }));
  const lit: SVGElement[] = [];
  SEG4_DIGITS.forEach((_, d) => {
    const box = s('g', { transform: `translate(${x0 + 1.3 + d * 4.85},-4.6) scale(1.55,1.4) skewX(-6)`, 'pointer-events': 'none' });
    for (const sg of SEG7_SEGS) {
      const shape = (fill: string, op: number) => (sg === 'dp' ? s('circle', { cx: 1.75, cy: 2.3, r: 0.12, fill, opacity: op }) : s('path', { d: SEG_PATH[sg], fill, opacity: op }));
      box.append(shape(col.off, 0.22));
      const on = shape(col.on, 0);
      on.setAttribute('class', 'cx-seg'); on.setAttribute('data-seg', `${d + 1}${sg}`);
      box.append(on); lit.push(on);
    }
    g.append(box);
  });
  g.append(ink(x1 - 0.7, y0 + 0.45, seg7Common(part.props.common) === 'anode' ? 'CA' : 'CC', 0.32, C.plasticLight));
  for (const q of pinDefs(part)) g.append(label(q.at[0], q.at[1] === 0 ? 0.72 : -6.45, q.name, 0.3, C.boardMuted));
  const warn = warnBadge(x1 + 0.2, y0), dmg = dmgBadge((x0 + x1) / 2, (y0 + y1) / 2);
  g.append(warn, dmg);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const segs = running && st?.segs ? st.segs : [];
      lit.forEach((el, i) => el.setAttribute('opacity', String(segs[i] ? 0.25 + 0.75 * Math.min(1, segs[i] * 4) : 0)));
      g.dataset.segs = SEG4_DIGITS.map((_, d) => segs.slice(d * 8, d * 8 + 8).map((b) => (b > 0.02 ? 1 : 0)).join('')).join('|');
      warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden');
      dmg.setAttribute('visibility', st?.damaged ? 'visible' : 'hidden');
    },
  };
}

function psu(part: CPart, g: SVGGElement): Drawn {
  g.append(s('rect', { class: 'cx-body', x: -2, y: -9.4, width: 8, height: 9, rx: 0.5, fill: C.instrumentBody }));
  g.append(s('rect', { x: -1.5, y: -8.8, width: 7, height: 3.6, rx: 0.2, fill: C.instrumentDisplay, 'pointer-events': 'none' }));
  const mono = { 'font-family': '"IBM Plex Mono", ui-monospace, monospace', 'pointer-events': 'none', fill: C.instrumentInk, 'text-anchor': 'end' };
  const vt = s('text', { x: 5.2, y: -7.3, 'font-size': 1.1, ...mono, class: 'cx-psu-v' }, ''), at = s('text', { x: 5.2, y: -5.7, 'font-size': 0.9, ...mono }, '');
  const mode = ink(-0.9, -4.2, '', 0.55, C.plasticLight);
  g.append(vt, at, mode);
  g.append(lead(0, 0, 0, -0.4), lead(4, 0, 4, -0.4), ink(0, -1.1, '−', 0.8, C.plasticLight), ink(4, -1.1, '+', 0.8, C.railPos));
  pinsOf(part, g);
  const lang = () => getLang();
  const show = (v: number, i: number | null, cc: boolean | null) => {
    vt.textContent = formatValue(v, 'V', lang());
    at.textContent = i === null ? `≤ ${formatValue(Number(part.props.ilim ?? 1), 'A', lang())}` : fmt(Math.abs(i), 'A');
    mode.textContent = cc === null ? '' : cc ? 'CC' : 'CV';
    mode.setAttribute('fill', cc ? C.simWarn : C.plasticLight);
    g.dataset.mode = cc === null ? '' : cc ? 'cc' : 'cv';
  };
  show(Number(part.props.volts ?? 5), null, null);
  return { g, update(st, running) { if (running && st) show(st.volts ?? 0, st.current ?? 0, !!st.cc); else show(Number(part.props.volts ?? 5), null, null); } };
}

function solar(part: CPart, g: SVGGElement): Drawn {
  const panel = solarOf(part.props.kind).cells > 1;
  g.append(lead(0, 0, 0, -0.5), lead(2, 0, 2, -0.5));
  g.append(s('rect', { class: 'cx-body', x: -2, y: -8, width: 6, height: 7.6, rx: 0.2, fill: C.solarCell, stroke: C.metal, 'stroke-width': 0.12 }));
  const grid = s('g', { stroke: C.metal, 'stroke-width': 0.04, opacity: 0.7, 'pointer-events': 'none' });
  for (let i = 1; i < (panel ? 4 : 2); i++) grid.append(s('line', { x1: -2 + (6 * i) / (panel ? 4 : 2), y1: -8, x2: -2 + (6 * i) / (panel ? 4 : 2), y2: -0.4 }));
  for (let i = 1; i < (panel ? 3 : 4); i++) grid.append(s('line', { x1: -2, y1: -8 + (7.6 * i) / (panel ? 3 : 4), x2: 4, y2: -8 + (7.6 * i) / (panel ? 3 : 4) }));
  g.append(grid, ink(1, -4, panel ? '6 V' : '0,5 V'.replace(',', getLang() === 'es' ? ',' : '.'), 0.7, C.plasticLight));
  g.append(label(0, 0.85, '+', 0.6, C.railPos), label(2, 0.85, '−', 0.6, C.railNeg));
  const lv = label(1, -8.4, '', 0.5, C.boardInk);
  g.append(lv);
  pinsOf(part, g);
  return { g, update(st, running) { lv.textContent = running && st?.level !== undefined ? `☀ ${Math.round(st.level)} %` : ''; g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; } };
}

function fruit(part: CPart, g: SVGGElement): Drawn {
  const kind = String(part.props.fruit ?? 'lemon') === 'potato' ? 'potato' : 'lemon', cells = Math.min(4, Math.max(1, Math.round(Number(part.props.cells ?? 1))));
  g.append(lead(0, 0, 0, -2), lead(2, 0, 2, -2));
  g.append(s('ellipse', { class: 'cx-body', cx: 1, cy: -3.6, rx: 2.4, ry: kind === 'lemon' ? 2.1 : 1.8, fill: kind === 'lemon' ? C.fruitLemon : C.fruitPotato, stroke: C.metalDark, 'stroke-width': 0.05 }));
  g.append(s('rect', { x: -0.25, y: -4.4, width: 0.5, height: 2.6, fill: C.copper, 'pointer-events': 'none' }), s('rect', { x: 1.75, y: -4.4, width: 0.5, height: 2.6, fill: C.metal, 'pointer-events': 'none' }));
  g.append(label(1, -6.1, `${cells} × ${formatValue(fruitOf(kind).volts, 'V', getLang())}`, 0.5, C.boardInk));
  g.append(label(0, 0.85, '+', 0.6, C.railPos), label(2, 0.85, '−', 0.6, C.railNeg));
  pinsOf(part, g);
  return { g, update(st, running) { g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; } };
}

// ---------------------------------------------------------------- 1.7.0 bus parts and instruments

const hex2 = (v: number) => `0x${(v & 0xff).toString(16).toUpperCase().padStart(2, '0')}`;
const MONO = { 'font-family': '"IBM Plex Mono", ui-monospace, monospace', 'pointer-events': 'none' } as const;
/** Colour of logic channel i (theme wire colours, none of them black). */
const chanColor = (i: number) => WIRE_COLORS[1 + (i % 8)]?.hex ?? C.scopeTrace1;
/** Instrument face: case, dark display and a row of pin names above the pins. */
function instrumentFace(part: CPart, g: SVGGElement, disp: [number, number, number, number], labelSize = 0.42) {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.5, fill: C.instrumentBody }));
  g.append(s('rect', { x: disp[0], y: disp[1], width: disp[2] - disp[0], height: disp[3] - disp[1], rx: 0.2, fill: C.instrumentDisplay, 'pointer-events': 'none' }));
  for (const q of pinDefs(part)) g.append(lead(q.at[0], 0, q.at[0], -0.4), ink(q.at[0], -0.95, q.name, labelSize, C.plasticLight));
}
/** Printed label anchored at its left end. */
const inkStart = (x: number, y: number, text: string, size: number, fill: string) => { const e = ink(x, y, text, size, fill); e.setAttribute('text-anchor', 'start'); return e; };
const monoText = (x: number, y: number, size: number, fill: string = C.instrumentInk, anchor = 'middle', text = '') => s('text', { x, y, 'font-size': size, 'text-anchor': anchor, fill, ...MONO }, text);

function i2cExpander(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  moduleBoard(part, g, x0, y0, x1, y1);
  const chip = String(part.props.chip ?? '8574') === '8574A' ? '8574A' : '8574';
  g.append(s('rect', { x: 3.6, y: -5.4, width: 4.8, height: 2.3, rx: 0.12, fill: C.boardChip, stroke: C.metalDark, 'stroke-width': 0.04, 'pointer-events': 'none' }));
  g.append(s('circle', { cx: 4.1, cy: -3.6, r: 0.14, fill: C.plasticLight, 'pointer-events': 'none' }));
  g.append(ink(6.1, -4.1, chip, 0.65, C.plasticLight));
  g.append(ink(6.1, -3.4, 'I2C 8-bit', 0.3, C.plasticLight));
  g.append(inkStart(x0 + 1.2, y0 + 0.75, hex2(expanderAddr(part.props.chip, part.props.a)), 0.45, C.boardSilk));
  const intLed = statusLed(4, -1.75);
  const pwr = statusLed(1, -1.75);
  g.append(intLed, pwr);
  const bits = Array.from({ length: 8 }, (_, i) => s('circle', { class: 'cx-bit', cx: 5 + i, cy: -1.75, r: 0.26, fill: C.ledOff, stroke: C.metalDark, 'stroke-width': 0.03, 'pointer-events': 'none' }));
  g.append(...bits);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const v = running ? st?.bits : undefined;
      bits.forEach((b, i) => lightLed(b, v !== undefined && ((v >> i) & 1) === 1, LED_HEX.green.on));
      lightLed(intLed, running && !!st?.on, LED_HEX.yellow.on);
      lightLed(pwr, running && (st?.volts ?? 0) > 2, LED_HEX.red.on);
      g.dataset.bits = v !== undefined ? String(v) : '';
      g.dataset.int = running && st?.on ? '1' : '';
      g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : '';
    },
  };
}

function motorEncoder(part: CPart, g: SVGGElement): Drawn {
  const ratio = encRatio(part.props.ratio), ppr = encPpr(part.props.ppr);
  for (const q of pinDefs(part)) g.append(lead(q.at[0], 0, q.at[0], -0.5));
  // Encoder board with two Hall sensors and the magnet disc on the motor shaft, motor can, gearbox and output shaft.
  g.append(s('rect', { class: 'cx-body', x: -1.4, y: -3.4, width: 7.8, height: 2.9, rx: 0.2, fill: C.boardPcb, stroke: C.metalDark, 'stroke-width': 0.05 }));
  g.append(s('rect', { class: 'cx-body', x: -1.4, y: -7, width: 7.8, height: 3.6, rx: 0.3, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.06 }));
  g.append(s('rect', { class: 'cx-body', x: -1.4, y: -9.7, width: 7.8, height: 2.7, rx: 0.3, fill: C.motorBody, stroke: C.metalDark, 'stroke-width': 0.06 }));
  g.append(s('rect', { x: 0.3, y: -2.7, width: 0.7, height: 0.5, fill: C.boardChip, 'pointer-events': 'none' }), s('rect', { x: 4.0, y: -2.7, width: 0.7, height: 0.5, fill: C.boardChip, 'pointer-events': 'none' }));
  let ang = 0, ang2 = 0;
  const disc = s('g', { transform: 'translate(2.5,-1.9)', 'pointer-events': 'none' }, s('circle', { r: 0.8, fill: C.plasticLight, stroke: C.metalDark, 'stroke-width': 0.04 }), s('path', { d: 'M0,-0.8 A0.8,0.8 0 0 1 0,0.8 Z', fill: C.metalDark }));
  const shaft = s('g', { transform: 'translate(2.5,-8.35)', 'pointer-events': 'none' }, s('circle', { r: 0.95, fill: C.plasticLight, stroke: C.metalDark, 'stroke-width': 0.04 }), s('rect', { x: -0.15, y: -0.85, width: 0.3, height: 1.1, fill: C.metalDark }));
  const txt = ink(2.5, -4.9, `${ratio}:1`, 0.55, C.plastic);
  const sub = ink(2.5, -4.1, `${ppr} ppr`, 0.4, C.plastic);
  g.append(disc, shaft, txt, sub);
  for (const q of pinDefs(part)) g.append(label(q.at[0], -0.85, q.name, 0.3, C.boardMuted));
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const r = running ? st?.rpm ?? 0 : 0;
      ang = (ang + r * 0.1) % 360; ang2 = (ang2 + r * ratio * 0.1) % 360;
      shaft.setAttribute('transform', `translate(2.5,-8.35) rotate(${ang})`);
      disc.setAttribute('transform', `translate(2.5,-1.9) rotate(${ang2})`);
      txt.textContent = running ? `${Math.round(r)} rpm` : `${ratio}:1`;
      g.dataset.rpm = r.toFixed(1); g.dataset.speed = (running ? st?.speed ?? 0 : 0).toFixed(3);
    },
  };
}

const LA_X0 = -0.4, LA_W = 8.8, LA_Y0 = -7.5, LA_BAND = 0.46, LA_COLS = 300;
/** Step line of one logic channel inside the window; edges closer than one pixel column collapse to a bar so the path stays small. */
function stepPath(l0: number, e: number[], t0: number, span: number, yHi: number, yLo: number): string {
  const y = (lv: number) => (lv > 0 ? yHi : yLo);
  let d = `M${LA_X0},${y(l0)}`, cur = l0;
  const colLast: number[] = [], colCount: number[] = [];
  for (let i = 0; i < e.length; i += 2) {
    const c = Math.max(0, Math.min(LA_COLS, Math.round(((e[i] - t0) / span) * LA_COLS)));
    colLast[c] = e[i + 1]; colCount[c] = (colCount[c] ?? 0) + 1;
  }
  for (let c = 0; c <= LA_COLS; c++) {
    if (colCount[c] === undefined) continue;
    const x = (LA_X0 + (c / LA_COLS) * LA_W).toFixed(3);
    d += colCount[c] > 1 ? `H${x}V${yHi}V${yLo}V${y(colLast[c])}` : `H${x}V${y(cur)}V${y(colLast[c])}`;
    cur = colLast[c];
  }
  return `${d}H${LA_X0 + LA_W}`;
}
function logicAnalyzer(part: CPart, g: SVGGElement): Drawn {
  instrumentFace(part, g, [LA_X0, LA_Y0, LA_X0 + LA_W, LA_Y0 + 8 * LA_BAND + 0.1]);
  const grid = s('g', { stroke: C.scopeGrid, 'stroke-width': 0.03, 'pointer-events': 'none' });
  for (let i = 1; i < 10; i++) grid.append(s('line', { x1: LA_X0 + (i * LA_W) / 10, y1: LA_Y0, x2: LA_X0 + (i * LA_W) / 10, y2: LA_Y0 + 8 * LA_BAND + 0.1 }));
  g.append(s('rect', { x: LA_X0, y: LA_Y0, width: LA_W, height: 8 * LA_BAND + 0.1, rx: 0.2, fill: C.scopeScreen, 'pointer-events': 'none' }), grid);
  const traces = Array.from({ length: 8 }, (_, i) => {
    const el = s('path', { class: `cx-la-ch cx-la-ch${i}`, d: '', fill: 'none', stroke: chanColor(i), 'stroke-width': 0.07, 'stroke-linejoin': 'round', 'pointer-events': 'none' });
    g.append(el);
    return el;
  });
  const tdivText = ink(4, -2.72, '', 0.5, C.plasticLight);
  g.append(tdivText);
  pinsOf(part, g);
  const bandY = (i: number) => [LA_Y0 + 0.1 + i * LA_BAND + 0.07, LA_Y0 + 0.1 + (i + 1) * LA_BAND - 0.1] as const;
  const idle = () => {
    traces.forEach((el, i) => { const [, lo] = bandY(i); el.setAttribute('d', `M${LA_X0},${lo}H${LA_X0 + LA_W}`); el.setAttribute('opacity', '0.25'); });
    tdivText.textContent = `${formatValue(logicTdiv(part.props.tdiv), 's', getLang())}/div`;
    g.dataset.used = '0';
  };
  idle();
  return {
    g, update(st, running) {
      const v = st?.trace;
      if (!running || !v) { idle(); return; }
      const t0 = v.t1 - v.span;
      let used = 0;
      traces.forEach((el, i) => {
        const ch = v.ch[i];
        const [hi, lo] = bandY(i);
        if (!ch || !ch.used) { el.setAttribute('d', `M${LA_X0},${lo}H${LA_X0 + LA_W}`); el.setAttribute('opacity', '0.25'); return; }
        used++;
        el.setAttribute('d', stepPath(ch.l0, ch.e, t0, v.span, hi, lo));
        el.setAttribute('opacity', '1');
      });
      tdivText.textContent = `${formatValue(v.span / 10 / 1e6, 's', getLang())}/div`;
      g.dataset.used = String(used);
    },
  };
}

function patternGen(part: CPart, g: SVGGElement): Drawn {
  instrumentFace(part, g, [-0.4, -7.5, 8.4, -3.5]);
  const steps = parsePattern(part.props.pattern), vhigh = Number(part.props.vhigh) === 3.3 ? 3.3 : 5;
  const hexText = monoText(0.1, -5.4, 1.5, C.instrumentInk, 'start', '');
  const rateText = monoText(8.1, -6.6, 0.7, C.instrumentInk, 'end', '');
  const info = monoText(8.1, -4.1, 0.5, C.instrumentInk, 'end', `${steps.length} × 8 bit · ${formatValue(vhigh, 'V', getLang())}`);
  g.append(hexText, rateText, info, inkStart(0.1, -6.6, 'PATTERN', 0.45, C.plasticLight));
  const dots = Array.from({ length: 8 }, (_, i) => s('circle', { class: 'cx-bit', cx: 1 + i, cy: -2.5, r: 0.3, fill: C.ledOff, stroke: C.metalDark, 'stroke-width': 0.03, 'pointer-events': 'none' }));
  g.append(...dots);
  pinsOf(part, g);
  const show = (b: number | undefined, f: number) => {
    hexText.textContent = b === undefined ? '0x--' : hex2(b);
    rateText.textContent = formatValue(f, 'Hz', getLang());
    dots.forEach((d, i) => lightLed(d, b !== undefined && ((b >> i) & 1) === 1, LED_HEX.green.on));
    g.dataset.bits = b === undefined ? '' : String(b);
  };
  show(undefined, patternRate(part.props.rate));
  return { g, update(st, running) { show(running ? st?.bits : undefined, running && st?.freq !== undefined ? st.freq : patternRate(part.props.rate)); } };
}

function freqCounter(part: CPart, g: SVGGElement): Drawn {
  instrumentFace(part, g, [-0.5, -5.4, 4.5, -2.1]);
  const fText = monoText(4.2, -3.9, 0.95, C.instrumentInk, 'end', '—');
  fText.setAttribute('class', 'cx-reading');
  const sub = monoText(4.2, -2.75, 0.45, C.instrumentInk, 'end', '');
  const gate = counterGate(part.props.gate);
  g.append(fText, sub, inkStart(-0.2, -4.9, 'FREQ', 0.4, C.plasticLight), ink(2, -1.5, `⏱ ${formatValue(gate, 's', getLang())}`, 0.5, C.plasticLight));
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const c = running ? st?.counter : undefined;
      fText.textContent = c ? fmt(c.freq, 'Hz') : '—';
      sub.textContent = c && c.freq > 0 ? `T ${fmt(c.period, 's')} · ${Math.round(c.duty * 100)} %` : '';
      g.dataset.freq = c ? String(c.freq) : '';
    },
  };
}

function i2cAnalyzer(part: CPart, g: SVGGElement): Drawn {
  instrumentFace(part, g, [-0.5, -5.4, 4.5, -2.1]);
  const head = inkStart(-0.2, -4.7, 'I2C', 0.5, C.plasticLight);
  const count = monoText(4.2, -4.6, 0.7, C.instrumentInk, 'end', '');
  const last = monoText(4.2, -3.1, 0.75, C.instrumentInk, 'end', '');
  g.append(head, count, last);
  pinsOf(part, g);
  const show = (list: NonNullable<PartState['i2c']> | undefined) => {
    const n = list?.length ?? 0, r = n ? list![n - 1] : undefined;
    count.textContent = `n=${n}`;
    last.textContent = r ? `${hex2(r.addr)} ${r.read ? 'R' : 'W'}${r.ack ? '' : '!'}` : '—';
    g.dataset.transfers = String(n); g.dataset.last = r ? String(r.addr) : '';
  };
  show(undefined);
  return { g, update(st, running) { show(running ? st?.i2c : undefined); } };
}

function spiAnalyzer(part: CPart, g: SVGGElement): Drawn {
  instrumentFace(part, g, [-0.5, -5.4, 5.5, -2.1]);
  const mode = Math.max(0, Math.min(3, Math.round(Number(part.props.mode ?? 0))));
  const head = inkStart(-0.2, -4.7, `SPI m${mode}`, 0.5, C.plasticLight);
  const count = monoText(5.2, -4.6, 0.7, C.instrumentInk, 'end', '');
  const last = monoText(5.2, -3.1, 0.75, C.instrumentInk, 'end', '');
  g.append(head, count, last);
  pinsOf(part, g);
  const show = (list: NonNullable<PartState['spi']> | undefined) => {
    const n = list?.length ?? 0, f = n ? list![n - 1] : undefined, b = f && f.mosi.length ? f.mosi[f.mosi.length - 1] : undefined;
    count.textContent = `n=${n}`;
    last.textContent = b !== undefined ? hex2(b) : '—';
    g.dataset.frames = String(n); g.dataset.last = b !== undefined ? String(b) : '';
  };
  show(undefined);
  return { g, update(st, running) { show(running ? st?.spi : undefined); } };
}

function meter(part: CPart, g: SVGGElement): Drawn {
  const unit = part.type === 'ammeter' ? 'A' : 'V';
  instrumentFace(part, g, [-0.5, -4.5, 3.5, -2.1], 0.6);
  const disp = monoText(3.3, -2.9, 0.8, C.instrumentInk, 'end', '—');
  disp.setAttribute('class', 'cx-reading');
  g.append(disp, ink(1.5, -1.25, unit, 1.1, C.plasticLight), inkStart(-0.2, -4.0, `DC ${unit}`, 0.4, C.plasticLight));
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const r = st?.reading;
      disp.textContent = running && r ? (r.ol ? 'OL' : Number.isFinite(r.value) ? fmt(r.value, r.unit) : '—') : '—';
      g.dataset.reading = running && r && Number.isFinite(r.value) ? String(r.value) : '';
    },
  };
}

/** Hierarchical port (1.8.0): a flag with the port name, the connection point at its tip. */
function port(part: CPart, g: SVGGElement): Drawn {
  g.append(s('path', { class: 'cx-body', d: 'M0,0 L0.6,-0.55 L2.6,-0.55 L2.6,0.55 L0.6,0.55 Z', transform: 'translate(0.15,0)', fill: C.breadboardBody, stroke: C.boardInk, 'stroke-width': 0.08 }));
  const name = label(1.75, 0.22, String(part.props.name ?? 'P').slice(0, 12), 0.55, C.boardInk);
  // Turned around (a port on the left edge of a sheet), the name is turned back so it stays readable.
  if (part.rot === 180) name.setAttribute('transform', 'rotate(180 1.75 0)');
  g.append(name);
  pinsOf(part, g);
  return { g, update() {} };
}

/** Subcircuit instance (1.8.0): a labelled block with one pin per port along the bottom edge. */
function subckt(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = bodyOf(part);
  const pins = pinDefs(part);
  for (const q of pins) g.append(lead(q.at[0], 0, q.at[0], y1));
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.2, fill: C.boardChip, stroke: C.metalDark, 'stroke-width': 0.05 }));
  g.append(s('rect', { x: x0 + 0.15, y: y0 + 0.15, width: x1 - x0 - 0.3, height: y1 - y0 - 0.3, rx: 0.12, fill: 'none', stroke: C.plasticLight, 'stroke-width': 0.04, 'stroke-dasharray': '0.25 0.15', 'pointer-events': 'none' }));
  g.append(ink((x0 + x1) / 2, (y0 + y1) / 2 - 0.1, String(part.props.name ?? 'SUB').slice(0, 16), 0.6, C.plasticLight));
  pins.forEach((q) => g.append(ink(q.at[0], y1 - 0.25, q.name, 0.3, C.plasticLight)));
  pinsOf(part, g);
  return { g, update() {} };
}

const DRAW: Record<PartType, (p: CPart, g: SVGGElement) => Drawn> = {
  breadboard_full: breadboard, breadboard_half: breadboard, resistor, led, led_rgb: ledRgb, diode, battery9v: battery, battery_aa: battery, coin3v: battery,
  button, switch_slide: slide, pot, ldr, tmp36, piezo, servo, motor, multimeter, ev1: uno,
  capacitor, inductor, npn: transistor, pnp: transistor, nmos: transistor, funcgen, scope,
  gate_and: chip, gate_or: chip, gate_nand: chip, gate_nor: chip, gate_xor: chip, gate_not: chip, timer555: chip, opamp: chip, shift595: chip,
  seg7, relay: relayPart, lcd: lcdPart, ultrasonic: ultrasonicPart,
  photodiode, light_sensor: lightSensor, flex, fsr, pir, soil, tilt, gas, ir_receiver: irReceiver,
  zener, dip_switch: dipSwitch, keypad, header,
  pmos: transistor, darlington: transistor, regulator: transistor, comparator: chip, optocoupler: chip, hbridge: chip, relay_dpdt: chip, timer556: chip,
  schmitt: chip, dff: chip, jkff: chip, latch573: chip, counter393: chip, johnson4017: chip, adder283: chip, bcd7seg: chip,
  ledstrip: ledStrip, bulb, vibration, gearmotor, seg7x4, psu, solar, fruit,
  i2c_expander: i2cExpander, lcd_i2c: lcdI2cPart, motor_encoder: motorEncoder, logic_analyzer: logicAnalyzer, pattern_gen: patternGen, freq_counter: freqCounter,
  i2c_analyzer: i2cAnalyzer, spi_analyzer: spiAnalyzer, voltmeter: meter, ammeter: meter, port, subckt,
};

/** Large flat boards keep a plain body; every other part without its own shading gets a soft one on its body. */
const NO_AUTO_SHADE = new Set<PartType>(['breadboard_full', 'breadboard_half', 'ev1']);

export function drawPart(part: CPart): Drawn & { setPos?: (p: number) => void } {
  const g = s('g', { class: `cx-part cx-${part.type}`, 'data-part': part.id, 'data-type': part.type, transform: `translate(${part.x},${part.y}) rotate(${part.rot})` });
  const d = DRAW[part.type](part, g);
  if (!NO_AUTO_SHADE.has(part.type) && !g.querySelector('[data-shade]')) {
    const body = g.querySelector<SVGElement>('.cx-body:not([pointer-events=none])');
    if (body && body.tagName !== 'g') body.after(shadeOver(body, body.tagName === 'circle' || body.tagName === 'ellipse' ? 'dome' : 'flat'));
  }
  return d;
}
