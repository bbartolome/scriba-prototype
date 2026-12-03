import {
  defaultHighlightStyle,
  HighlightStyle,
  syntaxHighlighting,
} from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

let caret: Extension | undefined;
let highlighting: Extension | undefined;

/**
 * The caret in the text's colour. CodeMirror's own caret is black unless an editor is told it is dark, and the
 * page's theme is `color-scheme`, which CodeMirror does not read. Built on first use.
 */
export function editorCaret(): Extension {
  caret ??= EditorView.theme({
    '& .cm-content': { caretColor: 'var(--mat-sys-on-surface)' },
    '& .cm-cursor, & .cm-dropCursor': {
      borderLeftColor: 'var(--mat-sys-on-surface)',
    },
  });
  return caret;
}

/** CodeMirror's default syntax colours, each lightened on a dark page. Built on first use. */
export function editorHighlighting(): Extension {
  highlighting ??= syntaxHighlighting(
    HighlightStyle.define(
      defaultHighlightStyle.specs.map((spec) =>
        typeof spec['color'] === 'string'
          ? {
              ...spec,
              color: `light-dark(${spec['color']}, color-mix(in srgb, ${spec['color']} 40%, white))`,
            }
          : spec,
      ),
    ),
    { fallback: true },
  );
  return highlighting;
}
