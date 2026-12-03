// PROTOTYPE, throwaway. Every D screen shares one frame; setup sits behind a gear.
// D "Combined": B's home guides, C's quiet page writes, A's menu sets up.
import {
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { PrototypeState } from './prototype-state';
import { SetupD } from './setup-d';
import { DeviceClassService } from '../shell/device-class';
import { ThemeToggle } from '../shell/theme-toggle';

type View = 'home' | 'read' | 'page';

const PLACES = [
  { label: 'Home: what to do next', page: '', project: true, icon: 'home' },
  { label: 'Read my chapters', page: 'read', project: true, icon: 'menu_book' },
  { label: 'Edit pages and notes', page: 'files', project: true, icon: 'edit' },
  { label: 'Ask the assistant', page: 'chat', project: true, icon: 'forum' },
  {
    label: 'Review suggestions',
    page: 'review',
    project: true,
    icon: 'rate_review',
  },
  { label: 'Story maps', page: 'graphs', project: true, icon: 'account_tree' },
  {
    label: 'Arrange and export the book',
    page: 'manuscript',
    project: true,
    icon: 'download',
  },
  {
    label: 'Switch book',
    page: 'projects',
    project: false,
    icon: 'auto_stories',
  },
  { label: 'Writing tools', page: 'tools', project: false, icon: 'build' },
  { label: 'AI models', page: 'providers', project: false, icon: 'smart_toy' },
  { label: 'Settings', page: 'settings', project: false, icon: 'settings' },
];

/** The pages behind the gear, with the heading each one shows. */
const SETUP = [
  {
    page: 'providers',
    label: 'AI models',
    help: 'Connect the AI that helps you write.',
    icon: 'smart_toy',
  },
  {
    page: 'tools',
    label: 'Writing tools',
    help: 'Jobs the assistant knows how to do.',
    icon: 'build',
  },
  {
    page: 'projects',
    label: 'Your books',
    help: 'Open a book, start a new one, or explore a sample.',
    icon: 'auto_stories',
  },
  {
    page: 'settings',
    label: 'Settings',
    help: 'Your name, other devices and recovery.',
    icon: 'tune',
  },
];

@Component({
  selector: 'proto-variant-d',
  imports: [MatIcon, RouterOutlet, SetupD, ThemeToggle],
  host: { '(document:keydown)': 'key($event)' },
  styles: `
    :host {
      display: block;
    }
    button {
      font: inherit;
      color: inherit;
      cursor: pointer;
      background: none;
      border: 0;
      text-align: left;
    }
    .frame {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
    .bar {
      position: relative;
      min-height: 57px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .bar mat-icon {
      vertical-align: middle;
    }
    .jump {
      position: absolute;
      left: 50%;
      transform: translateX(-50%);
      width: min(420px, 40vw);
      padding: 8px 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      color: var(--mat-sys-on-surface-variant);
    }
    .pill {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      padding: 8px 14px;
    }
    .body {
      flex: 1;
      display: flex;
      min-height: 0;
    }
    aside {
      flex: none;
      overflow: auto;
      padding: 16px 12px 90px;
      background: var(--mat-sys-surface-container-low);
    }
    .outline {
      width: 230px;
    }
    .assist {
      width: 310px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    main {
      flex: 1;
      min-width: 0;
      overflow: auto;
      padding: 24px 24px 120px;
    }
    h2.label {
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
    .narrow {
      max-width: 760px;
      margin: 0 auto;
    }
    .hero {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: center;
      justify-content: space-between;
      padding: 28px 32px;
      border-radius: 24px;
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .hero h1 {
      margin: 4px 0;
      font-size: 32px;
      line-height: 1.25;
    }
    .solid {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      border-radius: 999px;
      padding: 12px 22px;
      font-weight: 600;
      text-align: center;
    }
    ol {
      list-style: none;
      padding: 0;
      margin: 12px 0 0;
      display: grid;
      gap: 8px;
    }
    .step {
      display: flex;
      gap: 14px;
      align-items: center;
      width: 100%;
      padding: 14px 16px;
      border-radius: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
    }
    .step.next {
      border: 2px solid var(--mat-sys-primary);
    }
    .num {
      flex: none;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--mat-sys-surface-container-highest);
      font-weight: 700;
    }
    .done .num {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .step b,
    .step small {
      display: block;
    }
    .step small {
      color: var(--mat-sys-on-surface-variant);
    }
    .tag {
      margin-left: auto;
      white-space: nowrap;
      font-size: 12px;
      color: var(--mat-sys-on-surface-variant);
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
    .actions {
      display: flex;
      justify-content: flex-end;
      max-width: 66ch;
      margin: 0 auto;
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
      padding-top: 12vh;
    }
    .palette {
      width: min(520px, 92vw);
      max-height: 70vh;
      overflow: auto;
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
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 10px 12px;
      border-radius: 8px;
    }
    .palette button:hover {
      background: var(--mat-sys-secondary-container);
    }
    .icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      position: relative;
    }
    .icon:hover,
    .icon[aria-expanded='true'] {
      background: var(--mat-sys-surface-container-highest);
    }
    .dot {
      position: absolute;
      top: 7px;
      right: 7px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--mat-sys-error);
    }
    .spacer {
      margin-left: auto;
    }
    .scrim {
      position: fixed;
      inset: 0;
      z-index: 14;
    }
    .menu {
      position: fixed;
      top: 58px;
      left: 12px;
      z-index: 15;
      width: min(300px, calc(100vw - 24px));
      display: grid;
      gap: 2px;
      padding: 12px 8px 8px;
      border-radius: 16px;
      background: var(--mat-sys-surface-container-high);
      box-shadow: 0 12px 32px #0004;
    }
    .menu button {
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 10px 12px;
      border-radius: 10px;
    }
    .menu button:hover {
      background: var(--mat-sys-secondary-container);
    }
    .menu small {
      display: block;
      color: var(--mat-sys-error);
    }
    .menu app-theme-toggle {
      padding: 10px 12px 4px;
      border-top: 1px solid var(--mat-sys-outline-variant);
      margin-top: 6px;
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 20px;
    }
    .tabs button {
      padding: 8px 14px;
      border-radius: 999px;
    }
    .tabs button.on {
      background: var(--mat-sys-secondary-container);
      font-weight: 600;
    }
    .guided {
      padding: 0 16px;
      margin-bottom: 16px;
      display: grid;
      gap: 16px;
      justify-items: stretch;
    }
    .head {
      padding: 0 16px;
    }
    .head h1 {
      margin: 0;
      font-size: 32px;
      line-height: 1.25;
    }
    .head p {
      margin: 4px 0 20px;
      color: var(--mat-sys-on-surface-variant);
    }
    .more {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 16px;
    }
    .search {
      visibility: hidden;
      width: 0;
    }
    @media (max-width: 900px) {
      .jump,
      .words {
        display: none;
      }
      .search {
        visibility: visible;
        width: 40px;
      }
      .frame {
        height: auto;
      }

      .body {
        flex-direction: column;
      }
      .outline,
      .assist {
        width: auto;
      }
      .outline {
        padding-bottom: 12px;
      }
      main {
        padding: 16px 16px 40px;
      }
    }
    .fab {
      position: fixed;
      right: 16px;
      bottom: 76px;
      z-index: 13;
      display: flex;
      gap: 8px;
      align-items: center;
      box-shadow: 0 6px 20px #0005;
    }
    .scrim.dim {
      background: #0006;
      z-index: 15;
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
    }
    @media (max-width: 900px) {
      .bar {
        position: sticky;
        top: 0;
        z-index: 12;
        background: var(--mat-sys-surface);
      }
      .outline {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding: 10px 12px;
      }
      .outline h2,
      .outline small {
        display: none;
      }
      .ch {
        flex: none;
        width: auto;
        white-space: nowrap;
        padding: 10px 16px;
        border-radius: 999px;
        border: 1px solid var(--mat-sys-outline-variant);
      }
      .actions {
        justify-content: flex-start;
      }
      .assist {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 16;
        max-height: 80dvh;
        overflow: auto;
        padding: 16px 16px 84px;
        border-radius: 20px 20px 0 0;
        background: var(--mat-sys-surface-container-high);
        box-shadow: 0 -8px 30px #0005;
      }
      .assist .closer {
        align-self: flex-end;
        margin-top: -30px;
      }
      .assist textarea {
        font-size: 16px;
        flex: none;
      }
      .palette input {
        font-size: 16px;
      }
      .veil {
        padding-top: 8vh;
      }
      main {
        padding-bottom: 150px;
      }
    }
  `,
  template: `
    <div class="frame">
      <div class="bar">
        <button
          class="icon"
          aria-label="Studio setup"
          aria-haspopup="menu"
          [attr.aria-expanded]="menu()"
          (click)="menu.set(!menu())"
        >
          <mat-icon>settings</mat-icon>
          @if (!state.modelReady()) {
            <span class="dot"></span>
          }
        </button>
        <button (click)="go('', true)">
          <mat-icon>home</mat-icon>
          <b>{{ state.project()?.title ?? 'Scriba' }}</b>
        </button>
        <button class="jump" (click)="palette.set(true)">
          Go anywhere… (Ctrl+K)
        </button>
        <button
          class="icon search spacer"
          aria-label="Go anywhere"
          (click)="palette.set(true)"
        >
          <mat-icon>search</mat-icon>
        </button>
        @if (!setup() && view() !== 'home' && !phone()) {
          <span class="words">{{ state.words() }} words</span>
          <button
            class="pill"
            [attr.aria-pressed]="focus()"
            (click)="focus.set(!focus())"
          >
            {{ focus() ? 'Show panels' : 'Focus' }}
          </button>
        }
      </div>
      @if (menu()) {
        <div class="scrim" (click)="menu.set(false)"></div>
        <div class="menu" role="menu" aria-label="Studio setup">
          <h2 class="label">Studio setup</h2>
          @for (item of setupPages; track item.page) {
            <button role="menuitem" (click)="go(item.page, false)">
              <mat-icon>{{ item.icon }}</mat-icon>
              <span
                >{{ item.label }}
                @if (item.page === 'providers' && !state.modelReady()) {
                  <small>Not connected yet</small>
                }
              </span>
            </button>
          }
          <app-theme-toggle />
        </div>
      }
      <div class="body">
        @if (
          !setup() &&
          view() !== 'home' &&
          !focus() &&
          !(phone() && view() === 'page')
        ) {
          <aside class="outline">
            <h2 class="label">Chapters</h2>
            @for (c of state.chapters(); track c.path; let i = $index) {
              <button
                class="ch"
                [class.on]="view() === 'read' && c.path === current()"
                (click)="read(c.path)"
              >
                {{ i + 1 }}. {{ c.title
                }}<small>{{ c.words }} words · {{ c.status }}</small>
              </button>
            } @empty {
              <p>No chapters yet.</p>
            }
          </aside>
        }
        <main>
          @if (setup()) {
            <div class="narrow head">
              @if (setupPage(); as current) {
                <h1>{{ current.label }}</h1>
                <p>{{ current.help }}</p>
              }
            </div>
          } @else if (view() === 'home') {
            <div class="narrow">
              <div class="hero">
                <div>
                  <small
                    >{{ state.words() }} words ·
                    {{ state.chapters().length }} chapters</small
                  >
                  <h1>{{ title() }}</h1>
                  <div>Pick up your story.</div>
                </div>
                <button class="solid" (click)="go('read', true)">
                  Continue writing →
                </button>
              </div>
              <h2>What to do next</h2>
              <ol>
                @for (s of steps(); track s.title; let i = $index) {
                  <li>
                    <button
                      class="step"
                      [class.done]="s.done"
                      [class.next]="i === nextStep()"
                      (click)="go(s.page, s.project)"
                    >
                      <span class="num">{{ s.done ? '✓' : i + 1 }}</span>
                      <span
                        ><b>{{ s.title }}</b
                        ><small>{{ s.detail }}</small></span
                      >
                      <span class="tag">{{
                        i === nextStep() ? 'Next →' : s.done ? 'Done' : ''
                      }}</span>
                    </button>
                  </li>
                }
              </ol>
              <div class="more">
                <button class="pill" (click)="go('files', true)">
                  All pages and notes
                </button>
                <button class="pill" (click)="go('graphs', true)">
                  Story maps
                </button>
              </div>
            </div>
          } @else if (view() === 'read') {
            <div class="actions">
              @if (phone()) {
                <small class="note"
                  >Reading only on a phone. Edit on a tablet or computer.</small
                >
              } @else {
                <button class="pill" (click)="edit()">Edit this page</button>
              }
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
          }
          @if (setupPage(); as current) {
            <div class="narrow guided">
              <proto-setup [page]="current.page" />
              <button
                class="pill"
                [attr.aria-expanded]="classic()"
                (click)="classic.set(!classic())"
              >
                {{
                  classic()
                    ? 'Hide the full form'
                    : 'Show the full form (today’s screen)'
                }}
              </button>
            </div>
          }
          <div
            class="hosted"
            [class.narrow]="setup()"
            [class.hide-title]="!!setupPage()"
            [hidden]="setupPage() ? !classic() : !setup() && view() !== 'page'"
          >
            <router-outlet />
          </div>
        </main>
        @if (!setup() && view() === 'read' && phone() && !sheet()) {
          <button class="solid fab" (click)="sheet.set(true)">
            <mat-icon>forum</mat-icon> Ask
          </button>
        }
        @if (sheet()) {
          <div class="scrim dim" (click)="sheet.set(false)"></div>
        }
        @if (!setup() && view() === 'read' && (phone() ? sheet() : !focus())) {
          <aside class="assist" aria-label="Assistant">
            <h2 class="label">Assistant</h2>
            @if (phone()) {
              <button class="pill closer" (click)="sheet.set(false)">
                Close
              </button>
            }
            @if (!state.modelReady()) {
              <button class="warn" (click)="go('providers', false)">
                The assistant is not connected yet. <b>Set one up →</b>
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
            <button
              class="solid"
              (click)="note.set('Prototype: nothing was sent.')"
            >
              Ask
            </button>
            <small role="status">{{ note() }}</small>
            <button class="pill" (click)="go('review', true)">
              {{ state.pending() }} suggestions to review
            </button>
          </aside>
        }
      </div>
    </div>
    @if (palette()) {
      <div class="veil" (click)="close()">
        <div
          class="palette"
          role="dialog"
          aria-label="Go anywhere"
          (click)="$event.stopPropagation()"
        >
          <input
            #q
            aria-label="Search places and chapters"
            placeholder="Where to? Type a place or a chapter"
            (input)="query.set(q.value)"
            (keydown.enter)="found()[0]?.run()"
          />
          @for (p of found(); track p.label) {
            <button (click)="p.run()">
              <mat-icon>{{ p.icon }}</mat-icon
              >{{ p.label }}
            </button>
          } @empty {
            <p>Nothing matches.</p>
          }
        </div>
      </div>
      {{ focusSearch() }}
    }
  `,
})
export class VariantD {
  protected readonly state = inject(PrototypeState);
  private readonly router = inject(Router);
  // The project's landing page opens on Home; a deep link opens its own page.
  protected readonly view = signal<View>(
    this.state.url().endsWith('/chat') ? 'home' : 'page',
  );
  protected readonly setup = computed(
    () =>
      !/^\/projects\/[^/]+\/(chat|files|review|graphs|manuscript)/.test(
        this.state.url(),
      ),
  );
  protected readonly focus = signal(false);
  protected readonly menu = signal(false);
  protected readonly sheet = signal(false);
  protected readonly classic = signal(false);
  private readonly devices = inject(DeviceClassService);
  protected readonly phone = computed(
    () => this.devices.deviceClass() === 'phone',
  );
  protected readonly setupPages = SETUP;
  protected readonly setupPage = computed(() =>
    SETUP.find((item) => this.state.url() === `/${item.page}`),
  );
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
      'Start your first page',
  );
  protected readonly blocks = computed(() =>
    this.text()
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean),
  );
  protected readonly suggestions = [
    'Tighten the dialogue',
    'What happens next?',
    'Check this against my world rules',
  ];

  protected readonly steps = computed(() => [
    {
      title: 'Connect your AI model',
      detail: 'The assistant cannot answer until this works.',
      page: 'providers',
      project: false,
      done: this.state.modelReady(),
    },
    {
      title: 'Write your chapters',
      detail: `${this.state.words()} words so far`,
      page: 'read',
      project: true,
      done: this.state.words() > 0,
    },
    {
      title: 'Get help from the assistant',
      detail: 'Brainstorm, rewrite or ask for a critique.',
      page: 'chat',
      project: true,
      done: false,
    },
    {
      title: 'Review suggestions',
      detail: this.state.pending()
        ? `${this.state.pending()} waiting for you`
        : 'Nothing waiting right now.',
      page: 'review',
      project: true,
      done: false,
    },
    {
      title: 'Export your book',
      detail: 'PDF, EPUB, Word or Markdown',
      page: 'manuscript',
      project: true,
      done: false,
    },
  ]);
  protected readonly nextStep = computed(() =>
    this.steps().findIndex((s) => !s.done),
  );

  protected readonly found = computed(() => {
    const places = PLACES.filter((p) => !p.project || this.state.project()).map(
      (p) => ({
        label: p.label,
        icon: p.icon,
        run: () => this.go(p.page, p.project),
      }),
    );
    const chapters = this.state.chapters().map((c) => ({
      label: `Chapter: ${c.title}`,
      icon: 'description',
      run: () => this.read(c.path),
    }));
    const q = this.query().toLowerCase();
    return [...places, ...chapters].filter((p) =>
      p.label.toLowerCase().includes(q),
    );
  });

  constructor() {
    // On a phone the whole window scrolls, so a newly opened page or file starts at its top.
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd && this.phone()) window.scrollTo(0, 0);
    });
    effect(() => {
      const path = this.current();
      if (path)
        untracked(
          () => void this.state.chapterText(path).then((t) => this.text.set(t)),
        );
    });
    // A move to another page from inside a hosted page (a link, Back) shows that page.
    let last = this.state.url();
    effect(() => {
      const url = this.state.url();
      if (url !== last) {
        last = url;
        if (
          untracked(this.view) === 'home' ||
          untracked(this.view) === 'read'
        ) {
          if (!untracked(() => this.keep)) this.view.set('page');
        }
        this.keep = false;
      }
    });
  }

  // Set when a move was made to reach Home or the reading view, so the URL change keeps that view.
  private keep = false;

  protected go(page: string, project: boolean) {
    this.close();
    if (project && (page === '' || page === 'read')) {
      this.show(page === '' ? 'home' : 'read');
      return;
    }
    this.view.set('page');
    void this.router.navigateByUrl(
      project ? this.state.link(page) : `/${page}`,
    );
  }

  protected read(path: string) {
    this.close();
    this.picked.set(path);
    if (this.phone()) window.scrollTo(0, 0);
    this.show('read');
  }

  protected edit() {
    this.view.set('page');
    void this.router.navigate([this.state.link('files')], {
      queryParams: { path: this.current() },
    });
  }

  private show(view: View) {
    this.view.set(view);
    if (this.setup()) {
      this.keep = true;
      void this.router.navigateByUrl(this.state.link('chat'));
    }
  }

  protected close() {
    this.menu.set(false);
    this.sheet.set(false);
    this.classic.set(false);

    this.palette.set(false);
    this.query.set('');
  }

  /** Puts the cursor in the palette's search box once it is on screen. */
  protected focusSearch() {
    queueMicrotask(() => {
      if (window.matchMedia('(pointer: coarse)').matches) return;
      const box = document.querySelector<HTMLInputElement>('.palette input');
      if (box && !box.closest('.palette')?.contains(document.activeElement))
        box.focus();
    });
    return '';
  }

  protected key(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (this.palette()) this.close();
      else this.palette.set(true);
    } else if (event.key === 'Escape') this.close();
  }
}
