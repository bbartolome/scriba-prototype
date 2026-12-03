import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveProjectSignal, AssistantReadiness } from '../../shell';
import { ActiveBook } from '../../shell/active-book';
import { BookState, type ReadState } from './book-state';
import { type HomeFacts, homeSteps } from './home-steps';
import { lastChapterOf } from './last-chapter';
import { FIRST_CHAPTER_ASK } from './writing-prompts';
import {
  chatPath,
  filesPath,
  graphsPath,
  manuscriptPath,
  reviewPath,
  writingPath,
} from './studio-links';

/** The page's view of one step: its text, where it goes, and its completion and highlight. */
interface StepView {
  readonly title: string;
  readonly detail: string;
  readonly href: string;
  readonly done: boolean;
  readonly next: boolean;
}

/** The value of a read that is ready, or undefined while it is loading or after it failed. */
function readyValue<T>(state: ReadState<T>): T | undefined {
  return state.status === 'ready' ? state.value : undefined;
}

/**
 * The project's Home (`/projects/:projectId/home`): the book's words and chapters, a Continue writing button,
 * and five steps. A step is done only when its fact is read and says so; steps 4 and 5 are never done. The
 * highlighted step is the rule of home-steps.ts. A read that is loading or failed claims nothing.
 */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  styles: `
    :host {
      display: block;
    }
    .home {
      display: grid;
      gap: 16px;
      max-width: 760px;
      margin: 0 auto;
      padding: 16px;
      min-width: 0;
    }
    .hero {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      align-items: center;
      justify-content: space-between;
      padding: 24px;
      border-radius: 24px;
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .hero h1 {
      margin: 4px 0;
      font-size: 28px;
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .hero p,
    .muted {
      margin: 0;
    }
    .solid {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 10px 20px;
      border-radius: 999px;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      font-weight: 600;
      text-decoration: none;
    }
    h2 {
      margin: 8px 0 0;
      font-size: 20px;
    }
    ol {
      display: grid;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .step {
      display: flex;
      gap: 14px;
      align-items: center;
      min-height: 56px;
      padding: 12px 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 16px;
      color: inherit;
      text-decoration: none;
    }
    .step.next {
      border: 2px solid var(--mat-sys-primary);
    }
    .num {
      display: grid;
      flex: none;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--mat-sys-surface-container-highest);
      font-weight: 700;
    }
    .done .num {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .text {
      display: grid;
      min-width: 0;
    }
    .text small {
      color: var(--mat-sys-on-surface-variant);
    }
    .tag {
      margin-left: auto;
      flex: none;
      font-size: 12px;
      color: var(--mat-sys-on-surface-variant);
    }
    .more {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .empty {
      display: grid;
      gap: 8px;
    }
    .empty p {
      margin: 0;
    }
    .empty a {
      color: var(--mat-sys-primary);
    }
    .pill {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 8px 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      color: inherit;
      text-decoration: none;
    }
    .alert {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin: 0;
      padding: 12px;
      border-radius: 12px;
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    button {
      min-height: 44px;
      padding: 0 14px;
      border: 1px solid currentColor;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
  `,
  template: `
    @if (paths(); as links) {
      <div class="home">
        <section class="hero" aria-labelledby="home-title">
          <div>
            @if (manuscript().status === 'ready') {
              <p>
                {{ words() }} words · {{ chapterCount() }}
                {{ chapterCount() === 1 ? 'chapter' : 'chapters' }}
              </p>
            } @else if (manuscript().status === 'error') {
              <p>The word count is not available.</p>
            } @else {
              <p aria-busy="true">Counting your words…</p>
            }
            <h1 id="home-title">{{ bookTitle() }}</h1>
            @if (resumePath() === undefined) {
              <p>Start with your first chapter.</p>
            } @else {
              <p>Pick up where you left off.</p>
            }
          </div>
          <a
            class="solid"
            [routerLink]="links.write"
            [queryParams]="resumeQuery()"
          >
            Continue writing
          </a>
        </section>

        @if (manuscript().status === 'error') {
          <p class="alert" role="alert">
            {{ manuscriptMessage() }}
            <button type="button" (click)="retry()">Try again</button>
          </p>
        } @else if (manuscript().status === 'ready' && chapterCount() === 0) {
          <div class="empty">
            <p class="muted">
              Your book has no chapters yet. Ask the assistant to write the
              first one, then accept its suggestion in
              <a [routerLink]="links.review">Review</a>.
            </p>
            @if (assistantMissing()) {
              <p class="muted">
                The assistant needs an AI model first.
                <a routerLink="/providers">Connect one in AI models</a>.
              </p>
            }
            <p class="more">
              <a
                class="pill"
                [routerLink]="links.write"
                [queryParams]="askQuery"
                >Ask for the first chapter</a
              >
            </p>
          </div>
        }

        <h2>What to do next</h2>
        <ol>
          @for (step of steps(); track step.title; let i = $index) {
            <li>
              <a
                class="step"
                [class.done]="step.done"
                [class.next]="step.next"
                [routerLink]="step.href"
              >
                <span class="num" aria-hidden="true">{{
                  step.done ? '✓' : i + 1
                }}</span>
                <span class="text">
                  <b>{{ step.title }}</b>
                  <small>{{ step.detail }}</small>
                </span>
                <span class="tag">
                  @if (step.done) {
                    Done
                  } @else if (step.next) {
                    Next
                  }
                </span>
              </a>
            </li>
          }
        </ol>

        @if (failed()) {
          <p class="alert" role="alert">
            Some of these checks failed.
            <button type="button" (click)="retry()">Try again</button>
          </p>
        }

        <div class="more">
          <a class="pill" [routerLink]="links.files">All pages and notes</a>
          <a class="pill" [routerLink]="links.graphs">Story maps</a>
        </div>
      </div>
    }
  `,
})
export class HomePage {
  private readonly book = inject(BookState);
  private readonly readiness = inject(AssistantReadiness);
  private readonly activeBook = inject(ActiveBook);
  private readonly openProject = inject(ActiveProjectSignal).projectId;

  /**
   * The chapter the writing view last showed for the open project, when the book still has it: Continue writing
   * opens it. Otherwise (none kept, or the chapter is gone) it is undefined, and Continue writing opens the first.
   */
  protected readonly resumePath = computed<string | undefined>(() => {
    const id = this.openProject();
    const last = id === undefined ? undefined : lastChapterOf(id);
    const chapters = readyValue(this.manuscript())?.entries ?? [];
    return last !== undefined && chapters.some((file) => file.path === last)
      ? last
      : undefined;
  });
  /** The `path` query of Continue writing: the resumed chapter, or none for the first. */
  protected readonly resumeQuery = computed(() => {
    const path = this.resumePath();
    return path === undefined ? undefined : { path };
  });

  /** The writing view's query that puts the first chapter's request in the message box (SHL-29 rework). */
  protected readonly askQuery = { ask: FIRST_CHAPTER_ASK };

  /** The links of the open project, or none when no project is open (the page is not shown then). */
  protected readonly paths = computed(() => {
    const id = this.openProject();
    return id === undefined
      ? undefined
      : {
          write: writingPath(id),
          files: filesPath(id),
          graphs: graphsPath(id),
          chat: chatPath(id),
          review: reviewPath(id),
          manuscript: manuscriptPath(id),
        };
  });

  protected readonly manuscript = this.book.manuscript;
  protected readonly chapterCount = computed(
    () => readyValue(this.manuscript())?.entries.length ?? 0,
  );
  protected readonly words = computed(
    () => readyValue(this.manuscript())?.totals.manuscript ?? 0,
  );
  protected readonly bookTitle = computed(
    () => this.activeBook.title() ?? 'Your book',
  );
  protected readonly manuscriptMessage = computed(() => {
    const state = this.manuscript();
    return state.status === 'error'
      ? state.message
      : 'Your book could not be read.';
  });

  /** True when the assistant has no AI model, so a request to it cannot be answered yet. */
  protected readonly assistantMissing = computed(
    () => this.readiness.state() === 'not-connected',
  );

  /** The facts the steps are decided by: `undefined` where a read has not answered. */
  private readonly facts = computed<HomeFacts>(() => ({
    assistant: this.readiness.state(),
    words: readyValue(this.manuscript())?.totals.manuscript,
    conversations: readyValue(this.book.conversations()),
    pending: readyValue(this.book.pending()),
  }));

  /** True when a read the steps depend on has failed, so the page offers a retry. */
  protected readonly failed = computed(
    () =>
      this.book.conversations().status === 'error' ||
      this.book.pending().status === 'error' ||
      (this.readiness.answered() && this.readiness.state() === 'unknown'),
  );

  protected readonly steps = computed<StepView[]>(() => {
    const links = this.paths();
    if (links === undefined) return [];
    const facts = this.facts();
    const states = homeSteps(facts);
    const at = (index: number) => states[index] ?? { done: false, next: false };
    return [
      {
        title: 'Connect your AI model',
        detail: assistantDetail(facts.assistant, this.readiness.answered()),
        href: '/providers',
        ...at(0),
      },
      {
        title: 'Write your chapters',
        detail:
          facts.words === undefined
            ? this.manuscript().status === 'error'
              ? 'Could not count the words.'
              : 'Counting words…'
            : `${facts.words} words so far`,
        href: links.write,
        ...at(1),
      },
      {
        title: 'Get help from the assistant',
        detail: readDetail(
          this.book.conversations(),
          'Brainstorm, rewrite or ask for a critique.',
          'Checking the conversations…',
          'Could not check the conversations.',
        ),
        href: links.chat,
        ...at(2),
      },
      {
        title: 'Review suggestions',
        detail: pendingDetail(this.book.pending()),
        href: links.review,
        ...at(3),
      },
      {
        title: 'Export your book',
        detail: 'PDF, EPUB, Word or Markdown',
        href: links.manuscript,
        ...at(4),
      },
    ];
  });

  /** Reads everything again: the book, the suggestions, the conversations and the assistant. */
  protected retry(): void {
    this.book.refresh();
    this.readiness.refresh();
  }
}

/** The assistant step's detail: what is known, or that it is still being checked. */
function assistantDetail(
  state: HomeFacts['assistant'],
  answered: boolean,
): string {
  if (state === 'connected') return 'Connected. The assistant can answer.';
  if (state === 'not-connected') {
    return 'The assistant cannot answer until this works.';
  }
  return answered
    ? 'Could not check the assistant.'
    : 'Checking the assistant…';
}

/** A count's step detail: the text of the step when it is known, or the loading and error texts. */
function readDetail<T>(
  state: ReadState<T>,
  text: string,
  loading: string,
  failed: string,
): string {
  if (state.status === 'ready') return text;
  return state.status === 'error' ? failed : loading;
}

/** The suggestions step's detail: how many wait, or that none do, or that they are not known. */
function pendingDetail(state: ReadState<number>): string {
  if (state.status === 'ready') {
    return state.value > 0
      ? `${state.value} waiting for you`
      : 'Nothing waiting right now.';
  }
  return state.status === 'error'
    ? 'Could not check the suggestions.'
    : 'Checking the suggestions…';
}
