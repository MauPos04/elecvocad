/** Original SVG drawings of every part (local grid units, 1 = 0.1 in). */
import { BB_RAILS, BB_ROWS, BB_ROW_Y, bbColumns, bbRailXs, bodyOf, CATALOG, formatSi, formatValue, pinsOf as pinDefs, resistorBands, UNO_H, UNO_W } from '../catalog';
import { BAND_HEX, C, LED_HEX } from '../colors';
import type { CPart, PartType } from '../model';
import { SCOPE_POINTS, SEG7_SEGS, type PartState } from '../sim/circuit';
import { glyphRows, lcdSize } from '../sim/hd44780';
import { capCan, capVolts, pinoutOf, pkgOf, relayCoil, RES_WATTS_DEFAULT, resSize, resWatts, seg7Common, wattsLabel } from '../variants';
import { getLang } from '../../ui/i18n';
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
  g.append(s('rect', { class: 'cx-body', x: x0, y: -hh, width: len, height: 2 * hh, rx: 0.36 * kd, fill: C.resistorBody, stroke: C.metalDark, 'stroke-width': 0.05 }));
  const ohms = Number(part.props.ohms ?? 1000);
  resistorBands(ohms).forEach((b, i) => g.append(s('rect', { x: x0 + (0.35 + i * 0.5 + (i === 3 ? 0.25 : 0)) * kl, y: -hh, width: 0.22 * kl, height: 2 * hh, fill: BAND_HEX[b], 'pointer-events': 'none' })));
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
  const dome = s('path', { class: 'cx-body', d: 'M-0.2,-0.55 L-0.2,-1.3 A0.7,0.7 0 0 1 1.2,-1.3 L1.2,-0.75 L1.05,-0.55 Z', fill: col.off, stroke: C.metalDark, 'stroke-width': 0.05 });
  g.append(glow, dome, label(-0.15, 0.85, '+', 0.6, C.boardMuted));
  const warn = warnBadge(1.6, -1.6), dmg = dmgBadge(0.5, -1.2);
  g.append(warn, dmg);
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const b = running && st ? st.brightness ?? 0 : 0;
      glow.setAttribute('opacity', String(Math.min(0.85, b * 0.85)));
      dome.setAttribute('fill', st?.damaged && running ? C.damaged : b > 0.02 ? col.on : col.off);
      dome.setAttribute('fill-opacity', b > 0.02 ? String(0.55 + 0.45 * Math.min(1, b)) : '1');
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
  g.append(lead(0, 0, 3, 0), s('rect', { class: 'cx-body', x: 0.7, y: -0.35, width: 1.6, height: 0.7, rx: 0.15, fill: C.plastic }), s('rect', { x: 1.95, y: -0.35, width: 0.22, height: 0.7, fill: C.metal, 'pointer-events': 'none' }));
  pinsOf(part, g);
  return { g, update() {} };
}

function battery(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  const n = Math.min(4, Math.max(1, Number(part.props.count ?? 1)));
  if (part.type === 'coin3v') {
    g.append(s('circle', { class: 'cx-body', cx: 1, cy: -2, r: 1.6, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.08 }), label(1, -1.75, '3 V', 0.7, C.boardInk));
  } else {
    g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.3, fill: part.type === 'battery9v' ? C.batteryBody : C.batteryAa, stroke: C.metalDark, 'stroke-width': 0.06 }));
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
  g.append(s('rect', { class: 'cx-body cx-press', x: -0.35, y: -0.35, width: 2.7, height: 2.7, rx: 0.25, fill: C.plastic }));
  const cap = s('circle', { class: 'cx-body cx-press', cx: 1, cy: 1, r: 0.8, fill: C.metalDark, stroke: C.metal, 'stroke-width': 0.08 });
  g.append(cap);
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
  g.append(s('rect', { class: 'cx-body', x: -0.6, y: -2.8, width: 3.2, height: 2.5, rx: 0.3, fill: C.servoBody }));
  const knob = s('g', { transform: 'translate(1,-1.55)', 'pointer-events': 'none' }, s('circle', { r: 0.95, fill: C.plasticLight, stroke: C.metalDark, 'stroke-width': 0.06 }), s('line', { x1: 0, y1: 0, x2: 0, y2: -0.8, stroke: C.plastic, 'stroke-width': 0.16, 'stroke-linecap': 'round' }));
  g.append(knob);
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
  const electro = f >= 1e-6;
  g.append(lead(0, 0, 0, -0.6), lead(2, 0, 2, -0.6));
  const vr = capVolts(part.props.vmax);
  let top: number;
  if (electro) {
    // Can size from C·V (variants.ts); 10 µF 25 V (6.3 × 11 mm) is the 2.9 × 2.3 reference drawing.
    const can = capCan(f, vr), w = 2.9 * (can.dia / 6.3), hgt = 2.3 * (can.h / 11), x = 1 - w / 2;
    top = -0.5 - hgt;
    g.append(s('rect', { class: 'cx-body', x, y: top, width: w, height: hgt, rx: 0.35, fill: C.capElectrolytic, stroke: C.metalDark, 'stroke-width': 0.05 }));
    g.append(s('rect', { x: x + w - 0.7, y: top, width: 0.55, height: hgt, fill: C.capStripe, 'pointer-events': 'none' }), label(x + w - 0.43, top + hgt * 0.6, '−', 0.55, C.capElectrolytic));
    g.append(label(-0.05, 0.85, '+', 0.6, C.railPos));
  } else {
    top = -2.55;
    g.append(s('ellipse', { class: 'cx-body', cx: 1, cy: -1.55, rx: 1.15, ry: 1, fill: C.capCeramic, stroke: C.metalDark, 'stroke-width': 0.05 }));
  }
  g.append(label(1, top - 0.25, `${formatValue(f, 'F', getLang())} ${formatValue(vr, 'V', getLang())}`, 0.5, C.boardInk));
  const warn = warnBadge(2.6, top - 0.2);
  g.append(warn);
  pinsOf(part, g);
  return { g, update(st, running) { g.dataset.volts = running && st?.volts !== undefined ? st.volts.toFixed(3) : ''; warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden'); } };
}

function inductor(part: CPart, g: SVGGElement): Drawn {
  g.append(lead(0, 0, 4, 0));
  g.append(s('rect', { class: 'cx-body', x: 0.7, y: -0.5, width: 2.6, height: 1, rx: 0.25, fill: C.ferrite, stroke: C.metalDark, 'stroke-width': 0.05 }));
  for (let i = 0; i < 6; i++) g.append(s('ellipse', { cx: 0.95 + i * 0.42, cy: 0, rx: 0.16, ry: 0.52, fill: 'none', stroke: C.copper, 'stroke-width': 0.12, 'pointer-events': 'none' }));
  g.append(label(2, -0.8, formatValue(Number(part.props.henries ?? 10e-3), 'H', getLang()), 0.55, C.boardInk));
  pinsOf(part, g);
  return { g, update() {} };
}

/** Transistors: TO-92 (half-round, small signal) or TO-220 (metal tab, power) by `pkg`; pin letters follow `pinout`. */
function transistor(part: CPart, g: SVGGElement): Drawn {
  const pkg = pkgOf(part.type, part.props.pkg);
  const name = part.type === 'pnp' ? 'PNP' : part.type === 'npn' ? 'NPN' : 'N-MOS';
  let warn: SVGElement;
  if (pkg === 'to92') {
    for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.45));
    g.append(s('path', { class: 'cx-body', d: 'M-0.5,-0.45 L-0.5,-1.0 A1.5,0.9 0 0 1 2.5,-1.0 L2.5,-0.45 Z', fill: C.plastic }));
    g.append(ink(1, -0.75, name, 0.45, C.plasticLight));
    warn = warnBadge(2.4, -1.8);
  } else {
    for (let i = 0; i < 3; i++) g.append(lead(i, 0, i, -0.5));
    g.append(s('rect', { class: 'cx-body', x: -0.8, y: -4.5, width: 3.6, height: 1.6, rx: 0.1, fill: C.metal, stroke: C.metalDark, 'stroke-width': 0.05 }),
      s('circle', { cx: 1, cy: -3.75, r: 0.38, fill: C.metalDark, 'pointer-events': 'none' }));
    g.append(s('rect', { class: 'cx-body', x: -0.8, y: -3, width: 3.6, height: 2.5, rx: 0.1, fill: C.plastic }));
    g.append(ink(1, -1.5, name, 0.5, C.plasticLight));
    warn = warnBadge(2.6, -4.7);
  }
  pinoutOf(part.type, part.props.pinout).split('').forEach((n, i) => g.append(label(i, 0.85, n, 0.45, C.boardMuted)));
  g.dataset.pkg = pkg;
  g.append(warn);
  pinsOf(part, g);
  return { g, update(st, running) { warn.setAttribute('visibility', running && st?.over ? 'visible' : 'hidden'); g.dataset.current = running && st?.current !== undefined ? st.current.toExponential(3) : ''; } };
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
};
/** Dual in-line chip seen from above: notch on the left, pin 1 at the bottom left, pin names outside the body. */
function chip(part: CPart, g: SVGGElement): Drawn {
  const [x0, y0, x1, y1] = CATALOG[part.type].body;
  const pins = pinDefs(part), half = pins.length / 2;
  for (const q of pins) g.append(lead(q.at[0], q.at[1], q.at[0], q.at[1] < -1 ? y0 : y1));
  g.append(s('rect', { class: 'cx-body', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.08, fill: C.boardChip, stroke: C.metalDark, 'stroke-width': 0.04 }));
  g.append(s('path', { d: `M${x0},${(y0 + y1) / 2 - 0.3} A0.3,0.3 0 0 1 ${x0},${(y0 + y1) / 2 + 0.3}`, fill: C.plasticLight, 'pointer-events': 'none' }));
  g.append(s('circle', { cx: x0 + 0.3, cy: y1 - 0.25, r: 0.1, fill: C.plasticLight, 'pointer-events': 'none' }));
  g.append(ink((x0 + x1) / 2 + 0.15, (y0 + y1) / 2 + 0.2, CHIP_TEXT[part.type] ?? '', 0.55, C.plasticLight));
  pins.forEach((q, i) => g.append(label(q.at[0], i < half ? 0.72 : -2.45, q.name, 0.3, C.boardMuted)));
  pinsOf(part, g);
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
function lcdPart(part: CPart, g: SVGGElement): Drawn {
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
  g.append(ink(x0 + 0.4, y1 - 0.9, `${cols}×${rows}`, 0.5, C.boardSilk));
  ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K'].forEach((n, i) => g.append(ink(i, -0.75, n, 0.28, C.boardSilk)));
  pinsOf(part, g);
  return {
    g, update(st, running) {
      const v = running ? st?.lcd?.view : undefined;
      const on = !!(v && st?.lcd?.powered && v.on);
      glass.setAttribute('fill', running && (st?.brightness ?? 0) > 0.1 ? lit : dim);
      dots.setAttribute('opacity', String(on ? Math.max(0.05, st?.lcd?.contrast ?? 1) : 0));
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
      g.dataset.backlight = running && (st?.brightness ?? 0) > 0.1 ? '1' : '';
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

const DRAW: Record<PartType, (p: CPart, g: SVGGElement) => Drawn> = {
  breadboard_full: breadboard, breadboard_half: breadboard, resistor, led, led_rgb: ledRgb, diode, battery9v: battery, battery_aa: battery, coin3v: battery,
  button, switch_slide: slide, pot, ldr, tmp36, piezo, servo, motor, multimeter, ev1: uno,
  capacitor, inductor, npn: transistor, pnp: transistor, nmos: transistor, funcgen, scope,
  gate_and: chip, gate_or: chip, gate_nand: chip, gate_nor: chip, gate_xor: chip, gate_not: chip, timer555: chip, opamp: chip, shift595: chip,
  seg7, relay: relayPart, lcd: lcdPart, ultrasonic: ultrasonicPart,
};

export function drawPart(part: CPart): Drawn & { setPos?: (p: number) => void } {
  const g = s('g', { class: `cx-part cx-${part.type}`, 'data-part': part.id, 'data-type': part.type, transform: `translate(${part.x},${part.y}) rotate(${part.rot})` });
  return DRAW[part.type](part, g);
}
