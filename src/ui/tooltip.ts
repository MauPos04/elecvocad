/**
 * One tooltip component for the whole UI (design v2, P0): text + shortcut keys,
 * 400 ms hover delay, also shown on keyboard focus, closed with Esc, linked
 * with aria-describedby. Replaces the native `title` attribute.
 */
export const TOOLTIP_DELAY_MS = 400;
const TIP_ID = 'ev-tooltip';

let tipEl: HTMLDivElement | null = null;
let current: HTMLElement | null = null;
let timer: number | undefined;
let globalBound = false;

/** Splits "Deshacer (Ctrl+Z)" into text and keys; "Mover (1)" → ["1"]. Plain titles have no keys. */
export function parseTitle(title: string): { text: string; keys: string[] } {
  const m = /^(.*\S)\s*\(([^()]{1,24})\)$/.exec(title.trim());
  if (!m) return { text: title.trim(), keys: [] };
  const inner = m[2].trim();
  // Shortcut-looking: single key, F-keys, or modifier combos (no spaces except around '+').
  const looksLikeKeys = /^([A-Za-z0-9]|F\d{1,2}|Supr|Del|Esc|Ctrl\+.+|Shift\+.+|Alt\+.+|⇧\+.+|\/|\[|\])$/.test(inner);
  if (!looksLikeKeys) return { text: title.trim(), keys: [] };
  return { text: m[1], keys: inner.split('+').map((k) => k.trim()).filter(Boolean) };
}

function ensureEl(): HTMLDivElement {
  if (tipEl && tipEl.isConnected) return tipEl;
  tipEl = document.createElement('div');
  tipEl.id = TIP_ID;
  tipEl.className = 'v2-tip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.setAttribute('data-testid', 'tooltip');
  tipEl.hidden = true;
  document.body.append(tipEl);
  return tipEl;
}

export function hideTooltip() {
  clearTimeout(timer);
  timer = undefined;
  if (current) current.removeAttribute('aria-describedby');
  current = null;
  if (tipEl) tipEl.hidden = true;
}

function show(el: HTMLElement) {
  const text = el.dataset.tip;
  if (!text || !el.isConnected) return;
  const tip = ensureEl();
  tip.replaceChildren(document.createTextNode(text));
  const keys = (el.dataset.tipKeys ?? '').split('|').filter(Boolean);
  if (keys.length) {
    const wrap = document.createElement('span');
    wrap.className = 'v2-tip-keys';
    keys.forEach((k, i) => {
      if (i) wrap.append('+');
      const kbd = document.createElement('kbd');
      kbd.textContent = k;
      wrap.append(kbd);
    });
    tip.append(wrap);
  }
  tip.hidden = false;
  const r = el.getBoundingClientRect();
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  let left = Math.round(r.left + r.width / 2 - 18);
  left = Math.max(6, Math.min(left, window.innerWidth - tw - 6));
  let top = Math.round(r.bottom + 8);
  const up = top + th > window.innerHeight - 4;
  if (up) top = Math.round(r.top - th - 8);
  tip.classList.toggle('up', up);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
  tip.style.setProperty('--arrow-x', `${Math.max(8, Math.min(tw - 16, r.left + r.width / 2 - left - 4))}px`);
  current = el;
  el.setAttribute('aria-describedby', TIP_ID);
}

function bindGlobal() {
  if (globalBound) return;
  globalBound = true;
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTooltip(); }, true);
  window.addEventListener('scroll', hideTooltip, true);
  window.addEventListener('pointerdown', hideTooltip, true);
}

/** Attach (or update) the tooltip of `el`. */
export function tooltip(el: HTMLElement, text: string, keys: string[] = []) {
  bindGlobal();
  el.dataset.tip = text;
  el.dataset.tipKeys = keys.join('|');
  el.removeAttribute('title');
  if (current === el && tipEl && !tipEl.hidden) show(el);
  if (el.dataset.tipBound) return;
  el.dataset.tipBound = '1';
  el.addEventListener('mouseenter', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => show(el), TOOLTIP_DELAY_MS);
  });
  el.addEventListener('mouseleave', () => { if (current === el || timer) hideTooltip(); });
  el.addEventListener('focus', () => {
    // Keyboard focus only (not the focus that follows a mouse click).
    if (el.matches(':focus-visible')) { clearTimeout(timer); show(el); }
  });
  el.addEventListener('blur', () => { if (current === el) hideTooltip(); });
}

/** Set a tooltip from a "Text (Keys)" string. */
export function tip(el: HTMLElement, title: string) {
  const { text, keys } = parseTitle(title);
  tooltip(el, text, keys);
}

/** Convert every native `title` under `root` into the shared tooltip. */
export function upgradeTitles(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[title]').forEach((el) => tip(el, el.getAttribute('title') ?? ''));
}
