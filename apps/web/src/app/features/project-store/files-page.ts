import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { FileEntry } from '@bbartolome/scriba-contracts/project-store';
import {
  catchError,
  distinctUntilChanged,
  EMPTY,
  filter,
  map,
  type Observable,
  of,
  Subject,
  switchMap,
} from 'rxjs';
import {
  ActiveProjectSignal,
  API_CLIENT,
  ApiError,
  DeviceClassService,
  EditorLayout,
  MarkdownPreview,
  PHONE_QUERY,
  PROJECT_CONTROL_STYLES,
  type SaveState,
  SSE_CLIENT,
} from '../../shell';
import { projectFilePath, readCopy } from '../../shell/project-store-copies';
import { fileListCopy, projectFilesPath } from './files-contract';
import { SearchPanel } from './search-panel';
import { VersionHistory } from './version-history';
import { isTopLevelDraftPath } from './versions-contract';

/** One row of the tree: a file or a directory. `depth` is the number of parent directories. */
interface Row {
  readonly path: string;
  readonly name: string;
  readonly depth: number;
  readonly kind: FileEntry['kind'];
}

/**
 * The file the editor shows: structurally the Shell's `EditorReference`, which the barrel does not
 * export. Its `path` is a project-relative path, as `FileReference` is.
 */
interface FileTarget {
  readonly projectId: string;
  readonly path: string;
}

/** The answer of a read, or the message to show for its failure. */
type Outcome<T> = { ok: true; value: T } | { ok: false; message: string };

// The project root is `.`; the list is recursive, so one request gives the whole tree.
const LIST_PARAMS: Record<string, string> = { path: '.', recursive: 'true' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStrings(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

/** The data of a files-changed event, when it has the shape of filesChangedDataSchema. */
function changeOf(
  data: unknown,
): { projectId: string; paths: string[] } | undefined {
  if (!isRecord(data)) return undefined;
  const { projectId, paths } = data;
  if (typeof projectId !== 'string' || !isStrings(paths)) return undefined;
  return { projectId, paths };
}

/**
 * Compares two paths segment by segment. The server sorts whole strings, where `-` sorts before `/`,
 * so `drafts-old` would fall between `drafts` and `drafts/ch1.md`; comparing segments keeps a
 * directory's children after it.
 */
function compareSegments(a: readonly string[], b: readonly string[]): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const x = a[i] ?? '';
    const y = b[i] ?? '';
    if (x !== y) return x < y ? -1 : 1;
  }
  return a.length - b.length;
}

/** The tree's rows: dot-entries dropped, sorted by segment, one flat list indented by depth. */
function rowsOf(entries: readonly FileEntry[]): Row[] {
  return entries
    .map((entry) => ({ entry, segments: entry.path.split('/') }))
    .filter(({ segments }) =>
      segments.every((segment) => segment !== '' && !segment.startsWith('.')),
    )
    .sort((a, b) => compareSegments(a.segments, b.segments))
    .map(({ entry, segments }) => ({
      path: entry.path,
      name: segments[segments.length - 1] ?? entry.path,
      depth: segments.length - 1,
      kind: entry.kind,
    }));
}

/** The message of a failed read: an ApiError's own message, or the fallback for any other error. */
function failureMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The request failed.';
}

/** The `offset` query parameter (a search result's passage) when it is an integer >= 0, else undefined. */
function offsetOf(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const offset = Number(value);
  return Number.isSafeInteger(offset) ? offset : undefined;
}

function outcomeOf<T>(source: Observable<T>): Observable<Outcome<T>> {
  return source.pipe(
    map((value): Outcome<T> => ({ ok: true, value })),
    catchError((error: unknown) =>
      of<Outcome<T>>({ ok: false, message: failureMessage(error) }),
    ),
  );
}

/**
 * The files of the active project at `/projects/:projectId/files`: a tree of the project's files and
 * the file in `?path=`, in the editor or, on a phone that is not editing, a read-only Markdown preview. The tree is read again on each files-changed
 * event for the project and on each reconcile tick; the open file is read again when an event names
 * its path or a tick arrives.
 */
@Component({
  imports: [
    VersionHistory,
    EditorLayout,
    MarkdownPreview,
    MatButton,
    RouterLink,
    SearchPanel,
  ],
  selector: 'app-files-page',
  styles: [
    PROJECT_CONTROL_STYLES,
    `
      :host {
        display: block;
        padding: 16px;
        overflow-wrap: anywhere;
      }

      .layout {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 16px;
      }

      .tree {
        flex: 1 1 12rem;
        min-width: 0;
      }

      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }

      /* A folder is a small label over its files; a file is a whole row, as a book is in Your books. */
      .folder {
        display: block;
        padding-block: 16px 4px;
        font: var(--mat-sys-label-large);
        color: var(--mat-sys-on-surface-variant);
        text-transform: capitalize;
      }

      li.file {
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }

      ul a:not([matButton]) {
        display: flex;
        align-items: center;
        min-height: 40px;
        padding-inline: 12px;
        border-radius: 8px;
        color: var(--mat-sys-on-surface);
        text-decoration: none;
      }

      ul a:not([matButton]):hover {
        background: var(--mat-sys-surface-container-high);
      }

      ul a[aria-current='page'] {
        background: var(--mat-sys-secondary-container);
        color: var(--mat-sys-on-secondary-container);
        font-weight: 500;
      }

      .preview {
        position: relative;
        flex: 2 1 20rem;
        min-width: 0;
      }

      /* A phone's Edit, All files and Check grounding sit side by side or wrap, 8 px apart (SHL-29 rework). */
      .back,
      .edit {
        margin: 0 8px 8px 0;
      }

      .check {
        display: inline-block;
        min-height: 44px;
        padding-block: 0.5rem;
      }

      .editor[hidden] {
        display: none;
      }

      .anchor {
        position: absolute;
        left: 0;
        width: 0;
        height: 0;
      }

      /*
     * A phone shows one thing at a time: the list, or the open file above it. The file's place is set by its
     * class, so a tap on the list brings the file to the top, where the author reads it.
     */
      @media ${PHONE_QUERY} {
        /* The open file, then its version history, then the list (SHL-29 rework): the history reads with the file. */
        .preview.open {
          order: -2;
        }

        .preview.open ~ app-version-history {
          order: -1;
        }

        ul a:not([matButton]) {
          min-height: 48px;
          font-size: 16px;
        }
      }
    `,
  ],
  template: `
    <h2>Files</h2>
    <app-search-panel />
    @if (listFailure(); as message) {
      <p role="alert">{{ message }}</p>
    }
    <div class="layout">
      <div class="tree">
        <h3>All files</h3>
        <ul aria-label="Project files" tabindex="-1" #list>
          @for (row of rows(); track row.path) {
            <li
              [class.file]="row.kind === 'file'"
              [style.padding-left.rem]="row.depth * 0.75"
            >
              @if (row.kind === 'file') {
                <a
                  [routerLink]="[]"
                  [queryParams]="{ path: row.path }"
                  [attr.aria-current]="row.path === selected() ? 'page' : null"
                  >{{ row.name }}</a
                >
              } @else {
                <span class="folder">{{ row.name }}</span>
              }
            </li>
          }
        </ul>
      </div>
      <section
        class="preview"
        aria-label="Selected file"
        tabindex="-1"
        #preview
        [class.open]="selected() !== undefined"
      >
        @if (phone() && selected() !== undefined) {
          @if (!editorShown() && content() !== undefined) {
            <button
              type="button"
              class="edit"
              matButton="filled"
              (click)="startEditing()"
            >
              Edit this page
            </button>
          }
          <a
            class="back"
            matButton="outlined"
            [routerLink]="[]"
            [queryParams]="{ path: null }"
            >All files</a
          >
        }
        @if (checkId(); as id) {
          <a
            class="check"
            [routerLink]="['/projects', id, 'chat']"
            [queryParams]="{ check: selected() }"
            >Check grounding</a
          >
        }
        @if (selected() === undefined) {
          <p>Choose a file in the tree to read it.</p>
        }
        @if (fileFailure(); as message) {
          <p role="alert">{{ message }}</p>
        }
        @if (target(); as file) {
          @for (version of [generation()]; track version) {
            <div class="editor" [hidden]="!editorShown()">
              <app-editor-layout
                [reference]="file"
                (saveStateChange)="editorState = $event"
              />
            </div>
          }
        }
        @if (!editorShown() && content() !== undefined) {
          <app-markdown-preview [content]="content() ?? ''" />
        }
        @if (content() !== undefined) {
          <span
            #anchor
            class="anchor"
            aria-hidden="true"
            [style.top.%]="anchorTop()"
          ></span>
        }
      </section>
      @for (history of histories(); track history.key) {
        <app-version-history
          [projectId]="history.projectId"
          [draftPath]="history.draftPath"
        />
      }
    </div>
  `,
})
export class FilesPage {
  private readonly api = inject(API_CLIENT);
  private readonly events = inject(SSE_CLIENT);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectId = inject(ActiveProjectSignal).projectId;

  /** The project the view was last loaded for. A change of project starts the view again. */
  private loadedFor = this.projectId();

  protected readonly rows = signal<readonly Row[]>([]);
  protected readonly listFailure = signal<string | undefined>(undefined);

  /** The file named by `?path=`, if any. */
  protected readonly selected = signal<string | undefined>(undefined);
  protected readonly content = signal<string | undefined>(undefined);
  protected readonly fileFailure = signal<string | undefined>(undefined);

  /** The project of the Check grounding link: shown for a draft file (`drafts/`) of a known project (D14). */
  protected readonly checkId = computed(() => {
    const path = this.selected();
    const id = this.projectId();
    return id !== undefined && path !== undefined && path.startsWith('drafts/')
      ? id
      : undefined;
  });

  /** The version history of the open file: shown for a top-level draft (`drafts/<name>`) of a known project. */
  protected readonly histories = computed(() => {
    const path = this.selected();
    const id = this.projectId();
    return id !== undefined && path !== undefined && isTopLevelDraftPath(path)
      ? [{ key: `${id}:${path}`, projectId: id, draftPath: path }]
      : [];
  });

  private readonly devices = inject(DeviceClassService);
  protected readonly phone = computed(
    () => this.devices.deviceClass() === 'phone',
  );

  /** The open file for the editor: changes only when the project or the selected file does. */
  private readonly reference = computed<FileTarget | undefined>(() => {
    const projectId = this.projectId();
    const path = this.selected();
    return projectId === undefined || path === undefined
      ? undefined
      : { projectId, path };
  });

  /**
   * Whether a phone is editing the open file. A phone opens a file for reading; Edit this page, or a
   * `?mode=edit` link, starts editing. A tablet or a desktop always edits.
   */
  protected readonly editing = signal(false);

  /** A new number mounts a new editor, which reads the file again. */
  protected readonly generation = signal(0);

  /** The state the mounted editor last reported. */
  protected editorState: SaveState = 'saved';

  /**
   * The file the editor is mounted on. It follows each new file, and keeps the last file when
   * `?path=` is removed. On a phone it is not mounted until the author starts editing.
   */
  protected readonly target = linkedSignal<
    { reference: FileTarget | undefined; reading: boolean },
    FileTarget | undefined
  >({
    source: () => ({
      reference: this.reference(),
      reading: this.phone() && !this.editing(),
    }),
    computation: (source, previous) => {
      if (
        source.reference !== undefined &&
        (!source.reading || previous?.value !== undefined)
      ) {
        return source.reference;
      }
      return previous?.value;
    },
  });

  /** The editor shows for a selected file that reads: always on a larger class, on a phone while editing. */
  protected readonly editorShown = computed(
    () =>
      (!this.phone() || this.editing()) &&
      this.selected() !== undefined &&
      this.fileFailure() === undefined,
  );

  /** The `offset` of a search result, if any: the passage the file was opened for. */
  protected readonly offset = signal<number | undefined>(undefined);

  /** The zero-size mark in the preview at the offset's place, scrolled to once per request. */
  private readonly anchor = viewChild<ElementRef<HTMLElement>>('anchor');
  private scrolledFor: string | undefined;

  private readonly injector = inject(Injector);
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly preview = viewChild<ElementRef<HTMLElement>>('preview');

  /**
   * Starts editing on a phone. A saved editor kept from before is mounted anew, so it shows the file as it
   * is now; one with unsaved text is kept.
   */
  protected startEditing(): void {
    if (this.editorState === 'saved') this.generation.update((n) => n + 1);
    this.editing.set(true);
    this.preview()?.nativeElement.focus();
  }

  /**
   * On a phone the open file sits above the list, so a tap on a file has a visible result: the file's place takes
   * focus, which scrolls it into view. Closing it (All files) returns the focus to the list. A tablet or a desktop
   * keeps its focus where it is.
   */
  private focusOpenFile(path: string | undefined): void {
    afterNextRender(
      () => {
        if (!this.phone()) return;
        const element = path === undefined ? this.list() : this.preview();
        element?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /** The mark's place, as a percentage of the content: the offset's share of its length. */
  protected readonly anchorTop = computed(() => {
    const offset = this.offset();
    const text = this.content();
    if (offset === undefined || text === undefined || text.length === 0) {
      return 0;
    }
    return Math.min(100, (offset / text.length) * 100);
  });

  private readonly listReads = new Subject<void>();
  private readonly fileReads = new Subject<string | undefined>();

  constructor() {
    // Only the answer to the newest request is shown: switchMap cancels the one before it.
    this.listReads
      .pipe(
        switchMap(() => {
          const project = this.projectId();
          return project === undefined
            ? EMPTY
            : outcomeOf(
                this.api.get(
                  projectFilesPath(project),
                  fileListCopy,
                  LIST_PARAMS,
                ),
              );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result.ok) {
          this.rows.set(rowsOf(result.value.entries));
          this.listFailure.set(undefined);
        } else {
          this.listFailure.set(result.message);
        }
      });

    this.fileReads
      .pipe(
        switchMap((path) => {
          const project = this.projectId();
          if (path === undefined || project === undefined) return EMPTY;
          return outcomeOf(
            this.api.get(projectFilePath(project), readCopy, { path }),
          ).pipe(map((result) => ({ path, result })));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ path, result }) => {
        if (path !== this.selected()) return;
        if (result.ok) {
          this.content.set(result.value.content);
          this.fileFailure.set(undefined);
        } else {
          this.content.set(undefined);
          this.fileFailure.set(result.message);
        }
      });

    this.events
      .stream('project-store')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((envelope) => {
        if (envelope.type !== 'files-changed') return;
        const change = changeOf(envelope.data);
        if (change === undefined || change.projectId !== this.projectId()) {
          return;
        }
        this.listReads.next();
        const open = this.selected();
        if (open !== undefined && change.paths.includes(open)) {
          this.fileReads.next(open);
        }
      });

    this.events.reconcile$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.listReads.next();
        this.fileReads.next(this.selected());
      });

    // The Shell's project switch reuses this page: the view starts again for the new project.
    toObservable(this.projectId)
      .pipe(
        filter((id) => id !== this.loadedFor),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((id) => {
        this.loadedFor = id;
        this.rows.set([]);
        this.listFailure.set(undefined);
        this.content.set(undefined);
        this.fileFailure.set(undefined);
        this.listReads.next();
        this.fileReads.next(this.selected());
      });

    // The file in `?path=`: a link in the tree changes the query, and the page shows the new file.
    this.route.queryParamMap
      .pipe(
        map((params) => ({
          path: params.get('path') ?? undefined,
          edit: params.get('mode') === 'edit',
        })),
        distinctUntilChanged((a, b) => a.path === b.path && a.edit === b.edit),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ path, edit }) => {
        const previous = this.selected();
        this.editing.set(edit);
        this.selected.set(path);
        if (path === previous) return;
        this.content.set(undefined);
        this.fileFailure.set(undefined);
        this.fileReads.next(path);
        this.focusOpenFile(path);
      });

    // The passage of a search result: a tree link drops the offset, so its file is shown at the top.
    this.route.queryParamMap
      .pipe(
        map((params) => offsetOf(params.get('offset'))),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((offset) => {
        this.offset.set(offset);
        this.scrolledFor = undefined;
      });

    // Once the file of a search result shows, its mark scrolls into view, once per request.
    afterRenderEffect(() => {
      const path = this.selected();
      const offset = this.offset();
      const element = this.anchor()?.nativeElement;
      if (
        path === undefined ||
        offset === undefined ||
        this.content() === undefined ||
        element === undefined
      ) {
        return;
      }
      const key = `${path}#${offset}`;
      if (key === this.scrolledFor) return;
      this.scrolledFor = key;
      element.scrollIntoView({ block: 'center' });
    });

    this.listReads.next();
  }
}
