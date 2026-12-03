// PROTOTYPE, throwaway. C "Page": the manuscript is the screen. Outline left, assistant right, Ctrl+K.
import {
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterOutlet } from '@angular/router';
import { PrototypeState } from './prototype-state';

const PLACES = [
  { label: 'Edit pages and notes', page: 'files', project: true },
  { label: 'Review suggestions', page: 'review', project: true },
  { label: 'Full assistant', page: 'chat', project: true },
  { label: 'Story maps', page: 'graphs', project: true },
  { label: 'Arrange and export the book', page: 'manuscript', project: true },
  { label: 'Switch book', page: 'projects', project: false },
  { label: 'Writing tools', page: 'tools', project: false },
  { label: 'AI models', page: 'providers', project: false },
  { label: 'Settings', page: 'settings', project: false },
];

@Component({
  selector: 'proto-variant-c',
  imports: [MatIcon, RouterOutlet],
  host: { '(document:keydown)': 'key($event)' },
  styles: `
    :host {
      display: grid;
      grid-template: auto 1fr / 230px 1fr 320px;
      height: 100vh;
    }
    .bar {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    button {
      font: inherit;
      color: inherit;
      cursor: pointer;
      background: none;
      border: 0;
      text-align: left;
    }
    .jump {
      margin: 0 auto;
      width: min(420px, 40vw);
      padding: 8px 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      color: var(--mat-sys-on-surface-variant);
    }
    aside {
      overflow: auto;
      padding: 16px 12px 90px;
      background: var(--mat-sys-surface-container-low);
    }
    h2 {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--mat-sys-on-surface-variant);
      margin: 0 8px 8px;
    }
    .ch {
      display: block;
      width: 100%;
      padding: 8px;
      border-radius: 8px;
    }
    .ch small {
      display: block;
      color: var(--mat-sys-on-surface-variant);
    }
    .ch.on {
      background: var(--mat-sys-secondary-container);
    }
    main {
      overflow: auto;
      padding: 32px 24px 120px;
      min-width: 0;
    }
    article {
      max-width: 66ch;
      margin: 0 auto;
      font:
        19px/1.75 Georgia,
        'Times New Roman',
        serif;
    }
    article h1 {
      font-size: 34px;
    }
    .edit {
      display: flex;
      justify-content: flex-end;
      max-width: 66ch;
      margin: 0 auto;
    }
    .pill {
      border: 1px solid var(--mat-sys-outline);
      border-radius: 999px;
      padding: 8px 14px;
    }
    .assist {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    textarea {
      font: inherit;
      padding: 10px;
      border-radius: 12px;
      border: 1px solid var(--mat-sys-outline);
      background: var(--mat-sys-surface);
      color: inherit;
      min-height: 90px;
    }
    .send {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      border-radius: 999px;
      padding: 10px 18px;
      text-align: center;
    }
    .warn {
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
      border-radius: 12px;
      padding: 12px;
    }
    .veil {
      position: fixed;
      inset: 0;
      background: #0007;
      z-index: 20;
      display: grid;
      place-items: start center;
      padding-top: 15vh;
    }
    .palette {
      width: min(520px, 92vw);
      background: var(--mat-sys-surface-container-high);
      border-radius: 16px;
      padding: 8px;
      display: grid;
    }
    .palette input {
      font: inherit;
      padding: 12px;
      border: 0;
      background: none;
      color: inherit;
      outline: none;
    }
    .palette button {
      padding: 10px 12px;
      border-radius: 8px;
    }
    .palette button:hover {
      background: var(--mat-sys-secondary-container);
    }
    @media (max-width: 900px) {
      :host {
        display: block;
        height: auto;
      }
      aside {
        padding: 12px;
      }
      .assist {
        padding-bottom: 100px;
      }
      main {
        padding: 16px;
      }
      .jump {
        width: auto;
      }
    }
  `,
  template: `
    <div class="bar">
      <button (click)="go('projects', false)">
        <b>{{ state.project()?.title ?? 'Scriba' }}</b> ▾
      </button>
      <button class="jump" (click)="palette.set(true)">
        Go anywhere… (Ctrl+K)
      </button>
      <span>{{ state.words() }} words</span>
    </div>
    <aside>
      <h2>Chapters</h2>
      @for (c of state.chapters(); track c.path; let i = $index) {
        <button
          class="ch"
          [class.on]="reading() && c.path === current()"
          (click)="read(c.path)"
        >
          {{ i + 1 }}. {{ c.title
          }}<small>{{ c.words }} words · {{ c.status }}</small>
        </button>
      } @empty {
        <p>No chapters yet.</p>
      }
    </aside>
    <main>
      @if (reading()) {
        <div class="edit">
          <button class="pill" (click)="go('files', true)">
            Edit this page
          </button>
        </div>
        <article>
          @for (block of blocks(); track $index) {
            @if (block.startsWith('# ')) {
              <h1>{{ block.slice(2) }}</h1>
            } @else if (block === '---') {
              <hr />
            } @else {
              <p>{{ block }}</p>
            }
          }
        </article>
      } @else {
        <button class="pill" (click)="reading.set(true)">
          ← Back to the page
        </button>
      }
      <div class="hosted" [hidden]="reading()"><router-outlet /></div>
    </main>
    <aside class="assist" aria-label="Assistant">
      <h2>Assistant</h2>
      @if (!state.modelReady()) {
        <button class="warn" (click)="go('providers', false)">
          No AI model chosen yet. <b>Set one up →</b>
        </button>
      }
      <div>Try asking about “{{ title() }}”:</div>
      @for (s of suggestions; track s) {
        <button class="pill" (click)="draft.set(s)">{{ s }}</button>
      }
      <textarea
        aria-label="Message the assistant"
        placeholder="What would you like help with?"
        [value]="draft()"
        (input)="draft.set($any($event.target).value)"
      ></textarea>
      <button class="send" (click)="note.set('Prototype: nothing was sent.')">
        Ask
      </button>
      <small role="status">{{ note() }}</small>
      <button class="pill" (click)="go('review', true)">
        <mat-icon>rate_review</mat-icon> {{ state.pending() }} suggestions to
        review
      </button>
    </aside>
    @if (palette()) {
      <div class="veil" (click)="palette.set(false)">
        <div
          class="palette"
          role="dialog"
          aria-label="Go anywhere"
          (click)="$event.stopPropagation()"
        >
          <input
            #q
            autofocus
            placeholder="Where to?"
            (input)="query.set(q.value)"
            (keydown.enter)="
              found()[0] && go(found()[0].page, found()[0].project)
            "
          />
          @for (p of found(); track p.page) {
            <button (click)="go(p.page, p.project)">{{ p.label }}</button>
          }
        </div>
      </div>
    }
  `,
})
export class VariantC {
  protected readonly state = inject(PrototypeState);
  private readonly router = inject(Router);
  protected readonly reading = signal(true);
  protected readonly palette = signal(false);
  protected readonly query = signal('');
  protected readonly draft = signal('');
  protected readonly note = signal('');
  private readonly picked = signal<string | undefined>(undefined);
  private readonly text = signal('');
  protected readonly current = computed(
    () => this.picked() ?? this.state.chapters()[0]?.path,
  );
  protected readonly title = computed(
    () =>
      this.state.chapters().find((c) => c.path === this.current())?.title ??
      'your book',
  );
  protected readonly blocks = computed(() =>
    this.text()
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean),
  );
  protected readonly found = computed(() =>
    PLACES.filter((p) =>
      p.label.toLowerCase().includes(this.query().toLowerCase()),
    ),
  );
  protected readonly suggestions = [
    'Tighten the dialogue',
    'What happens next?',
    'Check this against my world rules',
  ];

  constructor() {
    effect(() => {
      const path = this.current();
      if (path)
        untracked(
          () => void this.state.chapterText(path).then((t) => this.text.set(t)),
        );
    });
    // Setup, the book list and settings are pages, not the reading view.
    effect(() => {
      if (!this.state.url().startsWith('/projects/')) this.reading.set(false);
    });
  }

  protected read(path: string) {
    this.picked.set(path);
    this.reading.set(true);
  }

  protected go(page: string, project: boolean) {
    this.palette.set(false);
    this.query.set('');
    this.reading.set(false);
    void this.router.navigateByUrl(
      project ? this.state.link(page) : `/${page}`,
    );
  }

  protected key(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.palette.set(!this.palette());
    } else if (event.key === 'Escape') this.palette.set(false);
  }
}
