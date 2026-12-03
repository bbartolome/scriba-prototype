import { Component } from '@angular/core';
import { AboutPanel } from './about-panel';
import { PageFrame } from './page-frame';

/**
 * The About page at `/about`: the version, revision and health, and the keyboard shortcuts. It is the
 * user's way to the shortcuts help, which the Studio setup menu and the palette link to.
 */
@Component({
  selector: 'app-about-page',
  imports: [AboutPanel, PageFrame],
  template: `
    <app-page-frame
      heading="About and shortcuts"
      help="This install's version and health, and the keyboard shortcuts."
    >
      <app-about-panel />
    </app-page-frame>
  `,
})
export class AboutPage {}
