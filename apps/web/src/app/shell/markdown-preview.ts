import { Component, computed, input, ViewEncapsulation } from '@angular/core';
import {
  MARKED_OPTIONS,
  MarkdownComponent,
  MarkdownService,
} from 'ngx-markdown';
import { stripFrontMatter } from './front-matter';

// Raw HTML from a file or from agent output is shown as text, never as elements (decision 15).
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Read-only Markdown pane. Pass the text in `content`; the pane re-renders
 * whenever the text changes and has no outputs. A test bed that renders it
 * needs no markdown provider: the component provides its own MarkdownService.
 */
@Component({
  imports: [MarkdownComponent],
  providers: [
    MarkdownService,
    {
      provide: MARKED_OPTIONS,
      useValue: {
        renderer: { html: ({ text }: { text: string }) => escapeHtml(text) },
      },
    },
  ],
  selector: 'app-markdown-preview',
  template: '<markdown [data]="body()" />',
  styles: [
    `
      app-markdown-preview {
        display: block;
        overflow-wrap: anywhere;
      }
      app-markdown-preview markdown {
        display: block;
      }
      app-markdown-preview img {
        max-width: 100%;
        height: auto;
      }
      app-markdown-preview pre,
      app-markdown-preview table {
        display: block;
        overflow-x: auto;
      }
    `,
  ],
  encapsulation: ViewEncapsulation.None,
})
export class MarkdownPreview {
  readonly content = input<string>('');
  protected readonly body = computed(() => stripFrontMatter(this.content()));
}
