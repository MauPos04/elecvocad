/** Mounts the circuit workspace next to the 3D editor, with a [Diseño 3D | Circuito] switch. */
import { TEST_HOOKS } from '../config';
import './circuits.css';
import { notifyProjectExtensionChange, registerProjectExtension } from '../core/serialize';
import { getLang } from '../ui/i18n';
import { brandLogoSrc } from '../brand';
import { currentSchemePref, onThemeChange, resolvedScheme, setScheme, type SchemePreference } from '../theme';
import { upgradeTitles } from '../ui/tooltip';
import { cssVars } from './colors';
import { ct } from './i18n';
import { emptyCircuit, validateCircuit } from './model';
import { CircuitStore } from './store';
import { CircuitWorkspace } from './ui/workspace';

const MODE_KEY = 'elecvocad:mode';
type Mode = '3d' | 'circuit';

export function mountCircuits(): void {
  const store = new CircuitStore();
  let loading = false;
  registerProjectExtension({
    key: 'circuit',
    save: () => (store.doc.parts.length || store.doc.wires.length ? store.doc : undefined),
    load: (data) => {
      const doc = data === undefined ? emptyCircuit() : validateCircuit(data);
      ws?.stopSim();
      loading = true;
      store.load(doc);
      loading = false;
    },
  });
  store.subscribe((why) => { if (why === 'doc' && !loading) notifyProjectExtensionChange(); });

  const applyVars = () => { for (const [k, v] of Object.entries(cssVars())) document.documentElement.style.setProperty(k, v); };
  applyVars();
  onThemeChange(() => {
    applyVars();
    ws?.refreshTheme();
    const logo = document.querySelector<HTMLImageElement>('[data-testid=cx-brand-logo]');
    if (logo) logo.src = brandLogoSrc(resolvedScheme());
  });
  let mode: Mode = 'circuit';
  try { mode = localStorage.getItem(MODE_KEY) === '3d' ? '3d' : localStorage.getItem(MODE_KEY) === 'circuit' ? 'circuit' : '3d'; } catch { mode = '3d'; }

  const bar = document.createElement('nav');
  bar.className = 'cx-modebar';
  bar.dataset.testid = 'mode-bar';
  let ws: CircuitWorkspace | null = null;

  const renderBar = () => {
    bar.replaceChildren();
    bar.setAttribute('aria-label', ct('modeSwitch'));
    const group = document.createElement('div');
    group.className = 'cx-seg';
    group.setAttribute('role', 'tablist');
    for (const [m, label] of [['3d', ct('mode3d')], ['circuit', ct('modeCircuit')]] as const) {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.testid = `mode-${m}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(mode === m));
      b.className = mode === m ? 'on' : '';
      b.onclick = () => setMode(m);
      group.append(b);
    }
    bar.append(group);
    if (mode === 'circuit') {
      // The 3D header (with the wordmark) is hidden in this mode: show the brand here too.
      const logo = document.createElement('img');
      logo.className = 'cx-brand';
      logo.dataset.testid = 'cx-brand-logo';
      logo.alt = 'Elecvocad';
      logo.src = brandLogoSrc(resolvedScheme());
      bar.prepend(logo);
      // Mirror the 3D editor's language selector so the language can be changed from here too.
      const sel = document.createElement('select');
      sel.dataset.testid = 'cx-lang';
      sel.setAttribute('aria-label', 'Idioma / Language');
      for (const [v, l] of [['es', 'Español'], ['en', 'English']]) { const o = document.createElement('option'); o.value = v; o.textContent = l; o.selected = getLang() === v; sel.append(o); }
      sel.onchange = () => {
        const appSel = document.querySelector<HTMLSelectElement>('[data-testid=lang-select]');
        if (appSel) { appSel.value = sel.value; appSel.dispatchEvent(new Event('change', { bubbles: true })); }
      };
      bar.append(sel);
      // Same Claro · Noche · Sistema control as the 3D status bar (that bar is hidden in this mode).
      const seg = document.createElement('div');
      seg.className = 'v2-seg cx-scheme';
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', ct('schemeLabel'));
      seg.dataset.testid = 'cx-scheme-seg';
      const prefs: [SchemePreference, string][] = [['light', ct('schemeLight')], ['dark', ct('schemeNight')], ['system', ct('schemeSystem')]];
      const btns = prefs.map(([pref, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.dataset.testid = `cx-scheme-${pref}`;
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(currentSchemePref() === pref));
        b.className = currentSchemePref() === pref ? 'on' : '';
        b.onclick = () => {
          setScheme(pref, true);
          btns.forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
        };
        return b;
      });
      seg.append(...btns);
      bar.append(seg);
    }
  };

  const build = () => {
    const wasOpen = ws?.isVisible ?? false;
    ws?.dispose();
    ws = new CircuitWorkspace(store);
    document.body.append(ws.el);
    upgradeTitles(ws.el);
    ws.setVisible(mode === 'circuit' || wasOpen);
  };

  const setMode = (m: Mode) => {
    if (m === mode && ws) return;
    if (m === '3d') ws?.stopSim();
    mode = m;
    try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode */ }
    document.body.classList.toggle('mode-circuit', m === 'circuit');
    ws?.setVisible(m === 'circuit');
    renderBar();
    if (m === '3d') window.dispatchEvent(new Event('resize'));
  };

  // Entry point from the 3D catalogue («Circuitos» tab): switch mode and optionally insert an example.
  window.addEventListener('elecvocad:open-circuits', (e) => {
    setMode('circuit');
    const ex = (e as CustomEvent<{ example?: string }>).detail?.example;
    if (ex && ws) { ws.insertExample(ex); ws.fit(); }
  });

  // In circuit mode no key reaches the 3D editor's window listener (registered later, so this runs first).
  window.addEventListener('keydown', (e) => { if (mode === 'circuit') e.stopImmediatePropagation(); });

  const start = () => {
    document.body.classList.add('with-modebar');
    document.body.classList.toggle('mode-circuit', mode === 'circuit');
    document.body.prepend(bar);
    renderBar();
    build();
    ws!.setVisible(mode === 'circuit');
    // Follow the 3D editor's language (it sets <html lang> when it re-renders).
    let lang = getLang();
    new MutationObserver(() => {
      if (getLang() === lang) return;
      lang = getLang();
      renderBar();
      build();
      ws!.setVisible(mode === 'circuit');
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    if (TEST_HOOKS) (window as unknown as { __elecvocadCircuits: unknown }).__elecvocadCircuits = {
      store,
      get ws() { return ws; },
      toScreen: (x: number, y: number) => ws!.toScreen(x, y),
      engine: () => ws!.engine,
      setMode,
      get mode() { return mode; },
    };
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
}
