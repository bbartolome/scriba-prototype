import { Component } from '@angular/core';
import { PageFrame } from '../../shell';
import { ProjectModelPanel } from './project-model-panel';
import { ProvidersPanel } from './providers-panel';
import { TEXTS } from './providers-texts';

// The /providers page: its heading and line, the AI models panel, then the "This project" model section.
// The page is one centred column from the Shell's page frame. The setup and settings pages embed the
// panel inside their own containers, so the panel adds no padding of its own.
@Component({
  imports: [PageFrame, ProvidersPanel, ProjectModelPanel],
  selector: 'app-providers-page',
  template: `
    <app-page-frame [heading]="texts.pageHeading" [help]="texts.pageLine">
      <app-providers-panel />
      <app-project-model-panel />
    </app-page-frame>
  `,
})
export class ProvidersPage {
  protected readonly texts = TEXTS;
}
