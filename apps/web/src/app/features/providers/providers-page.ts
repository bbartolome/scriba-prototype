import { Component } from '@angular/core';
import { ProjectModelPanel } from './project-model-panel';
import { ProvidersPanel } from './providers-panel';
import { TEXTS } from './providers-texts';

// The /providers page: its title and line, the AI models panel, then the "This project" model section.
// The page is one centred column (the prototype's .narrow), with the page's own padding. The setup and
// settings pages embed the panel inside their own padded containers, so the panel adds none of its own.
@Component({
  imports: [ProvidersPanel, ProjectModelPanel],
  selector: 'app-providers-page',
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      min-width: 0;
      max-width: 760px;
      margin: 0 auto;
      padding: 16px;
    }
    @media (min-width: 600px) {
      :host {
        padding: 24px;
      }
    }
  `,
  template: `
    <h2>{{ texts.pageHeading }}</h2>
    <p>{{ texts.pageLine }}</p>
    <app-providers-panel />
    <app-project-model-panel />
  `,
})
export class ProvidersPage {
  protected readonly texts = TEXTS;
}
