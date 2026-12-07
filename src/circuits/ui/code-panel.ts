/** Code editor (CodeMirror 6, MIT) with error-line highlight. */
import { basicSetup, EditorView } from 'codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';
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

export class CodeEditor {
  readonly view: EditorView;
  private silent = false;
  constructor(parent: HTMLElement, onChange: (text: string) => void, label: string) {
    this.view = new EditorView({
      parent,
      state: EditorState.create({
        doc: '',
        extensions: [basicSetup, highlight, cpp(), errField, EditorView.contentAttributes.of({ 'aria-label': label, 'data-testid': 'code-editor' }),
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
  setReadOnly(ro: boolean) { this.view.contentDOM.setAttribute('contenteditable', String(!ro)); }
}
