import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { Router } from '@angular/router';
import {
  PROJECT_FOLDER_NAME_PATTERN,
  slugFromTitle,
  type NewProjectRequest,
  type ProjectSummary,
  type Sample,
} from '@bbartolome/scriba-contracts/project-store';
import { Observable } from 'rxjs';
import { API_CLIENT, ApiError, PageFrame } from '../../shell';
import {
  ACTIVE_PROJECT_PATH,
  activeCopy,
  issueLines,
  PROJECT_IMPORT_PATH,
  PROJECT_NEW_PATH,
  PROJECT_START_FROM_SAMPLE_PATH,
  projectSummaryCopy,
  SAMPLES_PATH,
  sampleListCopy,
} from './project-store-contract';
import { messageOf, ProjectsState } from './projects-state';

/** A refusal as the page shows it: the server's message, then one line per issue. */
interface Problem {
  message: string;
  details: string[];
}

/** The kinds of book the form offers. Each is a built-in genre pack, so its name is the pack's. */
const KINDS = [
  {
    id: 'fiction',
    label: 'Fiction',
    about: 'Stories and novels, with tools for characters and scenes.',
  },
  {
    id: 'nonfiction',
    label: 'Nonfiction',
    about: 'Arguments, research and sources.',
  },
] as const;

type KindId = (typeof KINDS)[number]['id'];

/** The default kind. The server gives a book without a genre pack the nonfiction pack, so this is the same book. */
const DEFAULT_KIND: KindId = 'nonfiction';

const FOLDER_RULE =
  'A folder name uses lower-case letters, digits and hyphens, and starts with a letter or a digit.';

/**
 * What the folder line of the new-book form shows. `name` is the folder the server will save under, the same
 * name the API derives (or the author's own). `empty` and `unnamed` show no name, because none is known.
 */
type FolderPreview =
  | { readonly kind: 'empty' }
  | { readonly kind: 'unnamed' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'name'; readonly name: string; readonly taken: boolean };

function problemOf(error: unknown): Problem {
  if (error instanceof ApiError) {
    return { message: error.message, details: issueLines(error.details) };
  }
  return { message: messageOf(error), details: [] };
}

/**
 * The Your books page at `/projects`. It lists the library's books, each with the action its status allows:
 * Open (which makes it the active book and opens its chat), or Import for a folder that is not a book yet.
 * Below the list, "Start a new book" creates one from a title, a kind of book and, under More options, an
 * optional folder name and genre pack. "Or explore a sample" creates one from a shipped sample.
 */
@Component({
  imports: [MatButton, PageFrame],
  selector: 'app-project-picker',
  styles: `
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }

    .book {
      flex: 1 1 12rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    code {
      margin-left: 4px;
      font-size: 12px;
      overflow-wrap: anywhere;
    }

    .badge {
      display: inline-block;
      margin-left: 4px;
      padding: 0 8px;
      border-radius: 999px;
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      font-size: 12px;
    }

    .hint {
      margin: 4px 0 0;
      color: var(--mat-sys-on-surface-variant);
      font-size: 14px;
    }

    .problem {
      color: var(--mat-sys-error);
      font-weight: 500;
    }

    section {
      margin: 0 0 32px;
    }

    form {
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-width: 36rem;
    }

    label,
    fieldset {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }

    input[type='text'] {
      box-sizing: border-box;
      width: 100%;
      min-height: 44px;
      padding: 8px 12px;
      font: inherit;
      font-size: 16px;
    }

    legend {
      margin-bottom: 4px;
      font-weight: 500;
    }

    .choices {
      display: grid;
      gap: 8px;
    }

    /* A card is a label, so the column rule for label and fieldset above must be turned back to a row here. */
    .choice {
      display: flex;
      flex-direction: row;
      align-items: flex-start;
      gap: 12px;
      min-height: 44px;
      padding: 12px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      cursor: pointer;
    }

    .choice.selected {
      border: 2px solid var(--mat-sys-primary);
      padding: 11px;
    }

    .choice:focus-within {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }

    .choice input {
      width: 20px;
      height: 20px;
      margin-top: 2px;
      flex: 0 0 auto;
      accent-color: var(--mat-sys-primary);
    }

    .choice span {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    details {
      max-width: 36rem;
    }

    summary {
      min-height: 44px;
      display: flex;
      align-items: center;
      cursor: pointer;
    }

    summary::before {
      content: '▸';
      flex: none;
      margin-right: 8px;
      color: var(--mat-sys-primary);
    }

    details[open] > summary::before {
      content: '▾';
    }

    details > div {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding-top: 8px;
    }

    button[mat-flat-button],
    button[mat-button] {
      min-height: 44px;
    }

    [tabindex='-1']:focus {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
  `,
  template: `
    <app-page-frame
      heading="Your books"
      help="Open a book, start a new one, or explore a sample."
    >
      <section aria-labelledby="books-heading" [attr.aria-busy]="busy()">
        <h2 id="books-heading">Books</h2>
        @if (listProblem(); as problem) {
          <div role="alert" tabindex="-1" class="problem" #listAlert>
            <p>{{ problem.message }}</p>
            @if (problem.details.length > 0) {
              <ul>
                @for (line of problem.details; track $index) {
                  <li>{{ line }}</li>
                }
              </ul>
            }
          </div>
        }
        @if (state.failure(); as message) {
          <p role="alert" class="problem">{{ message }}</p>
          <p>
            <button mat-button type="button" (click)="reread()">
              Try again
            </button>
          </p>
        } @else if (state.projects(); as list) {
          @if (list.length === 0) {
            <p>No books yet. Start one below, or explore a sample.</p>
          }
          <ul>
            @for (project of list; track project.id) {
              <li>
                <div class="book">
                  <strong>{{ project.title || project.id }}</strong>
                  <code>{{ project.id }}</code>
                  @if (project.active) {
                    <span class="badge">Open now</span>
                  }
                  @if (statusLine(project); as line) {
                    <p class="hint">{{ line }}</p>
                  }
                </div>
                @if (project.status === 'ok' && !project.active) {
                  <button
                    mat-button
                    type="button"
                    [attr.aria-label]="'Open ' + (project.title || project.id)"
                    (click)="activate(project.id)"
                  >
                    Open
                  </button>
                }
                @if (isImportable(project)) {
                  <button
                    mat-button
                    type="button"
                    [attr.aria-label]="'Import ' + project.id"
                    (click)="importProject(project.id)"
                  >
                    Import
                  </button>
                }
              </li>
            }
          </ul>
        } @else {
          <p role="status">Loading your books</p>
        }
        @if (importedLine(); as line) {
          <p role="status" tabindex="-1" class="hint" #importStatus>
            {{ line }}
          </p>
        }
        @if (createdLine(); as line) {
          <p role="status" tabindex="-1" class="hint" #createdStatus>
            {{ line }}
          </p>
        }
      </section>

      <section aria-labelledby="new-heading">
        <h2 id="new-heading">Start a new book</h2>
        <form
          aria-labelledby="new-heading"
          (submit)="create($event)"
          novalidate
        >
          <label>
            Title
            <input
              type="text"
              name="title"
              required
              aria-describedby="title-hint"
              autocomplete="off"
              [value]="title()"
              (input)="title.set(valueOf($event))"
            />
          </label>
          <span class="hint" id="title-hint">
            The only thing you have to fill in.
          </span>

          <fieldset>
            <legend>Kind of book</legend>
            <div class="choices">
              @for (kind of kinds; track kind.id) {
                <label class="choice" [class.selected]="bookKind() === kind.id">
                  <input
                    type="radio"
                    name="kind"
                    [value]="kind.id"
                    [checked]="bookKind() === kind.id"
                    (change)="bookKind.set(kind.id)"
                  />
                  <span>
                    <strong>{{ kind.label }}</strong>
                    <span class="hint">{{ kind.about }}</span>
                  </span>
                </label>
              }
            </div>
          </fieldset>

          <p class="hint" id="folder-preview" aria-live="polite">
            {{ folderLine() }}
          </p>

          <details>
            <summary>More options</summary>
            <div>
              <label>
                Folder name (optional)
                <input
                  type="text"
                  name="folderName"
                  autocomplete="off"
                  aria-describedby="folder-hint"
                  [value]="folderName()"
                  (input)="folderName.set(valueOf($event))"
                />
              </label>
              <span class="hint" id="folder-hint">
                Leave it blank to use the folder name shown above.
                {{ folderRule }}
              </span>
              <label>
                Genre pack (advanced)
                <input
                  type="text"
                  name="genrePack"
                  autocomplete="off"
                  aria-describedby="genre-hint"
                  [value]="genrePack()"
                  (input)="genrePack.set(valueOf($event))"
                />
              </label>
              <span class="hint" id="genre-hint">
                Leave it blank to use the kind of book above. A name typed here
                is sent as it is, in place of the kind.
              </span>
            </div>
          </details>

          @if (createProblem(); as problem) {
            <div role="alert" tabindex="-1" class="problem" #createAlert>
              <p>{{ problem.message }}</p>
              @if (problem.details.length > 0) {
                <ul>
                  @for (line of problem.details; track $index) {
                    <li>{{ line }}</li>
                  }
                </ul>
              }
            </div>
          }

          <div>
            <button mat-flat-button type="submit">Create book</button>
          </div>
        </form>
      </section>

      <section aria-labelledby="samples-heading">
        <h2 id="samples-heading">Or explore a sample</h2>
        <p class="hint">A small finished example to poke around in.</p>
        @if (samplesFailure(); as message) {
          <p role="alert" class="problem">{{ message }}</p>
        }
        @if (sampleProblem(); as problem) {
          <div role="alert" tabindex="-1" class="problem" #sampleAlert>
            <p>{{ problem.message }}</p>
            @if (problem.details.length > 0) {
              <ul>
                @for (line of problem.details; track $index) {
                  <li>{{ line }}</li>
                }
              </ul>
            }
          </div>
        }
        @for (sample of samples(); track sample.id) {
          <section [attr.aria-labelledby]="'sample-' + sample.id">
            <h3 [id]="'sample-' + sample.id">{{ sample.title }}</h3>
            <p>{{ sample.description }}</p>
            @if (opened() === sample.id) {
              <form
                [attr.aria-label]="'Start from ' + sample.title"
                (submit)="
                  startFromSample(
                    $event,
                    sample,
                    sampleFolder.value,
                    sampleTitle.value
                  )
                "
              >
                <label>
                  Folder name
                  <input
                    type="text"
                    name="folderName"
                    #sampleFolder
                    [value]="sample.id"
                    required
                  />
                </label>
                <label>
                  Title
                  <input
                    type="text"
                    name="title"
                    #sampleTitle
                    [value]="sample.title"
                    required
                  />
                </label>
                <div>
                  <button mat-flat-button type="submit">
                    Create from sample
                  </button>
                </div>
              </form>
            } @else {
              <button
                mat-button
                type="button"
                [attr.aria-label]="'Start from this sample: ' + sample.title"
                (click)="open(sample.id)"
              >
                Start from this sample
              </button>
            }
          </section>
        }
      </section>
    </app-page-frame>
  `,
})
export class ProjectPicker {
  private readonly api = inject(API_CLIENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  protected readonly state = inject(ProjectsState);

  /** The kinds the form offers, in the order it shows them. */
  protected readonly kinds = KINDS;
  /** The rule a typed folder name must follow, shown under the field. */
  protected readonly folderRule = FOLDER_RULE;

  protected readonly samples = signal<Sample[]>([]);
  protected readonly samplesFailure = signal<string | undefined>(undefined);
  protected readonly opened = signal<string | undefined>(undefined);
  protected readonly busy = signal(false);

  /** The new-book form's fields, read as text. */
  protected readonly title = signal('');
  protected readonly bookKind = signal<KindId>(DEFAULT_KIND);
  protected readonly folderName = signal('');
  protected readonly genrePack = signal('');

  /** Problems of each part of the page, so each shows beside the action that failed. */
  protected readonly listProblem = signal<Problem | undefined>(undefined);
  protected readonly createProblem = signal<Problem | undefined>(undefined);
  protected readonly sampleProblem = signal<Problem | undefined>(undefined);
  /** The line after an import, or undefined. */
  protected readonly importedLine = signal<string | undefined>(undefined);
  /** The line for a book that was made but could not be opened (the list has it; its Open button opens it). */
  protected readonly createdLine = signal<string | undefined>(undefined);

  private readonly listAlert = viewChild<ElementRef<HTMLElement>>('listAlert');
  private readonly createAlert =
    viewChild<ElementRef<HTMLElement>>('createAlert');
  private readonly sampleAlert =
    viewChild<ElementRef<HTMLElement>>('sampleAlert');
  private readonly importStatus =
    viewChild<ElementRef<HTMLElement>>('importStatus');
  private readonly createdStatus =
    viewChild<ElementRef<HTMLElement>>('createdStatus');
  /** The folder field of the open sample form: at most one form is open, so at most one field. */
  private readonly sampleFolders =
    viewChildren<ElementRef<HTMLInputElement>>('sampleFolder');

  /** The ids of the books in the list, as read. Undefined until the list has answered. */
  private readonly listedIds = computed(() => {
    const list = this.state.projects();
    return list === undefined ? undefined : new Set(list.map((p) => p.id));
  });

  /** The folder the server will save the new book under, or why none is known yet. */
  protected readonly folder = computed<FolderPreview>(() => {
    const typed = this.folderName().trim();
    const titled = this.title().trim();
    if (typed === '' && titled === '') return { kind: 'empty' };
    const name = typed !== '' ? typed : slugFromTitle(titled);
    if (name === undefined) return { kind: 'unnamed' };
    if (!PROJECT_FOLDER_NAME_PATTERN.test(name)) return { kind: 'invalid' };
    return {
      kind: 'name',
      name,
      taken: this.listedIds()?.has(name) === true,
    };
  });

  /** The folder line under the kind of book. It says the name only when the server would use it. */
  protected readonly folderLine = computed<string>(() => {
    const folder = this.folder();
    switch (folder.kind) {
      case 'empty':
        return 'The folder name appears here once you give a title.';
      case 'unnamed':
        return 'This title makes no folder name. Name the folder under More options.';
      case 'invalid':
        return `The folder name is not valid. ${FOLDER_RULE}`;
      case 'name':
        return folder.taken
          ? `A book already uses the folder “${folder.name}”, so saving would be refused. Change the title, or name another folder under More options.`
          : `It will be saved in a folder called “${folder.name}”.`;
    }
  });

  constructor() {
    this.state.read(this.destroyRef);
    this.api
      .get(SAMPLES_PATH, sampleListCopy)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.samples.set(list),
        error: (error: unknown) => this.samplesFailure.set(messageOf(error)),
      });
  }

  /** Import is offered for a folder that is not yet a valid book: an invalid or an importable one. */
  protected isImportable(project: ProjectSummary): boolean {
    return project.status === 'invalid' || project.status === 'importable';
  }

  /** The plain line a list entry shows under its name, for each status. Undefined when none is needed. */
  protected statusLine(project: ProjectSummary): string | undefined {
    switch (project.status) {
      case 'ok':
        return undefined;
      case 'importable':
        return 'This folder is not a book yet. Import it to add it to Scriba.';
      case 'invalid':
        return `This book cannot be opened: ${project.error ?? 'its project.yaml is not valid.'}`;
      case 'too-new':
        return 'This book was made by a newer Scriba, so this Scriba cannot open it.';
    }
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** Reads the list again after a failed read. */
  protected reread(): void {
    this.state.read(this.destroyRef);
  }

  /** Creates a book from the form. The title is required; the folder name and genre pack are optional. */
  protected create(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    const title = this.title().trim();
    if (title === '') {
      this.refuse('createProblem', 'Give the book a title.');
      return;
    }
    const folder = this.folderName().trim();
    if (folder !== '' && !PROJECT_FOLDER_NAME_PATTERN.test(folder)) {
      this.refuse('createProblem', FOLDER_RULE);
      return;
    }
    const pack = this.genrePack().trim();
    const body: NewProjectRequest = {
      title,
      genrePack: pack !== '' ? pack : this.bookKind(),
    };
    if (folder !== '') body.folderName = folder;
    this.createdLine.set(undefined);
    this.submit(
      this.api.post(PROJECT_NEW_PATH, body, projectSummaryCopy),
      'createProblem',
      (summary) =>
        this.activate(summary.id, {
          title: summary.title || summary.id,
          from: 'form',
        }),
    );
  }

  /** Opens the form of one sample card. Its folder name field takes the focus. */
  protected open(sampleId: string): void {
    if (this.busy()) return;
    this.opened.set(sampleId);
    afterNextRender(() => this.sampleFolders()[0]?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  /** Start from sample: the folder name and the title the author filled in. */
  protected startFromSample(
    event: Event,
    sample: Sample,
    folderName: string,
    title: string,
  ): void {
    event.preventDefault();
    if (this.busy()) return;
    const folder = folderName.trim();
    if (!PROJECT_FOLDER_NAME_PATTERN.test(folder)) {
      this.refuse('sampleProblem', FOLDER_RULE);
      return;
    }
    this.createdLine.set(undefined);
    this.submit(
      this.api.post(
        PROJECT_START_FROM_SAMPLE_PATH,
        { sampleId: sample.id, folderName: folder, title: title.trim() },
        projectSummaryCopy,
      ),
      'sampleProblem',
      (summary) =>
        this.activate(summary.id, {
          title: summary.title || summary.id,
          from: 'sample',
        }),
    );
  }

  /** Import lists the folder as a book; it does not open it. The list is read again. */
  protected importProject(projectId: string): void {
    if (this.busy()) return;
    this.importedLine.set(undefined);
    this.submit(
      this.api.post(PROJECT_IMPORT_PATH, { projectId }, projectSummaryCopy),
      'listProblem',
      (summary) => {
        this.importedLine.set(
          `${summary.title || summary.id} is in your books. Open it when you are ready.`,
        );
        this.state.read(this.destroyRef);
        afterNextRender(() => this.importStatus()?.nativeElement.focus(), {
          injector: this.injector,
        });
      },
    );
  }

  /**
   * Makes the book active, then opens its Home (SHL-26). A book the author just made (`created`) that cannot be
   * made active stays here with its own line (see `createdNotOpened`); an open or switch shows the list's refusal.
   */
  protected activate(projectId: string, created?: CreatedBook): void {
    if (this.busy()) return;
    this.submit(
      this.api.post(ACTIVE_PROJECT_PATH, { projectId }, activeCopy),
      created === undefined ? 'listProblem' : undefined,
      () => {
        void this.router.navigateByUrl(
          `/projects/${encodeURIComponent(projectId)}/home`,
        );
      },
      (error) => {
        if (created !== undefined) this.createdNotOpened(created, error);
      },
    );
  }

  /** Shows a refusal made before any request, in the part of the page that holds it, and moves focus to it. */
  private refuse(part: ProblemPart, message: string): void {
    this.setProblem(part, { message, details: [] });
  }

  /**
   * Sends one request. Its refusal is shown in the given part, unless the part is undefined: then the caller
   * shows it (a book that was made but not opened has its own line). The request is cancelled with the page.
   */
  private submit<T>(
    source: Observable<T>,
    part: ProblemPart | undefined,
    onAnswer: (answer: T) => void,
    onFailure: (error: unknown) => void = () => undefined,
  ): void {
    this.busy.set(true);
    if (part !== undefined) this.clearProblem(part);
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (answer) => {
        this.busy.set(false);
        onAnswer(answer);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (part !== undefined) this.setProblem(part, problemOf(error));
        onFailure(error);
      },
    });
  }

  /**
   * The book was made, but it could not be made active. Its line says so and points to its Open button in
   * the list, the form (or the sample form) is cleared, and the line takes the focus. Nothing reads as a failed
   * create, so the folder preview does not claim the folder is taken.
   */
  private createdNotOpened(created: CreatedBook, error: unknown): void {
    this.createdLine.set(
      `${created.title} was created, but it could not be opened: ${problemOf(error).message} ` +
        'It is in Books above; its Open button opens it.',
    );
    if (created.from === 'form') {
      this.title.set('');
      this.folderName.set('');
      this.genrePack.set('');
      this.bookKind.set(DEFAULT_KIND);
    } else {
      this.opened.set(undefined);
    }
    this.state.read(this.destroyRef);
    afterNextRender(() => this.createdStatus()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  private setProblem(part: ProblemPart, problem: Problem): void {
    this.problemSignal(part).set(problem);
    afterNextRender(() => this.alertOf(part)?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  private clearProblem(part: ProblemPart): void {
    this.problemSignal(part).set(undefined);
  }

  private problemSignal(part: ProblemPart) {
    switch (part) {
      case 'listProblem':
        return this.listProblem;
      case 'createProblem':
        return this.createProblem;
      case 'sampleProblem':
        return this.sampleProblem;
    }
  }

  private alertOf(part: ProblemPart): ElementRef<HTMLElement> | undefined {
    switch (part) {
      case 'listProblem':
        return this.listAlert();
      case 'createProblem':
        return this.createAlert();
      case 'sampleProblem':
        return this.sampleAlert();
    }
  }
}

type ProblemPart = 'listProblem' | 'createProblem' | 'sampleProblem';

/** A book the author just made: its title, and whether the new-book form or a sample made it. */
interface CreatedBook {
  readonly title: string;
  readonly from: 'form' | 'sample';
}
