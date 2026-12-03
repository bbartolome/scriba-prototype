import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../shell/api-error';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from '../../shell/testing/test-doubles';
import {
  ACTIVE_PROJECT_PATH,
  PROJECT_IMPORT_PATH,
  PROJECT_NEW_PATH,
  PROJECT_START_FROM_SAMPLE_PATH,
  PROJECTS_PATH,
  SAMPLES_PATH,
} from './project-store-contract';

@Component({ template: '<p>home stub</p>' })
class HomeStub {}

// The Your books page is rendered through its own entry, with a stub for the Home page it opens (SHL-26).
const PICKER_ROUTES: Routes = [
  {
    path: 'projects',
    pathMatch: 'full',
    loadChildren: () =>
      import('./project-store.routes').then(
        (feature) => feature.projectsRoutes,
      ),
  },
  { path: 'projects/:projectId/home', component: HomeStub },
];

const EMPTY = { projects: [] };

const MIXED = {
  projects: [
    { id: 'alpha', title: 'Alpha', active: true, status: 'ok' },
    { id: 'beta', title: 'Beta', active: false, status: 'ok' },
    {
      id: 'gamma',
      title: 'Gamma',
      active: false,
      status: 'invalid',
      error: 'schemaVersion: Required',
    },
    { id: 'delta', title: 'Delta', active: false, status: 'too-new' },
    { id: 'epsilon', active: false, status: 'importable' },
  ],
};

const ALPHA_ONLY = {
  projects: [{ id: 'alpha', title: 'Alpha', active: true, status: 'ok' }],
};

const SAMPLE = {
  id: 'nonfiction',
  title: 'Nonfiction',
  description: 'A sample book about one idea.',
};

let doubles: ShellTestDoubles;

beforeEach(() => {
  doubles = createShellTestDoubles();
  doubles.api.respond('GET', SAMPLES_PATH, [SAMPLE]);
  doubles.api.respond('GET', PROJECTS_PATH, EMPTY);
  TestBed.configureTestingModule({
    providers: [provideRouter(PICKER_ROUTES), ...doubles.providers],
  });
});

/** Renders the page at /projects and lets the first reads settle. */
async function renderPage(): Promise<RouterTestingHarness> {
  const harness = await RouterTestingHarness.create('/projects');
  await settle(harness);
  return harness;
}

async function settle(harness: RouterTestingHarness): Promise<void> {
  await harness.fixture.whenStable();
  harness.detectChanges();
  await harness.fixture.whenStable();
  harness.detectChanges();
}

function rootOf(harness: RouterTestingHarness): HTMLElement {
  return harness.fixture.nativeElement as HTMLElement;
}

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`no ${what}`);
  return value;
}

/** The list row of one book, found by its folder name. */
function rowOf(scope: ParentNode, folder: string): HTMLElement {
  const rows = [...scope.querySelectorAll<HTMLElement>('li')];
  return must(
    rows.find((row) => row.querySelector('code')?.textContent === folder),
    `row ${folder}`,
  );
}

/** A button by its accessible name: its aria-label, or else its text. */
function button(scope: ParentNode, name: string): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) =>
      candidate.getAttribute('aria-label') === name ||
      (candidate.getAttribute('aria-label') === null &&
        candidate.textContent?.trim() === name),
  );
  return must(found, `button ${name}`);
}

function field(scope: ParentNode, name: string): HTMLInputElement {
  return must(
    scope.querySelector<HTMLInputElement>(`input[name="${name}"]`),
    `field ${name}`,
  );
}

/** A field of the open sample form. The new-book form has fields of the same names. */
function sampleField(scope: ParentNode, name: string): HTMLInputElement {
  return must(
    scope.querySelector<HTMLInputElement>(
      `form[aria-label^="Start from"] input[name="${name}"]`,
    ),
    `sample field ${name}`,
  );
}

/** Types into a text field the way the browser does: set the value, then fire `input`. */
function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function submitForm(scope: ParentNode, label: string): void {
  const form = must(
    scope.querySelector<HTMLFormElement>(`form[aria-labelledby="new-heading"]`),
    `form ${label}`,
  );
  form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

function postsTo(path: string): unknown[] {
  return doubles.api.requests
    .filter((request) => request.method === 'POST' && request.path === path)
    .map((request) => request.body);
}

describe('Your books page', () => {
  it('shows the page heading and its help line', async () => {
    const harness = await renderPage();
    const root = rootOf(harness);

    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Your books');
    expect(root.querySelector('h1 + p')?.textContent?.trim()).toBe(
      'Open a book, start a new one, or explore a sample.',
    );
  });

  it('lists each book, marks the open one, and offers Open for the others', async () => {
    doubles.api.respond('GET', PROJECTS_PATH, MIXED);
    const harness = await renderPage();
    const root = rootOf(harness);

    expect(rowOf(root, 'alpha').textContent).toContain('Open now');
    expect(rowOf(root, 'alpha').querySelector('button')).toBeNull();
    expect(button(rowOf(root, 'beta'), 'Open Beta')).toBeDefined();
    expect(rowOf(root, 'gamma').textContent).toContain(
      'This book cannot be opened: schemaVersion: Required',
    );
    expect(rowOf(root, 'delta').textContent).toContain(
      'made by a newer Scriba',
    );
  });

  it('offers Import for a folder that is not a book yet, and says so', async () => {
    doubles.api.respond('GET', PROJECTS_PATH, MIXED);
    doubles.api.respond('POST', PROJECT_IMPORT_PATH, {
      id: 'epsilon',
      title: 'Epsilon',
      active: false,
      status: 'ok',
    });
    const harness = await renderPage();
    const root = rootOf(harness);

    expect(rowOf(root, 'epsilon').textContent).toContain(
      'This folder is not a book yet',
    );
    button(rowOf(root, 'epsilon'), 'Import epsilon').click();
    await settle(harness);

    expect(postsTo(PROJECT_IMPORT_PATH)).toEqual([{ projectId: 'epsilon' }]);
    expect(root.querySelector('[role="status"]')?.textContent).toContain(
      'Epsilon is in your books',
    );
    expect(TestBed.inject(Router).url).toBe('/projects');
  });

  it('offers Try again after a failed read, and shows the list once it answers', async () => {
    doubles.api.fail(
      'GET',
      PROJECTS_PATH,
      new ApiError(500, 'PLATFORM_INTERNAL', 'The list could not be read.'),
    );
    const harness = await renderPage();
    const root = rootOf(harness);

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'The list could not be read.',
    );
    doubles.api.respond('GET', PROJECTS_PATH, ALPHA_ONLY);
    button(root, 'Try again').click();
    await settle(harness);

    expect(rowOf(root, 'alpha').textContent).toContain('Open now');
  });

  it('opens a book: it becomes the active book and the Home opens', async () => {
    doubles.api.respond('GET', PROJECTS_PATH, MIXED);
    doubles.api.respond('POST', ACTIVE_PROJECT_PATH, { active: 'beta' });
    const harness = await renderPage();

    button(rowOf(rootOf(harness), 'beta'), 'Open Beta').click();
    await settle(harness);

    expect(postsTo(ACTIVE_PROJECT_PATH)).toEqual([{ projectId: 'beta' }]);
    expect(TestBed.inject(Router).url).toBe('/projects/beta/home');
  });

  it('shows the server message and its issues when a book cannot be imported', async () => {
    doubles.api.respond('GET', PROJECTS_PATH, MIXED);
    doubles.api.fail(
      'POST',
      PROJECT_IMPORT_PATH,
      new ApiError(
        422,
        'PROJECT_INVALID',
        'project.yaml is not valid. The details list each issue.',
        [{ path: ['title'], message: 'Required' }],
      ),
    );
    const harness = await renderPage();
    const root = rootOf(harness);

    button(rowOf(root, 'epsilon'), 'Import epsilon').click();
    await settle(harness);

    const alert = must(root.querySelector('[role="alert"]'), 'alert');
    expect(alert.textContent).toContain('project.yaml is not valid.');
    expect(alert.textContent).toContain('title: Required');
  });
});

describe('Start a new book', () => {
  it('has a title field, a kind of book with two choices, and More options', async () => {
    const harness = await renderPage();
    const root = rootOf(harness);

    expect(field(root, 'title').required).toBe(true);
    const choices = [
      ...root.querySelectorAll<HTMLInputElement>('input[name="kind"]'),
    ];
    expect(choices.map((choice) => choice.value)).toEqual([
      'fiction',
      'nonfiction',
    ]);
    expect(
      must(
        root.querySelector<HTMLInputElement>('input[value="nonfiction"]'),
        'nonfiction choice',
      ).checked,
    ).toBe(true);
    expect(root.querySelector('details summary')?.textContent?.trim()).toBe(
      'More options',
    );
  });

  it('shows the folder the book will be saved in, from the title, as the server names it', async () => {
    const harness = await renderPage();
    const root = rootOf(harness);

    type(field(root, 'title'), '  The Lighthouse, Part 1!  ');
    await settle(harness);

    expect(root.querySelector('#folder-preview')?.textContent?.trim()).toBe(
      'It will be saved in a folder called “the-lighthouse-part-1”.',
    );
    expect(doubles.api.requests.some((r) => r.method === 'POST')).toBe(false);
  });

  it('says no folder name is known for a title with no letters or digits', async () => {
    const harness = await renderPage();
    const root = rootOf(harness);

    type(field(root, 'title'), '!!!');
    await settle(harness);

    expect(root.querySelector('#folder-preview')?.textContent?.trim()).toBe(
      'This title makes no folder name. Name the folder under More options.',
    );
  });

  it('warns when a book already uses the folder the title gives', async () => {
    doubles.api.respond('GET', PROJECTS_PATH, {
      projects: [
        {
          id: 'the-lighthouse',
          title: 'The Lighthouse',
          active: false,
          status: 'ok',
        },
      ],
    });
    const harness = await renderPage();
    const root = rootOf(harness);

    type(field(root, 'title'), 'The Lighthouse');
    await settle(harness);

    expect(root.querySelector('#folder-preview')?.textContent).toContain(
      'A book already uses the folder “the-lighthouse”',
    );
  });

  it('creates a nonfiction book when the kind is left as it starts', async () => {
    doubles.api.respond('POST', PROJECT_NEW_PATH, {
      id: 'the-lighthouse',
      title: 'The Lighthouse',
      active: true,
      status: 'ok',
    });
    doubles.api.respond('POST', ACTIVE_PROJECT_PATH, {
      active: 'the-lighthouse',
    });
    const harness = await renderPage();
    const root = rootOf(harness);

    type(field(root, 'title'), 'The Lighthouse');
    submitForm(root, 'Create book');
    await settle(harness);

    expect(postsTo(PROJECT_NEW_PATH)).toEqual([
      { title: 'The Lighthouse', genrePack: 'nonfiction' },
    ]);
    expect(TestBed.inject(Router).url).toBe('/projects/the-lighthouse/home');
  });

  it('creates a fiction book when Fiction is chosen', async () => {
    doubles.api.respond('POST', PROJECT_NEW_PATH, {
      id: 'the-lighthouse',
      title: 'The Lighthouse',
      active: true,
      status: 'ok',
    });
    doubles.api.respond('POST', ACTIVE_PROJECT_PATH, {
      active: 'the-lighthouse',
    });
    const harness = await renderPage();
    const root = rootOf(harness);

    type(field(root, 'title'), 'The Lighthouse');
    must(
      root.querySelector<HTMLInputElement>('input[value="fiction"]'),
      'fiction choice',
    ).click();
    await settle(harness);
    submitForm(root, 'Create book');
    await settle(harness);

    expect(postsTo(PROJECT_NEW_PATH)).toEqual([
      { title: 'The Lighthouse', genrePack: 'fiction' },
    ]);
  });

  it('sends a folder name and a genre pack typed under More options', async () => {
    doubles.api.respond('POST', PROJECT_NEW_PATH, {
      id: 'my-book',
      title: 'The Lighthouse',
      active: true,
      status: 'ok',
    });
    doubles.api.respond('POST', ACTIVE_PROJECT_PATH, { active: 'my-book' });
    const harness = await renderPage();
    const root = rootOf(harness);

    type(field(root, 'title'), 'The Lighthouse');
    type(field(root, 'folderName'), 'my-book');
    type(field(root, 'genrePack'), 'my-pack');
    await settle(harness);
    expect(root.querySelector('#folder-preview')?.textContent).toContain(
      '“my-book”',
    );
    submitForm(root, 'Create book');
    await settle(harness);

    expect(postsTo(PROJECT_NEW_PATH)).toEqual([
      { title: 'The Lighthouse', genrePack: 'my-pack', folderName: 'my-book' },
    ]);
  });

  it('refuses a title that is empty, and a folder name that breaks the rule, without a request', async () => {
    const harness = await renderPage();
    const root = rootOf(harness);

    submitForm(root, 'Create book');
    await settle(harness);
    const alert = must(root.querySelector('[role="alert"]'), 'alert');
    expect(alert.textContent).toContain('Give the book a title.');
    expect(document.activeElement).toBe(alert);

    type(field(root, 'title'), 'The Lighthouse');
    type(field(root, 'folderName'), 'My Book');
    await settle(harness);
    submitForm(root, 'Create book');
    await settle(harness);

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'lower-case letters, digits and hyphens',
    );
    expect(postsTo(PROJECT_NEW_PATH)).toEqual([]);
  });

  it('shows the server refusal of a new book, and keeps the form for another try', async () => {
    doubles.api.fail(
      'POST',
      PROJECT_NEW_PATH,
      new ApiError(
        409,
        'PROJECT_EXISTS',
        'A folder with that name already exists in the library.',
      ),
    );
    const harness = await renderPage();
    const root = rootOf(harness);

    type(field(root, 'title'), 'The Lighthouse');
    submitForm(root, 'Create book');
    await settle(harness);

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'A folder with that name already exists in the library.',
    );
    expect(field(root, 'title').value).toBe('The Lighthouse');
    expect(TestBed.inject(Router).url).toBe('/projects');
  });
});

describe('Or explore a sample', () => {
  it('lists the samples, and opens a sample with its folder name and title filled in', async () => {
    const harness = await renderPage();
    const root = rootOf(harness);

    expect(root.querySelector('#samples-heading')?.textContent).toContain(
      'Or explore a sample',
    );
    button(root, 'Start from this sample: Nonfiction').click();
    await settle(harness);

    expect(sampleField(root, 'folderName').value).toBe('nonfiction');
    expect(sampleField(root, 'title').value).toBe('Nonfiction');
  });

  it('creates a book from a sample and opens its Home', async () => {
    doubles.api.respond('POST', PROJECT_START_FROM_SAMPLE_PATH, {
      id: 'my-sample',
      title: 'My sample',
      active: false,
      status: 'ok',
    });
    doubles.api.respond('POST', ACTIVE_PROJECT_PATH, { active: 'my-sample' });
    const harness = await renderPage();
    const root = rootOf(harness);

    button(root, 'Start from this sample: Nonfiction').click();
    await settle(harness);
    type(sampleField(root, 'folderName'), 'my-sample');
    type(sampleField(root, 'title'), 'My sample');
    const form = must(
      root.querySelector<HTMLFormElement>('form[aria-label^="Start from"]'),
      'sample form',
    );
    form.dispatchEvent(
      new Event('submit', { cancelable: true, bubbles: true }),
    );
    await settle(harness);

    expect(postsTo(PROJECT_START_FROM_SAMPLE_PATH)).toEqual([
      { sampleId: 'nonfiction', folderName: 'my-sample', title: 'My sample' },
    ]);
    expect(TestBed.inject(Router).url).toBe('/projects/my-sample/home');
  });

  it('shows the server refusal of a sample, and keeps the form open for another try', async () => {
    doubles.api.fail(
      'POST',
      PROJECT_START_FROM_SAMPLE_PATH,
      new ApiError(
        409,
        'PROJECT_EXISTS',
        'A folder with that name already exists in the library.',
      ),
    );
    const harness = await renderPage();
    const root = rootOf(harness);

    button(root, 'Start from this sample: Nonfiction').click();
    await settle(harness);
    type(sampleField(root, 'folderName'), 'taken');
    const form = must(
      root.querySelector<HTMLFormElement>('form[aria-label^="Start from"]'),
      'sample form',
    );
    form.dispatchEvent(
      new Event('submit', { cancelable: true, bubbles: true }),
    );
    await settle(harness);

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'A folder with that name already exists in the library.',
    );
    expect(sampleField(root, 'folderName').value).toBe('taken');
    expect(TestBed.inject(Router).url).toBe('/projects');
  });

  it('reads the list again when the new book is created but cannot be made active', async () => {
    doubles.api.respond('POST', PROJECT_NEW_PATH, {
      id: 'the-lighthouse',
      title: 'The Lighthouse',
      active: false,
      status: 'ok',
    });
    doubles.api.fail(
      'POST',
      ACTIVE_PROJECT_PATH,
      new ApiError(
        500,
        'PROJECT_NOT_FOUND',
        'No project with that id was found in the library.',
      ),
    );
    const harness = await renderPage();
    const root = rootOf(harness);
    const listsBefore = doubles.api.requests.filter(
      (r) => r.method === 'GET' && r.path === PROJECTS_PATH,
    ).length;

    type(field(root, 'title'), 'The Lighthouse');
    // The page draws the typed title before the answer comes, as it does in the app; the reset then shows.
    await settle(harness);
    submitForm(root, 'Create book');
    await settle(harness);

    // The book exists, so the page says so and points to its Open button; it is not reported as a failed create.
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.textContent).toContain(
      'The Lighthouse was created, but it could not be opened: No project with that id was found in the library.',
    );
    expect(field(root, 'title').value).toBe('');
    expect(
      doubles.api.requests.filter(
        (r) => r.method === 'GET' && r.path === PROJECTS_PATH,
      ).length,
    ).toBe(listsBefore + 1);
    expect(TestBed.inject(Router).url).toBe('/projects');
  });

  it('says when a sample book was created but cannot be opened, and closes the sample form', async () => {
    doubles.api.respond('POST', PROJECT_START_FROM_SAMPLE_PATH, {
      id: 'my-sample',
      title: 'My sample',
      active: false,
      status: 'ok',
    });
    doubles.api.fail(
      'POST',
      ACTIVE_PROJECT_PATH,
      new ApiError(
        500,
        'PROJECT_NOT_FOUND',
        'No project with that id was found in the library.',
      ),
    );
    const harness = await renderPage();
    const root = rootOf(harness);

    button(root, 'Start from this sample: Nonfiction').click();
    await settle(harness);
    type(sampleField(root, 'folderName'), 'my-sample');
    type(sampleField(root, 'title'), 'My sample');
    const form = must(
      root.querySelector<HTMLFormElement>('form[aria-label^="Start from"]'),
      'sample form',
    );
    form.dispatchEvent(
      new Event('submit', { cancelable: true, bubbles: true }),
    );
    await settle(harness);

    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.textContent).toContain(
      'My sample was created, but it could not be opened: No project with that id was found in the library.',
    );
    expect(root.querySelector('form[aria-label^="Start from"]')).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/projects');
  });

  it('says when the sample list cannot be read', async () => {
    doubles.api.fail(
      'GET',
      SAMPLES_PATH,
      new ApiError(500, 'PLATFORM_INTERNAL', 'The samples could not be read.'),
    );
    const harness = await renderPage();

    expect(rootOf(harness).textContent).toContain(
      'The samples could not be read.',
    );
  });
});
