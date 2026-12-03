// PROTOTYPE, throwaway. A sans-serif UI font (Roboto is named by the theme but never loaded) and a
// loose restyle of the unstyled controls on the real pages hosted inside each shell.
export const HOSTED_CSS = `
proto-root { display: block; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: 14px; }
proto-root .hosted * { font-family: inherit; }
proto-root .hosted .cm-editor * { font-family: ui-monospace, monospace; }
proto-root .hosted .material-icons { font-family: 'Material Icons'; }
proto-root .hosted input:not([type=checkbox]):not([type=radio]):not(.mat-mdc-input-element), proto-root .hosted select:not(.mat-mdc-input-element) {
  padding: 8px 12px; border-radius: 8px; border: 1px solid var(--mat-sys-outline-variant);
  background: var(--mat-sys-surface); color: inherit; margin: 0 8px 4px 6px;
}
proto-root .hosted button:not([class*=mat]):not([class*=mdc]):not([mat-button]) {
  padding: 8px 14px; border-radius: 999px; border: 1px solid var(--mat-sys-outline-variant);
  background: var(--mat-sys-surface-container); color: inherit; cursor: pointer; margin: 2px 4px 2px 0;
}
proto-root .hosted button:disabled { opacity: .5; cursor: default; }
proto-root .hosted a { color: var(--mat-sys-primary); }
proto-root .hosted li { padding: 8px 0; }
proto-root .hosted li > * { margin-right: 12px; }
`;
export const HIDE_TITLE_CSS = `
proto-root .hide-title router-outlet + * h1:first-of-type:not(article h1, .cm-editor h1),
proto-root .hide-title router-outlet + * > h2:first-child { display: none; }
`;
export const FONT_CSS = `
proto-root :is(label, .mat-button-toggle) { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif !important; }
`;
export const PHONE_CSS = `
@media (max-width: 600px) {
  proto-root app-files-page .layout { display: flex; flex-direction: column; }
  proto-root app-files-page .layout > section.preview { order: -1; }
  proto-root .hosted input, proto-root .hosted select, proto-root .hosted textarea { font-size: 16px; }
}
`;
