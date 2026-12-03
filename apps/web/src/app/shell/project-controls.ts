/**
 * The phone device class, as CDK's `Breakpoints.Handset` defines it: a portrait phone under 600 px, or a
 * landscape phone under 960 px. A landscape phone (844 by 390) is a phone, so it takes the phone sizes, which a
 * width query alone would miss.
 */
export const PHONE_QUERY =
  '(max-width: 599.98px) and (orientation: portrait), (max-width: 959.98px) and (orientation: landscape)';

/**
 * The controls the project pages share (SHL-29). A page includes this string in its component styles, so its
 * fields and focus rings look like every other page's. The colours are Material's system tokens, so light and dark
 * follow the theme. The buttons are Material buttons (`matButton`), which bring their own states; these rules size
 * and outline the controls that are not Material: the fields, and the phone height of the button toggles. A field's
 * text is Material's body size (14 px) on a computer, and 16 px on a phone, so a phone does not zoom on focus. The
 * field rule sets only the family and the size, not a `font` shorthand, so it does not override another rule's size.
 * The 44 px height of Material buttons and switches on a phone is an app-wide rule in `styles.css` (SHL-28), so it is
 * not repeated here.
 *
 * Selectors are kept simple (no `:is()` or comma lists inside `:not()`), because Angular's emulated encapsulation
 * rewrites each selector of a component's styles.
 */
export const PROJECT_CONTROL_STYLES = `
  select,
  textarea,
  input:not([type='checkbox']):not([type='radio']):not([type='range']) {
    box-sizing: border-box;
    min-height: 40px;
    max-width: 100%;
    padding: 6px 10px;
    border: 1px solid var(--mat-sys-outline);
    border-radius: 8px;
    background: var(--mat-sys-surface);
    color: var(--mat-sys-on-surface);
    font-family: inherit;
    font-size: var(--mat-sys-body-medium-size);
  }

  a:not([matButton]) {
    color: var(--mat-sys-primary);
  }

  a:focus-visible,
  button:focus-visible,
  select:focus-visible,
  textarea:focus-visible,
  input:focus-visible,
  [tabindex]:focus-visible {
    outline: 2px solid var(--mat-sys-primary);
    outline-offset: 2px;
  }

  @media ${PHONE_QUERY} {
    select,
    textarea,
    input:not([type='checkbox']):not([type='radio']):not([type='range']) {
      min-height: 44px;
      font-size: 16px;
    }

    mat-button-toggle {
      min-height: 44px;
    }
  }
`;
