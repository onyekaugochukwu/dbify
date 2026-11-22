// Editor support for SQL functions, driven by the engine's own catalog:
//   - autocomplete with argument lists and descriptions
//   - hover help
//   - argument hints while typing inside f( … )
//   - function-call colouring
import { EditorView, Decoration, ViewPlugin, MatchDecorator, hoverTooltip, showTooltip, type Tooltip, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { StateField, type EditorState, type Extension } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import type { Completion, CompletionContext } from '@codemirror/autocomplete';
import type { FnInfo } from '../engines/types';
import { splitArgs } from '../lib/functions/catalog';

const KIND_LABEL = { scalar: 'function', aggregate: 'aggregate function', window: 'window function' } as const;

function inStringOrComment(state: EditorState, pos: number): boolean {
  const node = syntaxTree(state).resolveInner(pos, -1);
  return /String|Comment|QuotedIdentifier/i.test(node.name);
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Signature line: NAME(arg1, arg2) → ret, with one argument optionally highlighted. */
function signatureLine(f: FnInfo, sig: FnInfo['signatures'][number], upper: boolean, active = -1): HTMLElement {
  const line = el('div', 'cm-fn-sig');
  line.append(el('span', 'cm-fn-name', upper ? f.name.toUpperCase() : f.name), '(');
  const args = splitArgs(sig.args);
  args.forEach((a, i) => {
    if (i) line.append(', ');
    const isActive = i === active || (i === args.length - 1 && active >= args.length && /…|variadic/i.test(a));
    line.append(el('span', isActive ? 'cm-fn-arg cm-fn-active' : 'cm-fn-arg', a));
  });
  line.append(')');
  if (sig.ret) line.append(el('span', 'cm-fn-ret', ` → ${sig.ret}`));
  return line;
}

function infoPanel(f: FnInfo, upper: boolean): HTMLElement {
  const box = el('div', 'cm-fn-info');
  box.append(el('div', 'cm-fn-kind', KIND_LABEL[f.kind]));
  const sigs = f.signatures.slice(0, 5);
  for (const s of sigs) box.append(signatureLine(f, s, upper));
  if (f.signatures.length > sigs.length) box.append(el('div', 'cm-fn-more', `+ ${f.signatures.length - sigs.length} more forms`));
  if (f.description) box.append(el('div', 'cm-fn-desc', f.description));
  if (f.example) box.append(el('div', 'cm-fn-ex', `Example: ${f.example}`));
  return box;
}

/* ---------- autocomplete ---------- */

function completionSource(fns: FnInfo[], upper: boolean) {
  const options: Completion[] = fns.map((f) => {
    const label = upper ? f.name.toUpperCase() : f.name;
    const first = f.signatures[0];
    return {
      label,
      type: 'function',
      detail: first ? `(${first.args.length > 28 ? first.args.slice(0, 26) + '…' : first.args})` : '()',
      info: () => infoPanel(f, upper),
      boost: f.common ? 3 : -4,
      apply: (view: EditorView, _c: Completion, from: number, to: number) => {
        const hasParen = view.state.sliceDoc(to, to + 1) === '(';
        const insert = hasParen ? label : `${label}()`;
        view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + label.length + 1 }, userEvent: 'input.complete' });
      },
    };
  });
  return (ctx: CompletionContext) => {
    const word = ctx.matchBefore(/[A-Za-z_][A-Za-z0-9_]*/);
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    if (ctx.state.sliceDoc(word.from - 1, word.from) === '.') return null;
    if (inStringOrComment(ctx.state, ctx.pos)) return null;
    return { from: word.from, options, validFor: /^[A-Za-z0-9_]*$/ };
  };
}

/* ---------- hover help ---------- */

function wordAt(state: EditorState, pos: number) {
  const line = state.doc.lineAt(pos);
  let s = pos - line.from, e = s;
  while (s > 0 && /\w/.test(line.text[s - 1])) s--;
  while (e < line.text.length && /\w/.test(line.text[e])) e++;
  if (s === e) return null;
  return { from: line.from + s, to: line.from + e, text: line.text.slice(s, e) };
}

function hover(byName: Map<string, FnInfo>, isSchemaName: (w: string) => boolean, upper: () => boolean) {
  return hoverTooltip((view, pos) => {
    const w = wordAt(view.state, pos);
    if (!w) return null;
    const f = byName.get(w.text.toLowerCase());
    if (!f || inStringOrComment(view.state, w.to)) return null;
    const followedByParen = /^\s*\(/.test(view.state.sliceDoc(w.to, w.to + 20));
    if (!followedByParen && isSchemaName(w.text.toLowerCase())) return null;
    if (!followedByParen && !f.common) return null;
    return { pos: w.from, end: w.to, above: true, create: () => ({ dom: infoPanel(f, upper()) }) };
  }, { hoverTime: 350 });
}

/* ---------- argument hints ---------- */

/** Finds the function call the cursor is inside, and which argument it's on. */
export function callAt(state: EditorState, pos: number): { name: string; arg: number; open: number } | null {
  const start = Math.max(0, pos - 3000);
  const text = state.sliceDoc(start, pos);
  let depth = 0, commas = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    const c = text[i];
    if (c === "'" || c === '"') {
      const j = text.lastIndexOf(c, i - 1);
      if (j === -1) return null;
      i = j;
    } else if (c === ')') depth++;
    else if (c === '(') {
      if (depth === 0) {
        const m = /([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(text.slice(0, i));
        return m ? { name: m[1].toLowerCase(), arg: commas, open: start + i } : null;
      }
      depth--;
    } else if (c === ',' && depth === 0) commas++;
    else if (c === ';') return null;
  }
  return null;
}

function signatureHelp(byName: Map<string, FnInfo>, upper: () => boolean): Extension {
  const compute = (state: EditorState): Tooltip | null => {
    const sel = state.selection.main;
    if (!sel.empty || inStringOrComment(state, sel.head)) return null;
    const call = callAt(state, sel.head);
    const f = call && byName.get(call.name);
    if (!call || !f) return null;
    return {
      pos: call.open,
      above: true,
      strictSide: false,
      arrow: false,
      create: () => {
        const dom = el('div', 'cm-fn-help');
        // Show the forms that have enough arguments for where the cursor is.
        const fits = f.signatures.filter((s) => splitArgs(s.args).length > call.arg || /…|variadic/i.test(s.args));
        const shown = (fits.length ? fits : f.signatures).slice(0, 4);
        for (const s of shown) dom.append(signatureLine(f, s, upper(), call.arg));
        const desc = shown.length === 1 && shown[0].description ? shown[0].description : f.description;
        if (desc) dom.append(el('div', 'cm-fn-desc', desc));
        return { dom };
      },
    };
  };
  return StateField.define<Tooltip | null>({
    create: compute,
    update(value, tr) {
      if (!tr.docChanged && !tr.selection) return value;
      const next = compute(tr.state);
      // Keep the same tooltip object while nothing relevant changed, to avoid flicker.
      if (value && next && value.pos === next.pos && !tr.docChanged) return value;
      return next;
    },
    provide: (f) => showTooltip.from(f),
  });
}

/* ---------- colouring function calls ---------- */

function colouring(byName: Map<string, FnInfo>): Extension {
  const deco = Decoration.mark({ class: 'cm-sql-fn' });
  const matcher = new MatchDecorator({
    regexp: /\b([A-Za-z_][A-Za-z0-9_]*)(?=\s*\()/g,
    decorate: (add, from, to, match, view) => {
      if (!byName.has(match[1].toLowerCase())) return;
      if (inStringOrComment(view.state, to)) return;
      add(from, to, deco);
    },
  });
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = matcher.createDeco(view);
      }
      update(u: ViewUpdate) {
        this.decorations = matcher.updateDeco(u, this.decorations);
      }
    },
    { decorations: (v) => v.decorations },
  );
}

export interface FunctionSupport {
  extension: Extension;
  /** Completion source to add to the SQL language. */
  source: ReturnType<typeof completionSource>;
}

export function functionSupport(fns: FnInfo[], opts: { upper: boolean; isSchemaName: (w: string) => boolean }): FunctionSupport {
  const byName = new Map(fns.map((f) => [f.name, f]));
  const upper = () => opts.upper;
  return {
    source: completionSource(fns, opts.upper),
    extension: [hover(byName, opts.isSchemaName, upper), signatureHelp(byName, upper), colouring(byName), functionTheme],
  };
}

const functionTheme = EditorView.baseTheme({
  '.cm-sql-fn, .cm-sql-fn span': { color: 'var(--fn-color) !important', fontWeight: '500' },
  '.cm-fn-info, .cm-fn-help': { padding: '8px 10px', maxWidth: '520px', fontSize: '12.5px', lineHeight: '1.5' },
  '.cm-fn-help': { borderLeft: '3px solid var(--accent)' },
  '.cm-fn-kind': { fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-faint)', marginBottom: '3px' },
  '.cm-fn-sig': { fontFamily: 'var(--mono)', whiteSpace: 'pre-wrap' },
  '.cm-fn-name': { color: 'var(--fn-color)', fontWeight: '600' },
  '.cm-fn-arg': { color: 'var(--text-dim)' },
  '.cm-fn-active': { color: 'var(--text)', fontWeight: '700', textDecoration: 'underline', textUnderlineOffset: '3px' },
  '.cm-fn-ret': { color: 'var(--text-faint)' },
  '.cm-fn-more': { color: 'var(--text-faint)', fontSize: '11.5px' },
  '.cm-fn-desc': { marginTop: '5px', fontFamily: 'var(--sans)', color: 'var(--text)' },
  '.cm-fn-ex': { marginTop: '4px', fontFamily: 'var(--mono)', color: 'var(--text-dim)', fontSize: '12px' },
});
