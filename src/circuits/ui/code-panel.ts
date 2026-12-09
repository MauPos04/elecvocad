/** Code editor (CodeMirror 6, MIT) with error-line highlight, breakpoints in the gutter and the debugger's current line. */
import { basicSetup, EditorView } from 'codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { EditorState, RangeSet, StateEffect, StateField } from '@codemirror/state';
import { Decoration, gutter, GutterMarker, type DecorationSet } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

/** Syntax colours come from theme variables (AA on the editor background in light and night). */
const highlight = syntaxHighlighting(HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.modifier], color: 'var(--cx-primary)', fontWeight: '600' },
  { tag: [t.number, t.bool, t.atom, t.null], color: 'var(--cx-info)' },
  { tag: [t.string, t.character], color: 'var(--cx-success)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--cx-text-muted)', fontStyle: 'italic' },
  { tag: [t.typeName, t.className, t.namespace], color: 'var(--cx-secondary)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--cx-text)', fontWeight: '600' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--cx-warn)' },
  { tag: [t.operator, t.punctuation], color: 'var(--cx-text-muted)' },
]));

const setErr = StateEffect.define<number | null>();
const errField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setErr)) {
      if (e.value === null || e.value < 1 || e.value > tr.state.doc.lines) deco = Decoration.none;
      else deco = Decoration.set([Decoration.line({ class: 'cx-err-line' }).range(tr.state.doc.line(e.value).from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** Breakpoint mark in the gutter; `cond` is its condition ('' = always). Marks move with the text when lines are edited. */
class BpMarker extends GutterMarker {
  constructor(readonly cond: string) { super(); }
  eq(o: BpMarker) { return o.cond === this.cond; }
  toDOM() {
    const el = document.createElement('span');
    el.className = this.cond ? 'cx-bp cond' : 'cx-bp';
    el.textContent = '●';
    if (this.cond) el.title = this.cond;
    return el;
  }
}
const setBps = StateEffect.define<{ line: number; cond: string }[]>();
const toggleBp = StateEffect.define<number>();
const bpField = StateField.define<RangeSet<BpMarker>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    set = set.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setBps)) {
        const doc = tr.state.doc;
        const list = e.value.filter((b) => b.line >= 1 && b.line <= doc.lines).sort((a, b) => a.line - b.line);
        set = RangeSet.of(list.map((b) => new BpMarker(b.cond).range(doc.line(b.line).from)));
      } else if (e.is(toggleBp)) {
        let had = false;
        set.between(e.value, e.value, () => { had = true; });
        set = had ? set.update({ filter: (from) => from !== e.value }) : set.update({ add: [new BpMarker('').range(e.value)] });
      }
    }
    return set;
  },
});
const setDbg = StateEffect.define<number | null>();
const dbgField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setDbg)) {
      if (e.value === null || e.value < 1 || e.value > tr.state.doc.lines) deco = Decoration.none;
      else deco = Decoration.set([Decoration.line({ class: 'cx-dbg-line' }).range(tr.state.doc.line(e.value).from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export class CodeEditor {
  readonly view: EditorView;
  private silent = false;
  /** Called when the user adds or removes a breakpoint in the gutter. */
  onBreakpoints: ((list: { line: number; cond: string }[]) => void) | null = null;
  constructor(parent: HTMLElement, onChange: (text: string) => void, label: string) {
    const bpGutter = gutter({
      class: 'cx-bp-gutter',
      markers: (v) => v.state.field(bpField),
      initialSpacer: () => new BpMarker(''),
      domEventHandlers: {
        mousedown: (view, line) => { view.dispatch({ effects: toggleBp.of(line.from) }); this.onBreakpoints?.(this.breakpoints()); return true; },
      },
    });
    this.view = new EditorView({
      parent,
      state: EditorState.create({
        doc: '',
        extensions: [bpField, bpGutter, basicSetup, highlight, cpp(), errField, dbgField, EditorView.contentAttributes.of({ 'aria-label': label, 'data-testid': 'code-editor' }),
          EditorView.updateListener.of((u) => { if (u.docChanged && !this.silent) onChange(u.state.doc.toString()); })],
      }),
    });
  }
  get text() { return this.view.state.doc.toString(); }
  setText(t: string) {
    if (t === this.text) return;
    this.silent = true;
    this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: t } });
    this.silent = false;
  }
  markError(line: number | null) {
    this.view.dispatch({ effects: setErr.of(line) });
    if (line && line <= this.view.state.doc.lines) {
      const l = this.view.state.doc.line(line);
      this.view.dispatch({ selection: { anchor: l.from }, scrollIntoView: true });
    }
  }
  focusLine(line: number) { this.markError(line); this.view.focus(); }
  /** Breakpoints in line order (1-based lines). */
  breakpoints(): { line: number; cond: string }[] {
    const out: { line: number; cond: string }[] = [];
    const doc = this.view.state.doc;
    this.view.state.field(bpField).between(0, doc.length, (from, _to, m) => { out.push({ line: doc.lineAt(from).number, cond: m.cond }); });
    return out;
  }
  setBreakpoints(list: { line: number; cond: string }[]) { this.view.dispatch({ effects: setBps.of(list) }); }
  /** Line where the debugger stopped (null clears it). */
  markDebugLine(line: number | null) {
    this.view.dispatch({ effects: setDbg.of(line) });
    if (line && line <= this.view.state.doc.lines) this.view.dispatch({ effects: EditorView.scrollIntoView(this.view.state.doc.line(line).from, { y: 'center' }) });
  }
  setReadOnly(ro: boolean) { this.view.contentDOM.setAttribute('contenteditable', String(!ro)); }
}
