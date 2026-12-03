import { CdkTrapFocus } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import {
  afterEveryRender,
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, type Subscription } from 'rxjs';
import {
  ActiveProjectSignal,
  API_CLIENT,
  AssistantReadiness,
  DeviceClassService,
  MarkdownPreview,
  SSE_CLIENT,
} from '../../shell';
import { ShellSkeleton } from '../../shell/skeleton';
import { projectFilePath, readCopy } from '../../shell/project-store-copies';
import { ChatPanel, type ChatDraft } from '../agent-loop/agent-loop.routes';
import { ActiveBook } from '../../shell/active-book';
import { BookState, type ReadState } from './book-state';
import { fallbackTitleOf, headingOf } from './chapter-title';
import { rememberChapter } from './last-chapter';
import { changedPathsOf, eventProjectOf } from './studio-contract';
import {
  FIRST_CHAPTER_ASK,
  firstChapterPrompt,
  promptsFor,
  type WritingPrompt,
} from './writing-prompts';

/** The text of one chapter, and the path it is for. A reading for another path is never shown. */
interface Reading {
  readonly path: string;
  readonly state: ReadState<string>;
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message !== ''
    ? error.message
    : 'The request failed.';
}

/**
 * The writing view (`/projects/:projectId/write`, with `?path=` naming the chapter). An outline of the
 * chapters with their words and status, a quiet reading page of the chapter's Markdown, and the assistant:
 * the real chat, embedded. On a computer the outline and the assistant are columns, and Focus hides them. On a phone the chapters are a row of chips, the assistant is a bottom sheet opened by Ask, and
 * the page is for reading only. Below 1040 px (and above a phone) the chapters are a row above the reading and
 * the assistant sits below it, so the reading keeps its width. The text is read again when its file changes, on a reconcile tick, and it is
 * the page's own read: a reply for another chapter never replaces the current one.
 */
@Component({
  selector: 'app-writing-page',
  imports: [
    ChatPanel,
    CdkTrapFocus,
    MarkdownPreview,
    RouterLink,
    ShellSkeleton,
  ],
  // Escape reaches the page whatever has the focus, so it still closes the phone's sheet after a Send or a tap.
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  styles: `
    :host {
      display: block;
    }
    [hidden] {
      display: none !important;
    }
    .writing {
      display: grid;
      grid-template-columns: minmax(0, 220px) minmax(0, 1fr) minmax(0, 320px);
      gap: 16px;
      align-items: start;
      max-width: 1200px;
      margin: 0 auto;
      padding: 16px;
    }
    .writing.focus {
      grid-template-columns: minmax(0, 1fr);
      max-width: 760px;
    }
    .outline,
    .assistant {
      position: sticky;
      top: 72px;
      min-width: 0;
    }
    /* On a computer the assistant is a column that scrolls within the window's height, so the page does not. */
    .writing:not(.phone) .assistant {
      max-height: calc(100dvh - 88px);
      overflow: auto;
    }
    .outline ol {
      display: grid;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .chapter {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0 8px;
      min-height: 44px;
      padding: 8px;
      border-radius: 8px;
      color: inherit;
      text-decoration: none;
    }
    .chapter[aria-current='page'] {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }
    .chapter .name {
      overflow-wrap: anywhere;
    }
    .chapter small {
      grid-column: 2;
    }
    .reading {
      min-width: 0;
    }
    .tools {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .page {
      max-width: 66ch;
      margin: 0 auto;
      overflow-wrap: anywhere;
      font:
        19px/1.7 Georgia,
        'Times New Roman',
        serif;
    }
    .title {
      max-width: 66ch;
      margin: 0 auto 12px;
      font-family: Georgia, 'Times New Roman', serif;
    }
    .empty-book {
      display: grid;
      justify-items: start;
      gap: 8px;
    }
    .meta,
    .note,
    .muted,
    .chapter small,
    .num,
    .prompts p {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .pill,
    .control,
    .ask {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 14px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
      font: inherit;
      text-decoration: none;
      cursor: pointer;
    }
    .alert,
    .warn {
      margin: 0 0 12px;
      padding: 12px;
      border-radius: 12px;
    }
    .alert {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    /* The theme's tertiary palette is a saturated blue in dark mode; the secondary roles stay muted in both. */
    .warn {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }
    .assistant-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .assistant-head h2 {
      margin: 0;
      font-size: 18px;
    }
    .prompts {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 12px 0;
    }
    .prompts p {
      width: 100%;
    }
    .link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: var(--mat-sys-primary);
    }
    .scrim {
      position: fixed;
      inset: 0;
      z-index: 29;
      background: #0006;
    }
    /*
     * Below 1040 px the three columns leave the reading 0 px wide between 600 and 900 px, so the page is one
     * column there: the chapters are a row of chips above the reading, and the assistant sits below it. A
     * phone keeps its own rules below.
     */
    @media (max-width: 1039px) {
      .writing:not(.phone) {
        grid-template-columns: minmax(0, 1fr);
      }
      .writing:not(.phone) .outline,
      .writing.phone .outline {
        position: static;
        display: flex;
        min-width: 0;
        gap: 8px;
        max-width: 100%;
        overflow-x: auto;
        padding-bottom: 4px;
      }
      .writing:not(.phone) .outline ol,
      .writing.phone .outline ol {
        display: flex;
        gap: 8px;
        flex: none;
      }
      /* A pill 44 px tall: border-box, so the padding and the border sit inside the 44 px minimum, and the number and
         the title are a row with a gap between them. */
      .writing:not(.phone) .chapter,
      .writing.phone .chapter {
        box-sizing: border-box;
        flex: none;
        white-space: nowrap;
        padding: 10px 16px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 999px;
      }
      .writing:not(.phone) .chapter {
        display: flex;
        align-items: center;
      }
      .writing.phone .chapter {
        display: block;
      }
      .writing:not(.phone) .chapter small {
        display: none;
      }
      .writing:not(.phone) .assistant {
        position: static;
        max-height: none;
        overflow: visible;
      }
    }
    /*
     * Phone: one column; chapters as a row of chips; the assistant as a sheet. The rules follow the device
     * class (the phone class the template sets), not the width, so a landscape phone gets the sheet too.
     */
    .writing.phone {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      max-width: none;
      padding: 8px 12px 96px;
    }
    .writing.phone .outline h2 {
      flex: none;
    }
    /* The empty-book note takes the strip's width, so its sentence wraps instead of running off the screen. */
    .writing.phone .outline .muted {
      flex: 100%;
    }
    .writing.phone .chapter small,
    .writing.phone .chapter .num {
      display: none;
    }
    .writing.phone .page {
      font-size: 18px;
    }
    .writing.phone .assistant {
      position: fixed;
      inset-inline: 0;
      top: auto;
      bottom: 0;
      z-index: 30;
      display: flex;
      flex-direction: column;
      gap: 8px;
      box-sizing: border-box;
      max-height: 88dvh;
      padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
      border-radius: 20px 20px 0 0;
      background: var(--mat-sys-surface-container-high);
      /* The embedded chat's composer takes the sheet's colour, so it does not show as a second panel. */
      --chat-composer-surface: var(--mat-sys-surface-container-high);
      box-shadow: 0 -8px 30px #0005;
      overflow: auto;
      overscroll-behavior: contain;
    }
    /* On a short screen (a landscape phone) the sheet is shorter than its content and scrolls: the composer then
       scrolls with the chat instead of sticking over the New conversation row and the stream. */
    @media (max-height: 500px) {
      .writing.phone .assistant {
        --chat-composer-position: static;
      }
    }
    .writing.phone .ask {
      position: fixed;
      right: 16px;
      bottom: calc(16px + env(safe-area-inset-bottom));
      z-index: 20;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      box-shadow: 0 6px 20px #0005;
    }
  `,
  template: `
    <div
      class="writing"
      [class.focus]="focus() && !phone()"
      [class.phone]="phone()"
    >
      <nav class="outline" aria-label="Chapters" [hidden]="focus() && !phone()">
        @if (manuscript().status === 'loading') {
          <app-skeleton />
        } @else if (manuscript().status === 'error') {
          <p class="alert" role="alert">
            {{ manuscriptMessage() }}
            <button type="button" class="control" (click)="retry()">
              Try again
            </button>
          </p>
        } @else if (chapters().length === 0) {
          @if (projectLinks(); as links) {
            <p class="muted">
              No chapters yet. The assistant can write the first one; accept it
              in <a class="link" [routerLink]="links.review">Review</a>.
            </p>
          }
        }
        <ol>
          @for (chapter of chapters(); track chapter.path; let i = $index) {
            <li>
              <a
                class="chapter"
                data-chapter
                [routerLink]="[]"
                [queryParams]="{ path: chapter.path }"
                [attr.aria-current]="chapter.path === current() ? 'page' : null"
              >
                <span class="num">{{ i + 1 }}</span>
                <span class="name">{{ chapter.title }}</span>
                <small>{{ chapter.words }} words · {{ chapter.status }}</small>
              </a>
            </li>
          }
        </ol>
      </nav>

      <section class="reading" aria-label="Chapter">
        <div class="tools">
          @if (phone()) {
            <p class="note">
              Reading only on a phone. Edit on a tablet or computer.
            </p>
          } @else {
            @if (projectLinks(); as links) {
              @if (current(); as path) {
                <a
                  class="pill"
                  [routerLink]="links.files"
                  [queryParams]="{ path }"
                >
                  Edit this page
                </a>
              }
            }
            <button
              type="button"
              class="pill"
              [attr.aria-pressed]="focus()"
              (click)="focus.set(!focus())"
            >
              {{ focus() ? 'Show panels' : 'Focus' }}
            </button>
          }
        </div>

        @if (missingPath()) {
          <p class="alert" role="alert">
            Chapter not found.
            @if (chapters()[0]; as first) {
              <a
                class="link"
                [routerLink]="[]"
                [queryParams]="{ path: first.path }"
              >
                Go to the first chapter
              </a>
            }
          </p>
        } @else if (visibleReading(); as reading) {
          @if (reading.state.status === 'ready') {
            @if (ownHeading() === undefined) {
              <h1 class="title">{{ displayTitle() }}</h1>
            }
            @if (chapter(); as entry) {
              <p class="meta">{{ entry.words }} words · {{ entry.status }}</p>
            }
            <article class="page">
              <app-markdown-preview [content]="reading.state.value" />
            </article>
          } @else if (reading.state.status === 'error') {
            <p class="alert" role="alert">
              {{ reading.state.message }}
              <button type="button" class="control" (click)="retry()">
                Try again
              </button>
            </p>
          } @else {
            <app-skeleton />
          }
        } @else if (current() !== undefined) {
          <app-skeleton />
        } @else if (manuscript().status === 'ready') {
          <div class="empty-book">
            <p class="muted">This book has no chapters to read yet.</p>
            @if (readiness.state() === 'not-connected') {
              <p class="muted">
                The assistant needs an AI model first.
                <a class="link" routerLink="/providers"
                  >Connect one in AI models</a
                >.
              </p>
            }
            <button type="button" class="pill" (click)="askForFirstChapter()">
              Ask for the first chapter
            </button>
          </div>
        } @else if (manuscript().status === 'loading') {
          <app-skeleton />
        }
      </section>

      @if (phone()) {
        <button
          #askButton
          type="button"
          class="ask"
          aria-haspopup="dialog"
          [hidden]="sheetOpen()"
          (click)="openSheet()"
        >
          Ask
        </button>
        <div class="scrim" [hidden]="!sheetOpen()" (click)="closeSheet()"></div>
      }

      <aside
        #sheet
        class="assistant"
        aria-labelledby="assistant-title"
        [attr.role]="phone() ? 'dialog' : null"
        [attr.aria-modal]="phone() ? 'true' : null"
        [attr.tabindex]="phone() ? -1 : null"
        [cdkTrapFocus]="phone() && sheetOpen()"
        [hidden]="(focus() && !phone()) || (phone() && !sheetOpen())"
        (focusout)="keepFocus($event)"
      >
        <div class="assistant-head">
          <h2 id="assistant-title">Assistant</h2>
          @if (phone()) {
            <button
              #closeButton
              type="button"
              class="pill"
              (click)="closeSheet()"
            >
              Close
            </button>
          }
        </div>
        @if (readiness.state() === 'not-connected') {
          <p class="warn" role="status">
            The assistant is not connected yet.
            <a routerLink="/providers">Set one up</a>
          </p>
        }
        @if (pending() > 0 && projectLinks(); as links) {
          <a class="link" [routerLink]="links.review">
            {{ pending() }} {{ pending() === 1 ? 'suggestion' : 'suggestions' }}
            to review
          </a>
        }
        @if (current() !== undefined) {
          <div class="prompts" role="group" aria-label="Suggestions">
            <p>Ask about “{{ displayTitle() }}”</p>
            @for (prompt of prompts(); track prompt.label) {
              <button type="button" class="pill" (click)="suggest(prompt)">
                {{ prompt.label }}
              </button>
            }
          </div>
        }
        <app-chat-panel [embedded]="true" [draft]="draft()" />
      </aside>
    </div>
  `,
})
export class WritingPage {
  private readonly api = inject(API_CLIENT);
  private readonly events = inject(SSE_CLIENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly book = inject(BookState);
  private readonly activeBook = inject(ActiveBook);
  protected readonly readiness = inject(AssistantReadiness);
  private readonly devices = inject(DeviceClassService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly projectId = inject(ActiveProjectSignal).projectId;
  /** The project the page was last on. A path of the URL is a chapter of that book, not of another. */
  private shownProject: string | undefined;
  private readonly document = inject(DOCUMENT);
  private readonly askButton =
    viewChild<ElementRef<HTMLButtonElement>>('askButton');
  private readonly closeButton =
    viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly sheetElement = viewChild<ElementRef<HTMLElement>>('sheet');
  /** The page's scroll setting before the open sheet locked it. Undefined while the page is not locked. */
  private savedOverflow: string | undefined;

  protected readonly phone = computed(
    () => this.devices.deviceClass() === 'phone',
  );
  /** Focus hides the outline and the assistant, on a tablet or a computer. */
  protected readonly focus = signal(false);
  /** The phone's assistant sheet. */
  protected readonly sheetOpen = signal(false);
  /** The text a suggestion chip put in the message box. */
  protected readonly draft = signal<ChatDraft | undefined>(undefined);
  /** The text of the chapter on screen, with the path it is for. */
  protected readonly reading = signal<Reading | undefined>(undefined);
  private readSubscription: Subscription | undefined;

  /** The `ask` query: Home's request for the first chapter, which goes in the message box (SHL-29 rework). */
  private readonly askQuery = toSignal(
    this.route.queryParamMap.pipe(
      map((params) =>
        params.get('ask') === FIRST_CHAPTER_ASK ? FIRST_CHAPTER_ASK : undefined,
      ),
    ),
    { requireSync: true },
  );

  /** The `path` query: the chapter asked for. It is absent for the first chapter, and an empty `path` is absent too. */
  private readonly queryPath = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const path = params.get('path');
        return path === null || path === '' ? undefined : path;
      }),
    ),
    { requireSync: true },
  );

  protected readonly manuscript = this.book.manuscript;
  protected readonly chapters = this.book.chapters;
  protected readonly pending = computed(() => {
    const state = this.book.pending();
    return state.status === 'ready' ? state.value : 0;
  });
  protected readonly manuscriptMessage = computed(() => {
    const state = this.manuscript();
    return state.status === 'error'
      ? state.message
      : 'Your book could not be read.';
  });
  /**
   * The chapter on screen: the `path` query when the book has that chapter, else the first chapter. Nothing is on
   * screen until the manuscript is read, and a path that is not a chapter is never read.
   */
  protected readonly current = computed<string | undefined>(() => {
    const path = this.queryPath();
    if (path === undefined) return this.chapters()[0]?.path;
    return this.isChapter(path) ? path : undefined;
  });
  /** The `path` of the URL when the manuscript is read and has no chapter at it. The page says so. */
  protected readonly missingPath = computed<string | undefined>(() => {
    const path = this.queryPath();
    if (path === undefined || this.manuscript().status !== 'ready') {
      return undefined;
    }
    return this.isChapter(path) ? undefined : path;
  });
  protected readonly chapter = computed(() =>
    this.chapters().find((entry) => entry.path === this.current()),
  );
  /** The text of the chapter on screen, once it is read for that chapter. */
  protected readonly visibleReading = computed(() => {
    const reading = this.reading();
    return reading !== undefined && reading.path === this.current()
      ? reading
      : undefined;
  });
  /** The first heading of the text, when the text has one: the page shows it, so the title is not repeated. */
  protected readonly ownHeading = computed(() => {
    const reading = this.visibleReading();
    return reading?.state.status === 'ready'
      ? headingOf(reading.state.value)
      : undefined;
  });
  protected readonly displayTitle = computed(() => {
    const path = this.current();
    if (path === undefined) return '';
    return this.chapter()?.title ?? fallbackTitleOf(path);
  });
  protected readonly prompts = computed<readonly WritingPrompt[]>(() =>
    promptsFor(this.book.genrePack()),
  );

  /** The links of the open project, or none when no project is open. */
  protected readonly projectLinks = computed(() => {
    const id = this.projectId();
    if (id === undefined) return undefined;
    const base = ['/projects', id];
    return {
      files: [...base, 'files'],
      review: [...base, 'review'],
    };
  });

  constructor() {
    // The chapter on screen is read again when it changes, and with the project.
    effect(() => {
      const path = this.current();
      const project = this.projectId();
      untracked(() => this.readText(project, path));
    });

    // Home's request for the first chapter is in the message box when the page opens, so the author only sends it.
    // The `ask` query leaves the URL with it, so a reload does not put the request in again.
    effect(() => {
      if (this.askQuery() === undefined) return;
      untracked(() => {
        this.askForFirstChapter();
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { ask: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      });
    });

    // The path of the URL names a chapter of one book: when the project changes, it leaves the URL.
    effect(() => {
      const project = this.projectId();
      untracked(() => this.leaveOtherBook(project));
    });

    // The chapter on screen is the one the project's Home resumes at.
    effect(() => {
      const project = this.projectId();
      const path = this.current();
      if (project !== undefined && path !== undefined) {
        untracked(() => rememberChapter(project, path));
      }
    });

    // A changed file of the book: the text on screen is read again when that file is the chapter on screen.
    this.events
      .stream('project-store')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((envelope) => {
        if (envelope.type !== 'files-changed') return;
        const path = this.current();
        if (
          path !== undefined &&
          eventProjectOf(envelope.data) === this.projectId() &&
          changedPathsOf(envelope.data).includes(path)
        ) {
          this.readText(this.projectId(), path);
        }
      });

    this.events.reconcile$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.readText(this.projectId(), this.current());
      });

    // Send disables its button, and the focus it held goes to the page: after each render it returns to the open sheet.
    afterEveryRender(
      () => {
        const active = this.document.activeElement;
        if (active === null || active === this.document.body) {
          this.focusSheet();
        }
      },
      { injector: this.injector },
    );
    this.destroyRef.onDestroy(() => this.unlockScroll());

    // On a phone the selected chapter chip is kept in view as the chapter changes.
    afterRenderEffect(() => {
      const path = this.current();
      if (!this.phone() || path === undefined) return;
      const chip = this.host.nativeElement.querySelector<HTMLElement>(
        '[data-chapter][aria-current="page"]',
      );
      if (chip !== null && typeof chip.scrollIntoView === 'function') {
        chip.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    });
  }

  /** A suggestion chip puts its prompt in the message box. Nothing is sent. */
  protected suggest(prompt: WritingPrompt): void {
    this.draft.set({ text: prompt.prompt(this.displayTitle()) });
  }

  /**
   * An empty book: the request for its first chapter goes in the message box, and the author sends it. On a phone the
   * assistant sheet opens, so the request is seen.
   */
  protected askForFirstChapter(): void {
    this.draft.set({ text: firstChapterPrompt(this.activeBook.title()) });
    if (this.phone()) this.openSheet();
  }

  /** Retries the book's reads and the text on screen. */
  protected retry(): void {
    this.book.refresh();
    this.readText(this.projectId(), this.current());
  }

  /** Escape closes the phone's sheet, wherever the focus is. */
  protected onEscape(): void {
    if (this.phone()) this.closeSheet();
  }

  /** Opens the phone's assistant sheet, with focus on its Close button. The page behind does not scroll. */
  protected openSheet(): void {
    this.sheetOpen.set(true);
    this.lockScroll();
    afterNextRender(() => this.closeButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  /** Closes the phone's assistant sheet, returns focus to the Ask button, and lets the page scroll again. */
  protected closeSheet(): void {
    if (!this.sheetOpen()) return;
    this.sheetOpen.set(false);
    this.unlockScroll();
    afterNextRender(() => this.askButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  /** Focus that leaves the open sheet for nothing (a tap on plain text) comes back to the sheet. */
  protected keepFocus(event: FocusEvent): void {
    if (event.relatedTarget === null) this.focusSheet();
  }

  private focusSheet(): void {
    if (!this.phone() || !this.sheetOpen()) return;
    this.sheetElement()?.nativeElement.focus();
  }

  private lockScroll(): void {
    if (this.savedOverflow !== undefined) return;
    const body = this.document.body;
    this.savedOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
  }

  private unlockScroll(): void {
    if (this.savedOverflow === undefined) return;
    this.document.body.style.overflow = this.savedOverflow;
    this.savedOverflow = undefined;
  }

  /** Whether a path is a chapter of the book. Nothing is a chapter until the manuscript is read. */
  private isChapter(path: string): boolean {
    return (
      this.manuscript().status === 'ready' &&
      this.chapters().some((entry) => entry.path === path)
    );
  }

  /** The project changed: a `path` of the URL is dropped, since it named a chapter of the other book. */
  private leaveOtherBook(project: string | undefined): void {
    const previous = this.shownProject;
    this.shownProject = project;
    if (
      previous === undefined ||
      project === undefined ||
      previous === project ||
      this.queryPath() === undefined
    ) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { path: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Reads the text of a chapter. The previous read is dropped, and a reply for another chapter is not kept. */
  private readText(
    project: string | undefined,
    path: string | undefined,
  ): void {
    this.readSubscription?.unsubscribe();
    this.readSubscription = undefined;
    if (project === undefined || path === undefined) return;
    const shown = this.reading();
    // A refresh keeps the text on screen until the new text arrives.
    const keep = shown?.path === path && shown.state.status === 'ready';
    if (!keep) {
      this.reading.set({ path, state: { status: 'loading' } });
    }
    this.readSubscription = this.api
      .get(projectFilePath(project), readCopy, { path })
      .subscribe({
        next: (file) =>
          this.takeText(path, { status: 'ready', value: file.content }),
        error: (error: unknown) =>
          this.takeText(path, { status: 'error', message: messageOf(error) }),
      });
  }

  private takeText(path: string, state: ReadState<string>): void {
    if (path !== this.current()) return;
    this.reading.set({ path, state });
  }
}
