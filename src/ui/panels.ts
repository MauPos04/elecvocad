/**
 * Collapsible, resizable side panels. Width and collapsed state persist in
 * localStorage so the layout can grow (circuits, more inspectors) without a
 * rewrite of the chrome.
 */
import { APP_ID } from '../config';
import { h } from './dom';
import { t } from './i18n';

export const PANEL_KEY = `${APP_ID}:panels`;
export const DEFAULT_LEFT = 236; // design v2 proportions
export const DEFAULT_RIGHT = 292;
export const MIN_WIDTH = 160;
export const MAX_WIDTH = 420;
export const RAIL_WIDTH = 36;

export interface PanelSideState { width: number; collapsed: boolean }
export interface PanelsState { left: PanelSideState; right: PanelSideState }

export function clampPanelWidth(w: number): number {
  if (!Number.isFinite(w)) return DEFAULT_LEFT;
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(w)));
}

export function defaultPanels(): PanelsState {
  return {
    left: { width: DEFAULT_LEFT, collapsed: false },
    right: { width: DEFAULT_RIGHT, collapsed: false },
  };
}

export function loadPanels(storage?: Pick<Storage, 'getItem'> | null): PanelsState {
  const base = defaultPanels();
  try {
    const raw = storage?.getItem(PANEL_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PanelsState>;
    if (parsed.left) {
      base.left.width = clampPanelWidth(parsed.left.width ?? DEFAULT_LEFT);
      base.left.collapsed = Boolean(parsed.left.collapsed);
    }
    if (parsed.right) {
      base.right.width = clampPanelWidth(parsed.right.width ?? DEFAULT_RIGHT);
      base.right.collapsed = Boolean(parsed.right.collapsed);
    }
  } catch { /* ignore */ }
  return base;
}

export function savePanels(state: PanelsState, storage?: Pick<Storage, 'setItem'> | null): void {
  try { storage?.setItem(PANEL_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

export function columnWidth(side: PanelSideState): number {
  return side.collapsed ? RAIL_WIDTH : side.width;
}

export function applyPanelLayout(layout: HTMLElement, state: PanelsState): void {
  layout.style.setProperty('--left-w', `${columnWidth(state.left)}px`);
  layout.style.setProperty('--right-w', `${columnWidth(state.right)}px`);
  layout.classList.toggle('left-collapsed', state.left.collapsed);
  layout.classList.toggle('right-collapsed', state.right.collapsed);
}

export interface PanelChrome {
  aside: HTMLElement;
  body: HTMLElement;
  toggle: HTMLButtonElement;
}

/** Wrap a side panel with a heading, collapse control and a keyboard-accessible resizer. */
export function mountPanel(opts: {
  side: 'left' | 'right';
  title: string;
  testId: string;
  ariaLabel: string;
  body?: HTMLElement;
  state: PanelsState;
  onChange: (next: PanelsState) => void;
}): PanelChrome {
  const { side, title, testId, ariaLabel, state, onChange } = opts;
  const body = opts.body ?? h('div', { class: 'panel-body' });
  body.classList.add('panel-body');
  const toggle = h('button', {
    class: 'panel-toggle',
    type: 'button',
    'data-testid': `${testId}-toggle`,
  }) as HTMLButtonElement;
  const head = h('div', { class: 'panel-head' },
    h('h2', { id: `${testId}-title` }, title),
    toggle);
  const resizer = h('div', {
    class: 'panel-resizer',
    role: 'separator',
    tabindex: '0',
    'aria-orientation': 'vertical',
    'data-testid': `${testId}-resizer`,
  });
  const aside = h('aside', {
    class: `panel ${side}`,
    'data-testid': testId === 'inspector' ? 'inspector-panel' : `${testId}-panel`,
    'aria-label': ariaLabel,
    'aria-labelledby': `${testId}-title`,
  }, head, body, resizer);

  const sync = () => {
    const s = state[side];
    aside.classList.toggle('is-collapsed', s.collapsed);
    const expanded = !s.collapsed;
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? t('collapsePanel') : t('expandPanel'));
    toggle.title = toggle.getAttribute('aria-label') ?? '';
    toggle.textContent = side === 'left' ? (expanded ? '«' : '»') : (expanded ? '»' : '«');
    resizer.hidden = s.collapsed;
    resizer.setAttribute('aria-label', t('resizePanel'));
    resizer.setAttribute('aria-valuemin', String(MIN_WIDTH));
    resizer.setAttribute('aria-valuemax', String(MAX_WIDTH));
    resizer.setAttribute('aria-valuenow', String(s.width));
    applyPanelLayout(aside.closest('.layout') ?? aside, state);
  };

  toggle.addEventListener('click', () => {
    state[side].collapsed = !state[side].collapsed;
    onChange(state);
    sync();
  });

  const setWidth = (w: number) => {
    state[side].width = clampPanelWidth(w);
    state[side].collapsed = false;
    onChange(state);
    sync();
  };

  resizer.addEventListener('keydown', (e) => {
    const ev = e as KeyboardEvent;
    const step = ev.shiftKey ? 24 : 8;
    const dir = side === 'left' ? 1 : -1;
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); setWidth(state[side].width - step * dir); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); setWidth(state[side].width + step * dir); }
    else if (ev.key === 'Home') { ev.preventDefault(); setWidth(MIN_WIDTH); }
    else if (ev.key === 'End') { ev.preventDefault(); setWidth(MAX_WIDTH); }
  });

  let drag: { startX: number; startW: number } | null = null;
  resizer.addEventListener('pointerdown', (e) => {
    const ev = e as PointerEvent;
    ev.preventDefault();
    resizer.setPointerCapture(ev.pointerId);
    drag = { startX: ev.clientX, startW: state[side].width };
  });
  resizer.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const ev = e as PointerEvent;
    const delta = ev.clientX - drag.startX;
    setWidth(drag.startW + (side === 'left' ? delta : -delta));
  });
  const endDrag = () => { drag = null; };
  resizer.addEventListener('pointerup', endDrag);
  resizer.addEventListener('pointercancel', endDrag);

  sync();
  return { aside, body, toggle };
}
