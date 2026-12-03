import type { Provider } from '@angular/core';
import { SecurityContext } from '@angular/core';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AGENT_CONVERSATIONS_ROUTE,
  AGENT_RUN_CURRENT_ROUTE,
  AGENT_RUN_STOP_ROUTE,
  AGENT_RUNS_ROUTE,
  AGENT_SETTINGS_ROUTE,
} from '@bbartolome/scriba-contracts/agent-loop';
import { TestBed } from '@angular/core/testing';
import { provideMarkdown, SANITIZE } from 'ngx-markdown';
import { map, Observable, of, ReplaySubject, throwError } from 'rxjs';
import { APP_ROUTES } from '../../../app.routes';
import {
  API_CLIENT,
  type ApiClient,
  type ApiPath,
  type ResponseSchema,
} from '../../../shell';
import { parseResponse } from '../../../shell/api-client';
import { ApiError } from '../../../shell/api-error';
import {
  ACTIVE_PROJECT_PATH,
  PROJECTS_PATH,
} from '../../../shell/project-store-copies';
import { EFFECTIVE_MODEL_PATH } from '../../../shell/providers-copies';
import {
  createShellTestDoubles,
  type FakeApiClient,
  type ShellTestDoubles,
} from '../../../shell/testing/test-doubles';
import {
  AGENT_CONVERSATIONS_PATH,
  MANUSCRIPT_PATH,
  pendingListPath,
} from '../studio-contract';

/** The agent's routes, as the contract names them. The Studio's chat panel reads these at load. */
export const AGENT_SETTINGS = AGENT_SETTINGS_ROUTE as ApiPath;
export const AGENT_RUN_CURRENT = AGENT_RUN_CURRENT_ROUTE as ApiPath;
export const AGENT_RUNS = AGENT_RUNS_ROUTE as ApiPath;
export const AGENT_RUN_STOP = AGENT_RUN_STOP_ROUTE as ApiPath;
export const AGENT_CONVERSATIONS = AGENT_CONVERSATIONS_ROUTE as ApiPath;

/** A chapter of the manuscript as the fake answers it. */
export interface ChapterSeed {
  readonly path: string;
  readonly words: number;
  readonly status?: 'outline' | 'draft' | 'revised' | 'final';
  readonly part?: 'front' | 'body' | 'back';
}

/** The text of a chapter with a heading: the page shows the heading as its title. */
export function chapterText(title: string, body = 'Rain fell on the town.') {
  return `# ${title}\n\n${body}\n`;
}

/** The file read of the project-store, as the server answers it. */
function fileBody(path: string, content: string): unknown {
  return {
    path,
    content,
    hash: `sha256:${'b'.repeat(64)}`,
    mtime: '2026-11-16T10:00:00Z',
  };
}

/** Answers a file read or a held route with a body that passes through the same parser as the client. */
type Held = ReplaySubject<unknown>;

/**
 * The API client of a book: the shell fakes for every route, and the book's files. A file read is answered
 * by its `path` parameter, which the shell fake cannot tell apart. A route can be held until the test releases
 * it, so the test can make a reply arrive late, after a newer one.
 */
export class BookFakes implements ApiClient {
  private readonly files = new Map<
    string,
    | { kind: 'text'; content: string }
    | { kind: 'error'; error: ApiError }
    | { kind: 'held'; reply: Held }
  >();
  private readonly holds = new Map<string, Held>();
  /** The paths read, in order (file reads only). */
  readonly reads: string[] = [];

  constructor(readonly api: FakeApiClient) {}

  /** Answers reads of a file with its text. */
  setFile(path: string, content: string): void {
    this.files.set(path, { kind: 'text', content });
  }

  /** Fails reads of a file with a typed error. */
  failFile(path: string, error: ApiError): void {
    this.files.set(path, { kind: 'error', error });
  }

  /** Holds reads of a file until the returned subject receives its text. */
  holdFile(path: string): Held {
    const reply: Held = new ReplaySubject<unknown>(1);
    this.files.set(path, { kind: 'held', reply });
    return reply;
  }

  /** Holds a route (not a file) until the returned subject receives its body. */
  holdRoute(path: ApiPath): Held {
    const reply: Held = new ReplaySubject<unknown>(1);
    this.holds.set(path, reply);
    return reply;
  }

  /** Releases a held route with a body. A later request of the route is answered at once. */
  releaseRoute(path: ApiPath, body: unknown): void {
    this.holds.get(path)?.next(body);
    this.holds.delete(path);
  }

  get<T>(
    path: ApiPath,
    schema: ResponseSchema<T>,
    params?: Record<string, string>,
  ): Observable<T> {
    if (isFileRoute(path) && params?.['path'] !== undefined) {
      return this.readFile(path, schema, params['path']);
    }
    const held = this.holds.get(path);
    if (held !== undefined) {
      return held.pipe(map((body) => parseResponse(path, schema, body)));
    }
    return this.api.get(path, schema, params);
  }

  post<T>(
    path: ApiPath,
    body: unknown,
    schema: ResponseSchema<T>,
  ): Observable<T> {
    return this.api.post(path, body, schema);
  }

  private readFile<T>(
    route: ApiPath,
    schema: ResponseSchema<T>,
    path: string,
  ): Observable<T> {
    this.reads.push(path);
    const answer = this.files.get(path);
    if (answer === undefined) {
      return throwError(
        () => new ApiError(404, 'FILE_NOT_FOUND', 'No such file.'),
      );
    }
    if (answer.kind === 'error') return throwError(() => answer.error);
    if (answer.kind === 'text') {
      return of(parseResponse(route, schema, fileBody(path, answer.content)));
    }
    return answer.reply.pipe(
      map((content) =>
        parseResponse(route, schema, fileBody(path, String(content))),
      ),
    );
  }
}

/** The project-store file route of any project: `/api/project-store/projects/<id>/file`. */
function isFileRoute(path: string): boolean {
  return /^\/api\/project-store\/projects\/[^/]+\/file$/.test(path);
}

/** The fakes of a book, and the providers that swap them in for a rendered route. */
export interface BookDoubles {
  readonly doubles: ShellTestDoubles;
  readonly book: BookFakes;
  readonly providers: Provider[];
}

/** Creates the shell fakes, with the book's client over them, for a rendered route. */
export function bookDoubles(): BookDoubles {
  const doubles = createShellTestDoubles();
  const book = new BookFakes(doubles.api);
  return {
    doubles,
    book,
    providers: [...doubles.providers, { provide: API_CLIENT, useValue: book }],
  };
}

/** The options of a book: its project, its genre pack, its chapters and its counts. */
export interface BookSeed {
  readonly project?: string;
  readonly title?: string;
  readonly genrePack?: string;
  readonly connected?: boolean;
  readonly pending?: number;
  readonly conversations?: number;
  readonly chapters?: readonly ChapterSeed[];
}

/**
 * Answers the reads of an open book. The chapters are the manuscript view's entries, and the totals are their
 * word sums. The chat panel's load reads are answered too, so a page that shows the panel loads at once.
 */
export function seedBook(doubles: ShellTestDoubles, seed: BookSeed = {}): void {
  const project = seed.project ?? 'b1';
  const title = seed.title ?? 'The Long Book';
  const chapters = seed.chapters ?? [];
  doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: project });
  doubles.api.respond('GET', PROJECTS_PATH, {
    projects: [
      {
        id: project,
        title,
        active: true,
        status: 'ok',
        ...(seed.genrePack === undefined ? {} : { genrePack: seed.genrePack }),
      },
    ],
  });
  if (seed.connected === false) {
    doubles.api.fail(
      'GET',
      EFFECTIVE_MODEL_PATH,
      new ApiError(409, 'PROVIDER_NOT_CONFIGURED', 'No app default is set.'),
    );
  } else {
    doubles.api.respond('GET', EFFECTIVE_MODEL_PATH, {
      choice: { providerId: 'mock', model: 'gemma3' },
      source: 'app',
      contextSize: 8192,
    });
  }
  respondManuscript(doubles, chapters);
  doubles.api.respond('GET', pendingListPath(project), {
    changes: Array.from({ length: seed.pending ?? 0 }, (_, index) => ({
      id: index,
    })),
  });
  doubles.api.respond('GET', AGENT_CONVERSATIONS_PATH, {
    conversations: Array.from({ length: seed.conversations ?? 0 }, () => ({
      conversationId: 'c',
    })),
  });
  doubles.api.respond('GET', AGENT_SETTINGS, {
    schemaVersion: 1,
    stepCap: 12,
    research: { enabled: false },
  });
  doubles.api.respond('GET', AGENT_RUN_CURRENT, null);
}

/** Answers the manuscript read with these chapters. */
export function respondManuscript(
  doubles: ShellTestDoubles,
  chapters: readonly ChapterSeed[],
): void {
  const entries = chapters.map((chapter) => ({
    path: chapter.path,
    part: chapter.part ?? 'body',
    status: chapter.status ?? 'draft',
    words: chapter.words,
    graphOrdered: false,
    inOrderField: true,
  }));
  const body = entries
    .filter((entry) => entry.part === 'body')
    .reduce((sum, entry) => sum + entry.words, 0);
  const manuscript = entries.reduce((sum, entry) => sum + entry.words, 0);
  doubles.api.respond('GET', MANUSCRIPT_PATH, {
    entries,
    totals: { body, manuscript },
    orderSource: 'project',
    warnings: [],
    revision: `sha256:${'a'.repeat(64)}`,
  });
}

/**
 * Renders a route of the app (the real route table) at `url`, on the fakes. The Markdown provider is the app's,
 * so the reading page renders its text as the app does.
 */
export async function renderRoute(
  url: string,
  providers: Provider[],
): Promise<RouterTestingHarness> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(APP_ROUTES),
      provideMarkdown({
        sanitize: { provide: SANITIZE, useValue: SecurityContext.HTML },
      }),
      ...providers,
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  await settle(harness);
  return harness;
}

/** Lets the pending reads and the lazy route settle, and renders them. */
export async function settle(harness: RouterTestingHarness): Promise<void> {
  harness.detectChanges();
  await harness.fixture.whenStable();
  harness.detectChanges();
}

/** The element of the rendered route. */
export function rootOf(harness: RouterTestingHarness): HTMLElement {
  const element = harness.routeNativeElement;
  if (element === undefined || element === null) {
    throw new Error('No rendered route.');
  }
  return element;
}

/** The first element matching `selector` in the route, or a thrown error that names it. */
export function must<T extends Element>(
  scope: ParentNode,
  selector: string,
): T {
  const element = scope.querySelector<T>(selector);
  if (element === null) throw new Error(`No element ${selector}.`);
  return element;
}

/** The buttons whose text is exactly `name`, in document order. */
export function buttonsNamed(
  scope: ParentNode,
  name: string,
): HTMLButtonElement[] {
  return Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).filter(
    (button) => (button.textContent ?? '').trim() === name,
  );
}

/** The button named `name`; the test fails when there is none. */
export function buttonNamed(
  scope: ParentNode,
  name: string,
): HTMLButtonElement {
  const [button] = buttonsNamed(scope, name);
  if (button === undefined) throw new Error(`No button ${name}.`);
  return button;
}

/** The request bodies of a POST to `path`, in order. */
export function postsTo(doubles: ShellTestDoubles, path: ApiPath): unknown[] {
  return doubles.api.requests
    .filter((request) => request.method === 'POST' && request.path === path)
    .map((request) => request.body);
}
