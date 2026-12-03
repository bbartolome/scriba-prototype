import { Component } from '@angular/core';
import { AboutPanel } from './about-panel';

/**
 * The About page at `/about`: the version, revision and health, and the keyboard shortcuts. It is the
 * user's way to the shortcuts help, which the Studio setup menu and the palette link to.
 */
@Component({
  selector: 'app-about-page',
  imports: [AboutPanel],
  styles: `
    :host {
      display: block;
      padding: 16px;
    }
  `,
  template: `
    <h2>About and shortcuts</h2>
    <app-about-panel />
  `,
})
export class AboutPage {}
