import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { SseEnvelope } from '@bbartolome/scriba-contracts/platform';
import { catchError, finalize, from, map, mergeMap, of } from 'rxjs';
import {
  ActiveProjectSignal,
  API_CLIENT,
  SSE_CLIENT,
  type Place,
} from '../../shell';
import { ActiveBook } from '../../shell/active-book';
import { isProjectSwitchedData } from '../../shell/project-switch-follow';
import { PublishedPlaces } from '../../shell/places';
import {
  PROJECTS_PATH,
  projectFilePath,
  projectListCopy,
  readCopy,
} from '../../shell/project-store-copies';
import {
  AGENT_CONVERSATIONS_PATH,
  changedPathsOf,
  conversationListCopy,
  eventProjectOf,
  MANUSCRIPT_PATH,
  manuscriptCopy,
  type ManuscriptPartValue,
  type ManuscriptReadout,
  type ManuscriptStatusValue,
  pendingListCopy,
  pendingListPath,
} from './studio-contract';
import { chapterTitleOf, fallbackTitleOf } from './chapter-title';
import { writingPath } from './studio-links';

/** One read of the book: loading, its value, or the message of its failure. */
export type ReadState<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: T }
  | { readonly status: 'error'; readonly message: string };

/** One chapter (a manuscript file) with its title. */
export interface Chapter {
  readonly path: string;
  readonly title: string;
  readonly words: number;
  readonly status: ManuscriptStatusValue;
  readonly part: ManuscriptPartValue;
}

/** Up to this many chapter files are read at once when their titles are read. */
const TITLE_READS_AT_ONCE = 4;

function messageOf(error: unknown): string {
  return error instanceof Error && error.message !== ''
    ? error.message
    : 'The request failed.';
}

/**
 * What the Studio knows about the open book: its manuscript (words and files), the chapters' titles, the
 * open suggestions, and the conversations of the assistant. It is read when the open project changes, on each
 * reconcile tick, and when an event of the book arrives (a file changes, a suggestion changes, a run starts
 * or ends). It is also the source of the chapters in the Go anywhere palette, which it publishes through
 * PublishedPlaces. It keeps the last good answer while it reads again, so a page does not blank on each event.
 *
 * A read that finishes after the project has changed, or after a newer read of the same kind, is dropped.
 */
@Injectable({ providedIn: 'root' })
export class BookState {
  private readonly api = inject(API_CLIENT);
  private readonly events = inject(SSE_CLIENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly openProject = inject(ActiveProjectSignal).projectId;
  private readonly activeBook = inject(ActiveBook);
  private readonly published = inject(PublishedPlaces);

  /**
   * The project the state is for. The server's reads answer for its active project, so the state is for the
   * URL's project only while that project is the active one. Until then (on a Switch page, or between a Switch
   * and the server's answer) it is undefined and the state stays loading. Outside a project URL it is the
   * active project.
   */
  readonly projectId = computed<string | undefined>(() => {
    const active = this.activeBook.activeId() ?? undefined;
    const open = this.openProject();
    if (open === undefined) return active;
    return open === active ? open : undefined;
  });

  /** The manuscript: its files in order, and the word totals. */
  readonly manuscript = signal<ReadState<ManuscriptReadout>>({
    status: 'loading',
  });
  /** The open suggestions (pending changes) of the project. */
  readonly pending = signal<ReadState<number>>({ status: 'loading' });
  /** The conversations of the assistant in the project. */
  readonly conversations = signal<ReadState<number>>({ status: 'loading' });
  /** The book's genre pack (`fiction`, `nonfiction`, ...), when the project list gives one. */
  readonly genrePack = signal<string | undefined>(undefined);

  /** The titles of the chapters that have been read, by path. */
  private readonly titles = signal<ReadonlyMap<string, string>>(new Map());

  /** The chapters in manuscript order, with their titles. Empty until the manuscript is read. */
  readonly chapters = computed<readonly Chapter[]>(() => {
    const state = this.manuscript();
    if (state.status !== 'ready') return [];
    const titles = this.titles();
    return state.value.entries.map((file) => ({
      path: file.path,
      title: titles.get(file.path) ?? fallbackTitleOf(file.path),
      words: file.words,
      status: file.status,
      part: file.part,
    }));
  });

  /** The project the state belongs to. Reads are made for it only. */
  private loadedFor: string | undefined = undefined;
  /** Bumped when the project changes; a read of an older generation is dropped. */
  private generation = 0;
  private manuscriptRequest = 0;
  private pendingRequest = 0;
  private conversationRequest = 0;
  /** The paths whose title is being read, so each file is asked for once at a time. */
  private readonly titleReads = new Set<string>();

  constructor() {
    // A new project (the open one, or the server's when none is open) starts the state again.
    effect(() => {
      const project = this.projectId();
      untracked(() => this.open(project));
    });

    // The palette lists the chapters of the open book. Nothing is listed without a project.
    effect(() => {
      const project = this.projectId();
      const chapters = this.chapters();
      this.published.publish(
        project === undefined
          ? []
          : chapters.map((chapter): Place => ({
              label: `Chapter: ${chapter.title}`,
              href: writingPath(project, chapter.path),
              icon: 'menu_book',
              min: 'phone',
            })),
      );
    });

    this.events
      .stream('project-store')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((envelope) => this.onProjectStore(envelope));

    this.events
      .stream('agent-loop')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((envelope) => {
        if (envelope.type === 'run-started' || envelope.type === 'run-ended') {
          this.readConversations();
        }
      });

    this.events.reconcile$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.titles.set(new Map());
        this.refresh();
      });
  }

  /** Reads everything again. A page calls it to retry after a failed read. */
  refresh(): void {
    if (this.loadedFor === undefined) return;
    this.readManuscript();
    this.readPending();
    this.readConversations();
    this.readGenre();
  }

  /** Starts the state for a project, unless the state is already for it. */
  private open(project: string | undefined): void {
    if (project === this.loadedFor) return;
    this.start(project);
  }

  /**
   * Drops the old answers and reads the book again. An undefined project reads nothing, and the state stays
   * loading. A start for the project the state already has is still a new read: the generation moves on, so
   * the replies to the earlier reads are dropped.
   */
  private start(project: string | undefined): void {
    this.loadedFor = project;
    this.generation++;
    this.titles.set(new Map());
    this.titleReads.clear();
    this.manuscript.set({ status: 'loading' });
    this.pending.set({ status: 'loading' });
    this.conversations.set({ status: 'loading' });
    this.genrePack.set(undefined);
    this.refresh();
  }

  private isCurrent(
    generation: number,
    request: number,
    latest: number,
  ): boolean {
    return generation === this.generation && request === latest;
  }

  private readManuscript(): void {
    const generation = this.generation;
    const request = ++this.manuscriptRequest;
    if (this.manuscript().status === 'error') {
      this.manuscript.set({ status: 'loading' });
    }
    this.api.get(MANUSCRIPT_PATH, manuscriptCopy).subscribe({
      next: (view) => {
        if (!this.isCurrent(generation, request, this.manuscriptRequest))
          return;
        this.manuscript.set({ status: 'ready', value: view });
        this.readTitles(view.entries.map((file) => file.path));
      },
      error: (error: unknown) => {
        if (!this.isCurrent(generation, request, this.manuscriptRequest))
          return;
        this.manuscript.set({ status: 'error', message: messageOf(error) });
      },
    });
  }

  /** Reads the title of each path that has none yet. A file whose read fails keeps the name-based title. */
  private readTitles(paths: readonly string[]): void {
    const project = this.loadedFor;
    if (project === undefined) return;
    const generation = this.generation;
    const known = this.titles();
    const missing = paths.filter(
      (path) => !known.has(path) && !this.titleReads.has(path),
    );
    for (const path of missing) this.titleReads.add(path);

    from(missing)
      .pipe(
        mergeMap(
          (path) =>
            this.api.get(projectFilePath(project), readCopy, { path }).pipe(
              map((file) => ({
                path,
                title: chapterTitleOf(file.content, path),
              })),
              catchError(() => of(undefined)),
              finalize(() => this.titleReads.delete(path)),
            ),
          TITLE_READS_AT_ONCE,
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result === undefined || generation !== this.generation) return;
        this.titles.update((titles) =>
          new Map(titles).set(result.path, result.title),
        );
      });
  }

  private readPending(): void {
    const project = this.loadedFor;
    if (project === undefined) return;
    const generation = this.generation;
    const request = ++this.pendingRequest;
    this.api.get(pendingListPath(project), pendingListCopy).subscribe({
      next: ({ count }) => {
        if (this.isCurrent(generation, request, this.pendingRequest)) {
          this.pending.set({ status: 'ready', value: count });
        }
      },
      error: (error: unknown) => {
        if (this.isCurrent(generation, request, this.pendingRequest)) {
          this.pending.set({ status: 'error', message: messageOf(error) });
        }
      },
    });
  }

  private readConversations(): void {
    if (this.loadedFor === undefined) return;
    const generation = this.generation;
    const request = ++this.conversationRequest;
    this.api.get(AGENT_CONVERSATIONS_PATH, conversationListCopy).subscribe({
      next: ({ count }) => {
        if (this.isCurrent(generation, request, this.conversationRequest)) {
          this.conversations.set({ status: 'ready', value: count });
        }
      },
      error: (error: unknown) => {
        if (this.isCurrent(generation, request, this.conversationRequest)) {
          this.conversations.set({
            status: 'error',
            message: messageOf(error),
          });
        }
      },
    });
  }

  /** The genre pack comes from the project list. A failed read leaves it unknown, and the wording is general. */
  private readGenre(): void {
    const project = this.loadedFor;
    if (project === undefined) return;
    const generation = this.generation;
    this.api.get(PROJECTS_PATH, projectListCopy).subscribe({
      next: (list) => {
        if (generation !== this.generation) return;
        const entry = list.projects.find((item) => item.id === project);
        this.genrePack.set(entry?.genrePack);
      },
      error: () => undefined,
    });
  }

  /**
   * The server switched its active project, so its reads answer for the new one. The state starts again for the
   * URL's project when that is the new active project, read again even when it was the state's project already.
   * Otherwise it waits (loading) until the URL's project is the active one: ActiveBook reads the new active id on
   * the same event, and the state then opens the URL's project.
   */
  private onSwitched(data: unknown): void {
    if (!isProjectSwitchedData(data)) return;
    const project = this.projectId();
    this.start(project === data.to ? project : undefined);
  }

  /** A project-store event of the open book: a changed file, or a change of the suggestions. */
  private onProjectStore(envelope: SseEnvelope): void {
    if (envelope.type === 'project-switched') {
      this.onSwitched(envelope.data);
      return;
    }
    const project = this.loadedFor;
    if (project === undefined || eventProjectOf(envelope.data) !== project) {
      return;
    }
    if (envelope.type === 'files-changed') {
      const changed = new Set(changedPathsOf(envelope.data));
      this.titles.update(
        (titles) => new Map([...titles].filter(([path]) => !changed.has(path))),
      );
      this.readManuscript();
      return;
    }
    if (
      envelope.type === 'pending-created' ||
      envelope.type === 'pending-updated' ||
      envelope.type === 'pending-resolved'
    ) {
      this.readPending();
    }
  }
}
