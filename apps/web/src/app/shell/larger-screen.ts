import { Component } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { PROJECT_CONTROL_STYLES } from './project-controls';

/**
 * Shown at a gated URL on a device that is too small for the view. The URL
 * stays as the user asked for it; back returns to the previous page. The link
 * is a button, so it has the touch target and look of the project pages' controls.
 */
@Component({
  imports: [RouterLink, MatButton],
  selector: 'app-larger-screen',
  styles: [
    PROJECT_CONTROL_STYLES,
    `
      :host {
        display: block;
        padding: 16px;
        overflow-wrap: anywhere;
      }
      p {
        margin: 0 0 16px;
        color: var(--mat-sys-on-surface-variant);
      }
    `,
  ],
  template: `
    <h2>This page needs a larger screen</h2>
    <p>Open this page on a tablet or a computer to use it.</p>
    <a matButton="outlined" routerLink="/">Go to the start page</a>
  `,
})
export class LargerScreenPage {}
