import { Component, input } from '@angular/core';

/**
 * The layout every guided page shares: one centred column of at most 760 px, the page's heading
 * (one `h1`) and one plain help line, then the page's own content. The column has 16 px of padding
 * on a phone and 24 px from 600 px up, so content never sits flush against the screen edge. The
 * frame adds no other chrome: a page that needs the full width (the files editor, the canvas) does
 * not use it. A page whose content needs two columns from 900 px (`wide`) takes a 1120 px column there.
 */
@Component({
  selector: 'app-page-frame',
  host: { '[class.wide]': 'wide()' },
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      min-width: 0;
      max-width: 760px;
      margin: 0 auto;
      padding: 16px;
      overflow-wrap: anywhere;
    }

    @media (min-width: 600px) {
      :host {
        padding: 24px;
      }
    }

    @media (min-width: 900px) {
      :host(.wide) {
        max-width: 1120px;
      }
    }

    h1 {
      margin: 0 0 4px;
      font: var(--mat-sys-headline-small);
    }

    .help {
      margin: 0 0 24px;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  template: `
    <h1>{{ heading() }}</h1>
    <p class="help">{{ help() }}</p>
    <ng-content />
  `,
})
export class PageFrame {
  /** The page's heading, the one `h1` of the page. */
  readonly heading = input.required<string>();

  /** The one plain line under the heading. */
  readonly help = input.required<string>();

  /** True when the page needs a wider column from 900 px (a list with a detail beside it). */
  readonly wide = input(false);
}
