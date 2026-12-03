import { ApplicationRef, inject, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT, EXTRA_PLACES, PublishedPlaces } from '../../shell';
import {
  ACTIVE_PROJECT_PATH,
  PROJECTS_PATH,
} from '../../shell/project-store-copies';
import {
  restoreMatchMedia,
  stubMatchMedia,
} from '../../shell/testing/match-media';
import type { ShellTestDoubles } from '../../shell/testing/test-doubles';
import {
  openGoAnywhere,
  paletteLabels,
  renderFrame,
  type FrameFixture,
} from '../../shell/testing/frame-harness';
import { BookState } from './book-state';
import {
  AGENT_CONVERSATIONS,
  type BookFakes,
  bookDoubles,
  buttonNamed,
  type ChapterSeed,
  chapterText,
  renderRoute,
  respondManuscript,
  rootOf,
  seedBook,
  settle,
} from './testing/book-fakes';
import { MANUSCRIPT_PATH, pendingListPath } from './studio-contract';

/** Lazy routes load in a moment, so a wait gives them up to five seconds. */
const LOAD_WAIT = { timeout: 5000 };

// The whole app renders in each test, and its routes load the first time they open.
vi.setConfig({ testTimeout: 15000 });

afterEach(() => {
  restoreMatchMedia();
});

/** The providers that the app's composition root gives the palette: the places the features publish. */
const PALETTE: Provider = {
  provide: EXTRA_PLACES,
  useFactory: () => inject(PublishedPlaces).places,
};

const CHAPTERS: readonly ChapterSeed[] = [
  { path: 'drafts/ch01.md', words: 120, status: 'draft' },
  { path: 'drafts/the-dawn.md', words: 30, status: 'outline' },
];

/** Renders the app with a book open (`b1`), its chapters, and the palette's places. */
async function renderBook(
  chapters: readonly ChapterSeed[] = CHAPTERS,
  conversations = 0,
): Promise<{
  frame: FrameFixture;
  doubles: ShellTestDoubles;
  book: BookFakes;
}> {
  const { doubles, book } = bookDoubles();
  seedBook(doubles, { chapters, connected: true, conversations });
  book.setFile('drafts/ch01.md', chapterText('The Storm'));
  book.setFile('drafts/the-dawn.md', 'Light came slowly over the hills.\n');
  const frame = await renderFrame(doubles, 1280, 800, [
    PALETTE,
    { provide: API_CLIENT, useValue: book },
  ]);
  // The landing sends the app to the book's Home; the test goes there itself, so it does not wait on that.
  await frame.router.navigateByUrl('/projects/b1/home');
  await frame.settle();
  return { frame, doubles, book };
}

/** The chapter labels the open palette lists, after its list has rendered. */
function chapterLabels(): string[] {
  TestBed.inject(ApplicationRef).tick();
  return paletteLabels().filter((label) => label.startsWith('Chapter:'));
}

/** The five steps of the Home page: their detail and whether each is next. */
function homeSteps(root: HTMLElement): { detail: string; next: boolean }[] {
  return Array.from(
    root.querySelectorAll<HTMLAnchorElement>('ol li a.step'),
    (step) => ({
      detail: step.querySelector('small')?.textContent?.trim() ?? '',
      next: step.classList.contains('next'),
    }),
  );
}

describe('the Studio state: the palette and the events of the book', () => {
  it('B1 the palette lists each chapter as "Chapter: <title>", and choosing one opens the writing view at it', async () => {
    const { frame } = await renderBook();
    await vi.waitFor(() => {
      expect(frame.root.textContent).toContain('2 chapters');
    }, LOAD_WAIT);

    await openGoAnywhere();
    await vi.waitFor(() => {
      expect(chapterLabels()).toEqual([
        'Chapter: The Storm',
        'Chapter: The dawn',
      ]);
    }, LOAD_WAIT);

    const option = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.includes('Chapter: The dawn'));
    option?.click();
    await vi.waitFor(() => {
      expect(frame.router.url).toBe(
        '/projects/b1/write?path=drafts%2Fthe-dawn.md',
      );
    }, LOAD_WAIT);
  });

  it("B2 a project switch lists the new book's chapters, and none of the old book", async () => {
    const { frame, doubles, book } = await renderBook();
    await vi.waitFor(() => {
      expect(frame.root.textContent).toContain('2 chapters');
    }, LOAD_WAIT);

    // The other book has one chapter, and the project switch moves the open Home to it.
    doubles.api.respond('GET', ACTIVE_PROJECT_PATH, {
      active: 'b2',
    });
    doubles.api.respond('GET', PROJECTS_PATH, {
      projects: [{ id: 'b2', title: 'Other', active: true, status: 'ok' }],
    });
    book.setFile('drafts/other.md', '# Elsewhere\n');
    respondManuscript(doubles, [{ path: 'drafts/other.md', words: 9 }]);
    doubles.events.push({
      module: 'project-store',
      type: 'project-switched',
      data: { from: 'b1', to: 'b2' },
    });
    await frame.settle();

    await vi.waitFor(() => {
      expect(frame.router.url).toBe('/projects/b2/home');
    }, LOAD_WAIT);
    await openGoAnywhere();
    await vi.waitFor(() => {
      expect(chapterLabels()).toEqual(['Chapter: Elsewhere']);
    }, LOAD_WAIT);
  });

  it('B3 a changed chapter file gives its new heading to the palette, so the old title is gone', async () => {
    const { frame, doubles, book } = await renderBook();
    await vi.waitFor(() => {
      expect(frame.root.textContent).toContain('2 chapters');
    }, LOAD_WAIT);

    book.setFile('drafts/ch01.md', chapterText('The Storm, Revised'));
    doubles.events.push({
      module: 'project-store',
      type: 'files-changed',
      data: { projectId: 'b1', paths: ['drafts/ch01.md'] },
    });
    await frame.settle();

    await openGoAnywhere();
    await vi.waitFor(() => {
      expect(chapterLabels()).toEqual([
        'Chapter: The Storm, Revised',
        'Chapter: The dawn',
      ]);
    }, LOAD_WAIT);
  });

  it('B4 a suggestion event of the open book re-reads the count that the Home step shows', async () => {
    const { frame, doubles } = await renderBook(CHAPTERS, 1);
    await vi.waitFor(() => {
      expect(homeSteps(frame.root)[3]?.detail).toBe(
        'Nothing waiting right now.',
      );
    }, LOAD_WAIT);

    doubles.api.respond('GET', pendingListPath('b1'), {
      changes: [{ id: 'p1' }, { id: 'p2' }],
    });
    // An event of another project is not this book's, so it leaves the count alone.
    doubles.events.push({
      module: 'project-store',
      type: 'pending-created',
      data: { projectId: 'other' },
    });
    await frame.settle();
    expect(homeSteps(frame.root)[3]?.detail).toBe('Nothing waiting right now.');

    doubles.events.push({
      module: 'project-store',
      type: 'pending-created',
      data: { projectId: 'b1' },
    });
    await frame.settle();
    await vi.waitFor(() => {
      expect(homeSteps(frame.root)[3]?.detail).toBe('2 waiting for you');
    }, LOAD_WAIT);
    expect(homeSteps(frame.root)[3]?.next).toBe(true);
  });

  it('B5 a finished agent run re-reads the conversations, so step 3 is done', async () => {
    const { frame, doubles } = await renderBook();
    await vi.waitFor(() => {
      expect(homeSteps(frame.root)[2]?.detail).toBe(
        'Brainstorm, rewrite or ask for a critique.',
      );
    }, LOAD_WAIT);
    expect(homeSteps(frame.root)[2]?.next).toBe(true);

    const reads = (): number =>
      doubles.api.requests.filter(
        (request) => request.path === AGENT_CONVERSATIONS,
      ).length;
    const before = reads();
    doubles.api.respond('GET', AGENT_CONVERSATIONS, {
      conversations: [{ conversationId: 'c1' }],
    });
    doubles.events.push({
      module: 'agent-loop',
      type: 'run-ended',
      data: { runId: 'r1', seq: 9, reason: 'completed', pendingChangeIds: [] },
    });
    await frame.settle();

    await vi.waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    }, LOAD_WAIT);
    await vi.waitFor(() => {
      expect(homeSteps(frame.root)[2]?.next).toBe(false);
    }, LOAD_WAIT);
  });
});

/** The manuscript reads the state has made so far. */
function manuscriptReads(doubles: ShellTestDoubles): number {
  return doubles.api.requests.filter(
    (request) => request.path === MANUSCRIPT_PATH,
  ).length;
}

/** The text of the rendered route, with its bindings applied first. */
function textOf(harness: RouterTestingHarness): string {
  harness.detectChanges();
  return rootOf(harness).textContent ?? '';
}

const BOOK_A: readonly ChapterSeed[] = [
  { path: 'drafts/a1.md', words: 100, status: 'draft' },
  { path: 'drafts/a2.md', words: 100, status: 'draft' },
  { path: 'drafts/a3.md', words: 100, status: 'draft' },
];

const BOOK_B: readonly ChapterSeed[] = [
  { path: 'drafts/b1.md', words: 40, status: 'draft' },
];

describe('the book on a project switch', () => {
  beforeEach(() => {
    stubMatchMedia(1280, 800);
  });

  it('B6 the switch page reads no book, and Home shows the switched-to book after Switch', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { project: 'a', title: 'Book A', chapters: BOOK_A });
    doubles.api.respond('GET', PROJECTS_PATH, {
      projects: [
        { id: 'a', title: 'Book A', active: true, status: 'ok' },
        { id: 'b', title: 'Book B', active: false, status: 'ok' },
      ],
    });
    doubles.api.respond('POST', ACTIVE_PROJECT_PATH, { active: 'b' });

    const harness: RouterTestingHarness = await renderRoute(
      '/projects/b/switch?to=%2Fhome',
      providers,
    );
    TestBed.inject(BookState);
    await settle(harness);

    // The URL's project (b) is not the active one (a) yet, so no book is read: a's book is not b's.
    expect(manuscriptReads(doubles)).toBe(0);

    // Once the switch is made the server has b active: the route guard and the reads answer for b.
    doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: 'b' });
    respondManuscript(doubles, BOOK_B);
    doubles.api.respond('GET', pendingListPath('b'), { changes: [] });
    buttonNamed(rootOf(harness), 'Switch').click();
    await vi.waitFor(() => {
      expect(TestBed.inject(Router).url).toBe('/projects/b/home');
    }, LOAD_WAIT);
    await settle(harness);
    // Home is for b, but the frame has not yet read b as the active project, so no book is read.
    expect(manuscriptReads(doubles)).toBe(0);

    // The event comes as the server sends it after the switch.
    doubles.events.push({
      module: 'project-store',
      type: 'project-switched',
      data: { from: 'a', to: 'b' },
    });
    await settle(harness);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('Book B');
      expect(textOf(harness)).toContain('40 words · 1 chapter');
    }, LOAD_WAIT);
    expect(textOf(harness)).not.toContain('Book A');
    expect(textOf(harness)).not.toContain('300 words');
  });

  it('B7 a project-switched event reads the open book again, even when the switch is to the same project', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { project: 'a', title: 'Book A', chapters: BOOK_A });
    const harness = await renderRoute('/projects/a/home', providers);
    await settle(harness);
    const before = manuscriptReads(doubles);
    expect(before).toBeGreaterThan(0);

    doubles.events.push({
      module: 'project-store',
      type: 'project-switched',
      data: { from: 'a', to: 'a' },
    });
    await settle(harness);

    expect(manuscriptReads(doubles)).toBeGreaterThan(before);
  });
});
