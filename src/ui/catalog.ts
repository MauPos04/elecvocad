/**
 * Shape catalogue (design v2): left-panel tabs (Básicas · Texto · Conectores ·
 * Circuitos · Mis piezas) with search inside the tab, and the expanded drawer
 * (6-column grid, sections, ★ favourites, «más usadas», info pop-over,
 * ⇧+clic = place as hole). Opened with the button or «/», closed with Esc.
 */
import { SHAPE_DEFAULTS } from '../core/ops';
import type { PieceRecord } from '../core/pieces';
import type { PrimitiveType } from '../core/types';
import {
  CATALOG_ITEMS, CATALOG_TABS, filterItems, loadCatalogPrefs, recordUse, saveCatalogPrefs, sortItems, toggleFavorite,
  type CatalogItem, type CatalogPrefs, type CatalogTab,
} from './catalog-state';
import { h } from './dom';
import { EXAMPLES_3D } from '../core/examples3d';
import { getLang, quote, shapeName, t } from './i18n';
import { icon } from './icons';
import { catalogObject, thumbs } from './thumbs';
import { tooltip } from './tooltip';

export interface CatalogHost {
  /** Start placing (mouse) or add at the centre (keyboard). */
  useItem(item: CatalogItem, opts: { hole: boolean; keyboard: boolean }): void;
  /** Called on dragstart so a drop keeps the preset params / hole flag. */
  dragItem(item: CatalogItem, hole: boolean): void;
  iconFor(type: PrimitiveType): Element;
  pieces(): PieceRecord[];
  insertPiece(id: string): void;
  /** Insert one of the built-in 3D examples (src/core/examples3d.ts). */
  insertExample(id: string): void;
  deletePiece(id: string): void;
  /** Save the current selection; returns false when nothing is selected. */
  savePiece(name: string): Promise<boolean>;
  selectionName(): string | null;
  toast(msg: string): void;
  thumbsUnavailable(): void;
}

const storage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);
const TAB_LABEL: Record<CatalogTab, () => string> = {
  basicas: () => t('tabBasic'), texto: () => t('tabText'), conectores: () => t('tabConnectors'), circuitos: () => t('tabCircuits'), piezas: () => t('tabPieces'),
};

export function itemName(i: CatalogItem): string { return i.name ?? shapeName(i.type); }

export class Catalog {
  prefs: CatalogPrefs = loadCatalogPrefs(storage());
  readonly panelBody: HTMLElement;
  private search!: HTMLInputElement;
  private list!: HTMLElement;
  private empty!: HTMLElement;
  private meta!: HTMLElement;
  private tabsEl!: HTMLElement;
  private drawer: HTMLElement | null = null;
  private scrim: HTMLElement | null = null;
  private drawerSearch: HTMLInputElement | null = null;
  private drawerTab: CatalogTab | 'todo' = 'todo';
  private returnFocus: HTMLElement | null = null;
  private pop: HTMLElement | null = null;
  private popTimer: number | undefined;
  private saving = false;

  constructor(private host: CatalogHost) {
    this.panelBody = this.buildPanel();
  }

  private persist() { saveCatalogPrefs(storage(), this.prefs); }

  noteUse(id: string) { this.prefs = recordUse(this.prefs, id); this.persist(); }

  // ---------- thumbnails ----------
  private thumbFor(item: CatalogItem, holder: HTMLElement) {
    const fallback = this.host.iconFor(item.type);
    if (thumbs.failed) { holder.replaceChildren(fallback); return; }
    holder.classList.add('loading');
    holder.replaceChildren(fallback);
    thumbs.request(`item:${item.id}:${item.params?.text ?? ''}`, () => [catalogObject(item.type, item.params)], (url) => {
      holder.classList.remove('loading');
      if (url) holder.replaceChildren(h('img', { src: url, alt: '', width: 64, height: 64, draggable: 'false' }));
      else if (thumbs.failed) this.host.thumbsUnavailable();
    });
  }

  private card(item: CatalogItem, variant: 'panel' | 'drawer'): HTMLElement {
    const name = itemName(item);
    const thumb = h('span', { class: 'thumb', 'aria-hidden': 'true' });
    const b = h('button', {
      class: variant === 'panel' ? 'shape' : 'shape v2-card', draggable: 'true', role: 'listitem',
      'data-testid': variant === 'panel' ? `shape-${item.id}` : `drawer-shape-${item.id}`, 'aria-label': `${t('add')}: ${name}`,
    }, thumb, h('span', { class: 'shape-name' }, name));
    this.thumbFor(item, thumb);
    if (variant === 'panel') tooltip(b, name); // the drawer has its own info pop-over
    b.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData('application/x-shape', item.type);
      e.dataTransfer?.setData('text/plain', item.type);
      this.host.dragItem(item, e.shiftKey);
    });
    b.addEventListener('click', (e) => {
      const me = e as MouseEvent;
      this.host.useItem(item, { hole: me.shiftKey, keyboard: me.detail === 0 });
      if (variant === 'drawer') this.closeDrawer(me.detail !== 0);
    });
    if (variant === 'drawer') {
      const fav = this.prefs.fav.includes(item.id);
      const star = h('span', {
        class: `star${fav ? ' on' : ''}`, role: 'button', tabindex: 0, 'data-testid': `fav-${item.id}`,
        'aria-pressed': String(fav), 'aria-label': `${fav ? t('removeFav') : t('addFav')}: ${name}`,
      }, fav ? '★' : '☆');
      const toggle = (e: Event) => {
        e.stopPropagation(); e.preventDefault();
        this.prefs = toggleFavorite(this.prefs, item.id); this.persist(); this.fillDrawer();
        (this.drawer?.querySelector(`[data-testid="fav-${item.id}"]`) as HTMLElement | null)?.focus();
      };
      star.addEventListener('click', toggle);
      star.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') toggle(e); });
      b.append(star);
      b.addEventListener('mouseenter', () => this.schedulePop(item, b));
      b.addEventListener('focus', () => this.schedulePop(item, b, 0));
      b.addEventListener('mouseleave', () => this.hidePop());
      b.addEventListener('blur', () => this.hidePop());
    }
    return b;
  }

  // ---------- left panel ----------
  private buildPanel(): HTMLElement {
    this.tabsEl = h('div', { class: 'v2-tabs', role: 'tablist', 'aria-label': t('shapes'), 'data-testid': 'catalog-tabs' });
    for (const tab of CATALOG_TABS) {
      const b = h('button', {
        class: 'v2-tab', role: 'tab', id: `cat-tab-${tab}`, 'data-testid': `tab-${tab}`, 'aria-controls': 'cat-tabpanel',
        'aria-selected': String(this.prefs.tab === tab), tabindex: this.prefs.tab === tab ? 0 : -1,
      }, TAB_LABEL[tab]());
      b.addEventListener('click', () => this.setTab(tab));
      b.addEventListener('keydown', (e) => {
        const i = CATALOG_TABS.indexOf(tab);
        const next = e.key === 'ArrowRight' ? CATALOG_TABS[(i + 1) % CATALOG_TABS.length] : e.key === 'ArrowLeft' ? CATALOG_TABS[(i + CATALOG_TABS.length - 1) % CATALOG_TABS.length] : null;
        if (next) { e.preventDefault(); this.setTab(next); (this.tabsEl.querySelector(`#cat-tab-${next}`) as HTMLElement).focus(); }
      });
      this.tabsEl.append(b);
    }
    this.search = h('input', { type: 'search', class: 'search', placeholder: t('search'), 'aria-label': t('search'), 'data-testid': 'shape-search' });
    this.search.addEventListener('input', () => this.fill());
    this.list = h('div', { class: 'shape-list', role: 'list' });
    const clear = h('button', { class: 'link', 'data-testid': 'shape-clear', onclick: () => { this.search.value = ''; this.fill(); this.search.focus(); } }, t('clearSearch'));
    this.empty = h('div', { class: 'v2-noresults', hidden: true, 'data-testid': 'shape-empty' }, h('span', { class: 'msg' }), clear);
    const openAll = h('button', { class: 'link', 'data-testid': 'catalog-open', onclick: (e: Event) => this.openDrawer(e.currentTarget as HTMLElement) }, t('catalogAll'));
    tooltip(openAll, t('catalogAll'), ['/']);
    this.meta = h('span', { 'data-testid': 'catalog-count' });
    const body = h('div', { class: 'catalog' }, this.tabsEl,
      h('div', { id: 'cat-tabpanel', role: 'tabpanel', 'aria-labelledby': `cat-tab-${this.prefs.tab}`, class: 'cat-panel' },
        h('label', { class: 'search-wrap' }, this.search), h('div', { class: 'v2-catmeta' }, this.meta, openAll), this.list, this.empty));
    this.fill();
    return body;
  }

  setTab(tab: CatalogTab) {
    this.prefs = { ...this.prefs, tab };
    this.persist();
    this.tabsEl.querySelectorAll<HTMLElement>('[role=tab]').forEach((b) => {
      const on = b.id === `cat-tab-${tab}`;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    this.panelBody.querySelector('#cat-tabpanel')?.setAttribute('aria-labelledby', `cat-tab-${tab}`);
    this.fill();
  }

  /** Re-render the active tab (also used after pieces change or a theme change). */
  fill() {
    const tab = this.prefs.tab;
    const q = this.search.value;
    this.list.replaceChildren();
    this.list.className = 'shape-list';
    (this.search.parentElement ?? this.search).hidden = tab === 'conectores' || tab === 'circuitos';
    let count = 0;
    if (tab === 'piezas') {
      this.list.classList.add('pieces');
      const items = this.host.pieces().filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()));
      this.list.append(this.saveCard());
      for (const p of items) this.list.append(this.pieceCard(p));
      count = items.length;
      this.showEmpty(q.trim() !== '' && items.length === 0, q);
    } else if (tab === 'circuitos') {
      this.list.classList.add('placeholder');
      this.list.append(this.circuitsCard());
      this.showEmpty(false, q);
    } else if (tab === 'conectores') {
      this.list.classList.add('placeholder');
      this.list.append(h('div', { class: 'v2-empty soon', 'data-testid': 'tab-conectores-soon' }, t('connectorsSoon')));
      this.showEmpty(false, q);
    } else {
      const items = filterItems(CATALOG_ITEMS.filter((i) => i.tab === tab), q, itemName);
      for (const it of items) this.list.append(this.card(it, 'panel'));
      count = items.length;
      this.showEmpty(items.length === 0, q);
      if (tab === 'basicas' && !q.trim()) this.list.append(this.examplesCard());
    }
    this.meta.textContent = tab === 'conectores' || tab === 'circuitos' ? '' : `${count} ${tab === 'piezas' ? t('piecesWord') : t('shapesCount')}`;
  }

  /** Entry point to Circuit mode (the workspace lives in src/circuits and listens for this window event). */
  private circuitsCard(): HTMLElement {
    const open = (example?: string) => window.dispatchEvent(new CustomEvent('elecvocad:open-circuits', { detail: { example } }));
    const mk = (label: string, example: string) => {
      const b = h('button', { type: 'button', class: 'v2-btn-link', 'data-testid': `circuits-example-${example}` }, label) as HTMLButtonElement;
      b.addEventListener('click', () => open(example));
      return b;
    };
    const go = h('button', { type: 'button', class: 'v2-btn-primary', 'data-testid': 'circuits-open' }, t('circuitsOpen')) as HTMLButtonElement;
    go.addEventListener('click', () => open());
    return h('div', { class: 'v2-empty circuits-entry', 'data-testid': 'tab-circuitos-entry' },
      h('div', { class: 'circuits-intro' }, t('circuitsIntro')),
      go,
      h('div', { class: 'circuits-ex-title' }, t('circuitsExamples')),
      h('div', { class: 'circuits-ex' }, mk(t('circuitsExLed'), 'led'), mk(t('circuitsExBlink'), 'blink'), mk(t('circuitsExTraffic'), 'traffic')));
  }

  /** Built-in 3D examples under the basic shapes: each inserts a small editable scene. */
  private examplesCard(): HTMLElement {
    const lang = getLang() === 'en' ? 'en' : 'es';
    const links = EXAMPLES_3D.map((ex) => {
      const b = h('button', { type: 'button', class: 'v2-btn-link', 'data-testid': `example3d-${ex.id}` }, ex.name[lang]) as HTMLButtonElement;
      b.addEventListener('click', () => this.host.insertExample(ex.id));
      return b;
    });
    return h('div', { class: 'v2-empty circuits-entry examples-3d', 'data-testid': 'examples-3d' },
      h('div', { class: 'circuits-ex-title' }, t('examples3d')),
      h('div', { class: 'circuits-ex' }, ...links));
  }

  private showEmpty(on: boolean, q: string) {
    this.empty.hidden = !on;
    (this.empty.querySelector('.msg') as HTMLElement).textContent = `${t('noResultsFor')} ${quote(q.trim())}`;
  }

  private saveCard(): HTMLElement {
    const card = h('div', { class: 'v2-empty piece-save', 'data-testid': 'piece-save-card' });
    const render = () => {
      card.replaceChildren();
      if (!this.saving) {
        const b = h('button', { class: 'link', 'data-testid': 'piece-save' }, `＋ ${t('savePiece')}`);
        b.addEventListener('click', () => {
          if (!this.host.selectionName()) { this.host.toast(t('selectToSave')); return; }
          this.saving = true; render();
          (card.querySelector('input') as HTMLInputElement | null)?.focus();
        });
        card.append(b);
        return;
      }
      const name = h('input', { 'data-testid': 'piece-name', 'aria-label': t('pieceName'), value: this.host.selectionName() ?? t('piece'), maxlength: 60 });
      const ok = h('button', { class: 'primary', 'data-testid': 'piece-save-confirm' }, t('save'));
      const cancel = h('button', { class: 'link', 'data-testid': 'piece-save-cancel' }, t('cancel'));
      const submit = async () => {
        const saved = await this.host.savePiece(name.value);
        this.saving = false;
        if (saved) this.host.toast(t('pieceSaved'));
        this.fill();
      };
      ok.addEventListener('click', () => void submit());
      cancel.addEventListener('click', () => { this.saving = false; render(); });
      name.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); void submit(); }
        if (e.key === 'Escape') { e.stopPropagation(); this.saving = false; render(); }
      });
      card.append(h('label', { class: 'piece-form' }, h('span', {}, t('pieceName')), name), h('div', { class: 'row' }, ok, cancel));
    };
    render();
    return card;
  }

  private pieceCard(p: PieceRecord): HTMLElement {
    const thumb = h('span', { class: 'thumb', 'aria-hidden': 'true' });
    if (p.thumb) thumb.append(h('img', { src: p.thumb, alt: '', width: 64, height: 64, draggable: 'false' }));
    else thumb.append(icon('layers', 26));
    const dims = p.size.map((v) => String(Math.round(v * 10) / 10)).join(' × ');
    const b = h('button', { class: 'shape piece', role: 'listitem', 'data-testid': 'piece-item', 'data-piece': p.id, 'aria-label': `${t('add')}: ${p.name} (${dims} mm)` },
      thumb, h('span', { class: 'shape-name' }, p.name));
    tooltip(b, `${p.name} · ${dims} mm`);
    b.addEventListener('click', () => this.host.insertPiece(p.id));
    const del = h('span', { class: 'piece-del', role: 'button', tabindex: 0, 'data-testid': 'piece-delete', 'aria-label': `${t('deletePiece')}: ${p.name}` }, '×');
    const doDel = (e: Event) => { e.stopPropagation(); e.preventDefault(); if (window.confirm(`${t('confirmDeletePiece')} ${quote(p.name)}?`)) this.host.deletePiece(p.id); };
    del.addEventListener('click', doDel);
    del.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') doDel(e); });
    b.append(del);
    return b;
  }

  // ---------- drawer ----------
  get drawerOpen() { return !!this.drawer; }

  toggleDrawer(from?: HTMLElement) { if (this.drawer) this.closeDrawer(); else this.openDrawer(from); }

  openDrawer(from?: HTMLElement) {
    if (this.drawer) return;
    this.returnFocus = from ?? (document.activeElement as HTMLElement | null);
    this.scrim = h('div', { class: 'v2-scrim', 'data-testid': 'catalog-scrim', onclick: () => this.closeDrawer() });
    const tabs = h('div', { class: 'v2-tabs', role: 'tablist', 'aria-label': t('catalogTitle') });
    const drawerTabs: (CatalogTab | 'todo')[] = ['todo', 'basicas', 'texto', 'piezas'];
    for (const tab of drawerTabs) {
      const n = tab === 'todo' ? CATALOG_ITEMS.length : tab === 'piezas' ? this.host.pieces().length : CATALOG_ITEMS.filter((i) => i.tab === tab).length;
      const b = h('button', { class: 'v2-tab', role: 'tab', 'data-testid': `drawer-tab-${tab}`, 'aria-selected': String(this.drawerTab === tab) },
        tab === 'todo' ? t('all') : TAB_LABEL[tab](), h('span', { class: 'n' }, String(n)));
      b.addEventListener('click', () => {
        this.drawerTab = tab;
        tabs.querySelectorAll('[role=tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
        this.fillDrawer();
      });
      tabs.append(b);
    }
    this.drawerSearch = h('input', { type: 'search', class: 'search', placeholder: t('search'), 'aria-label': t('search'), 'data-testid': 'drawer-search' });
    this.drawerSearch.addEventListener('input', () => this.fillDrawer());
    const sort = h('select', { 'data-testid': 'drawer-sort', 'aria-label': t('sortLabel') },
      h('option', { value: 'default' }, t('sortDefault')), h('option', { value: 'used' }, t('sortUsed'))) as HTMLSelectElement;
    sort.value = this.prefs.sort;
    sort.addEventListener('change', () => { this.prefs = { ...this.prefs, sort: sort.value === 'used' ? 'used' : 'default' }; this.persist(); this.fillDrawer(); });
    const close = h('button', { class: 'v2-iconbtn', 'data-testid': 'drawer-close', 'aria-label': t('close'), onclick: () => this.closeDrawer() }, icon('close', 16));
    tooltip(close, t('close'), ['Esc']);
    this.drawer = h('aside', { class: 'v2-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('catalogTitle'), 'data-testid': 'catalog-drawer' },
      h('header', {}, h('h2', {}, t('catalogTitle')), h('div', { class: 'grow' }), close),
      tabs,
      h('div', { class: 'v2-tools' }, h('label', { class: 'search-wrap' }, this.drawerSearch), sort),
      h('div', { class: 'v2-scroll', 'data-testid': 'drawer-scroll' }),
      h('footer', { class: 'v2-drawer-foot' }, h('kbd', {}, '⇧'), '+', t('clickWord'), ` ${t('holeHint')} · `, h('kbd', {}, 'Esc'), ` ${t('close').toLowerCase()}`));
    this.drawer.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeDrawer(); }
      if (e.key === 'Tab') {
        // Keep focus inside the dialog.
        const f = [...this.drawer!.querySelectorAll<HTMLElement>('button, input, select, [tabindex="0"]')].filter((x) => !x.hasAttribute('disabled') && x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    document.body.append(this.scrim, this.drawer);
    this.fillDrawer();
    this.drawerSearch.focus();
  }

  closeDrawer(restoreFocus = true) {
    this.hidePop();
    this.drawer?.remove();
    this.scrim?.remove();
    this.drawer = null;
    this.scrim = null;
    if (restoreFocus) this.returnFocus?.focus?.();
  }

  private fillDrawer() {
    if (!this.drawer) return;
    const scroll = this.drawer.querySelector('.v2-scroll') as HTMLElement;
    scroll.replaceChildren();
    const q = this.drawerSearch?.value ?? '';
    const section = (title: string, sub: string, items: HTMLElement[], tid: string) => {
      if (!items.length) return;
      scroll.append(h('div', { class: 'v2-sect', 'data-testid': `drawer-sect-${tid}` }, title, h('span', { class: 'muted' }, sub)), h('div', { class: 'v2-grid', role: 'list' }, ...items));
    };
    const pick = (tab: CatalogTab) => sortItems(filterItems(CATALOG_ITEMS.filter((i) => i.tab === tab), q, itemName), this.prefs);
    const showTab = (tab: CatalogTab) => this.drawerTab === 'todo' || this.drawerTab === tab;
    let total = 0;
    if (this.drawerTab === 'todo' && this.prefs.fav.length) {
      const favs = sortItems(filterItems(CATALOG_ITEMS.filter((i) => this.prefs.fav.includes(i.id)), q, itemName), this.prefs);
      section(`★ ${t('favorites')}`, String(favs.length), favs.map((i) => this.card(i, 'drawer')), 'fav');
    }
    if (showTab('basicas')) { const it = pick('basicas'); total += it.length; section(t('tabBasic'), String(it.length), it.map((i) => this.card(i, 'drawer')), 'basicas'); }
    if (showTab('texto')) { const it = pick('texto'); total += it.length; section(t('tabText'), String(it.length), it.map((i) => this.card(i, 'drawer')), 'texto'); }
    if (showTab('piezas')) {
      const ps = this.host.pieces().filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()));
      total += ps.length;
      const cards = ps.map((p) => { const c = this.pieceCard(p); c.classList.add('v2-card'); c.addEventListener('click', () => this.closeDrawer(false)); return c; });
      if (this.drawerTab === 'piezas' && !cards.length && !q.trim()) scroll.append(h('div', { class: 'v2-empty' }, t('piecesEmpty')));
      section(t('tabPieces'), String(ps.length), cards, 'piezas');
    }
    if (total === 0 && q.trim()) {
      const clear = h('button', { class: 'link', onclick: () => { if (this.drawerSearch) { this.drawerSearch.value = ''; this.fillDrawer(); this.drawerSearch.focus(); } } }, t('clearSearch'));
      scroll.append(h('div', { class: 'v2-noresults', 'data-testid': 'drawer-empty' }, h('span', {}, `${t('noResultsFor')} ${quote(q.trim())}`), clear));
    }
  }

  private schedulePop(item: CatalogItem, anchor: HTMLElement, delay = 350) {
    clearTimeout(this.popTimer);
    this.popTimer = window.setTimeout(() => this.showPop(item, anchor), delay);
  }

  private showPop(item: CatalogItem, anchor: HTMLElement) {
    this.hidePop();
    if (!this.drawer || !anchor.isConnected) return;
    const d = SHAPE_DEFAULTS[item.type];
    const params = { ...d.params, ...item.params };
    const rows: [string, string][] = [[t('initialSize'), `${d.scale.join(' × ')} mm`]];
    if (params.segments) rows.push([t('sides'), String(params.segments)]);
    if (params.ratio !== undefined) rows.push([t('ratio'), String(params.ratio)]);
    if (params.sides !== undefined) rows.push([item.type === 'gear' ? t('teeth') : t('points'), String(params.sides)]);
    if (params.text) rows.push([t('text'), params.text]);
    const used = this.prefs.used[item.id] ?? 0;
    if (used) rows.push([t('timesUsed'), String(used)]);
    this.pop = h('div', { class: 'v2-pop', role: 'note', 'data-testid': 'catalog-pop' },
      h('h4', {}, itemName(item)),
      h('dl', {}, ...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', { class: 'hint2' }, h('kbd', {}, '⇧'), '+', t('clickWord'), ` ${t('holeHint')}`));
    document.body.append(this.pop);
    const r = anchor.getBoundingClientRect();
    const pw = this.pop.offsetWidth;
    const ph = this.pop.offsetHeight;
    let left = r.right + 8;
    if (left + pw > window.innerWidth - 8) left = r.left - pw - 8;
    const top = Math.max(8, Math.min(r.top, window.innerHeight - ph - 8));
    this.pop.style.left = `${Math.max(8, left)}px`;
    this.pop.style.top = `${top}px`;
  }

  private hidePop() { clearTimeout(this.popTimer); this.pop?.remove(); this.pop = null; }
}
