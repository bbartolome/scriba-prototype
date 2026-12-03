import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shell/api-error';
import { EFFECTIVE_MODEL_PATH } from '../../shell/providers-copies';
import { restoreMatchMedia } from '../../shell/testing/match-media';
import {
  bookDoubles,
  buttonNamed,
  type ChapterSeed,
  renderRoute,
  respondManuscript,
  rootOf,
  seedBook,
  settle,
} from './testing/book-fakes';
import { MANUSCRIPT_PATH, pendingListPath } from './studio-contract';

/** Lazy routes load in a moment, so a wait gives them up to five seconds. */
const LOAD_WAIT = { timeout: 5000 };

// The chapter a writing view kept can be left in storage by another file that shares this environment: each test
// starts with none kept.
beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  restoreMatchMedia();
  localStorage.clear();
});

const CHAPTERS: readonly ChapterSeed[] = [
  { path: 'drafts/ch01.md', words: 120, status: 'draft' },
  { path: 'drafts/ch02.md', words: 30, status: 'outline' },
];

interface StepView {
  readonly title: string;
  readonly done: boolean;
  readonly next: boolean;
  readonly detail: string;
  readonly href: string;
}

/** The five steps as the page shows them, in order. */
function stepsOf(harness: RouterTestingHarness): StepView[] {
  const root = rootOf(harness);
  harness.detectChanges();
  return Array.from(
    root.querySelectorAll<HTMLAnchorElement>('ol li a.step'),
    (step) => ({
      title: step.querySelector('b')?.textContent?.trim() ?? '',
      done: step.classList.contains('done'),
      next: step.classList.contains('next'),
      detail: step.querySelector('small')?.textContent?.trim() ?? '',
      href: step.getAttribute('href') ?? '',
    }),
  );
}

function textOf(harness: RouterTestingHarness): string {
  harness.detectChanges();
  return rootOf(harness).textContent ?? '';
}

function alertOf(harness: RouterTestingHarness): string {
  harness.detectChanges();
  return (
    rootOf(harness).querySelector('[role="alert"]')?.textContent ?? ''
  ).trim();
}

describe('the project Home', () => {
  it('HP1 the hero names the book with its words and chapters, and Continue writing opens the writing view', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { chapters: CHAPTERS, title: 'The Long Book' });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('150 words · 2 chapters');
      expect(textOf(harness)).toContain('The Long Book');
    }, LOAD_WAIT);

    const write = rootOf(harness).querySelector<HTMLAnchorElement>('a.solid');
    expect(write?.textContent?.trim()).toBe('Continue writing');
    expect(write?.getAttribute('href')).toBe('/projects/b1/write');
  });

  it('HP2 with steps 1 to 3 done and suggestions waiting, step 4 is next, and steps 4 and 5 are never done', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, {
      chapters: CHAPTERS,
      connected: true,
      conversations: 1,
      pending: 3,
    });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      const steps = stepsOf(harness);
      expect(steps[3]?.detail).toBe('3 waiting for you');
    }, LOAD_WAIT);

    const steps = stepsOf(harness);
    expect(steps.map((step) => step.done)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(steps.map((step) => step.next)).toEqual([
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(steps[1]?.detail).toBe('150 words so far');
    expect(steps[3]?.href).toBe('/projects/b1/review');
    expect(steps[4]?.detail).toBe('PDF, EPUB, Word or Markdown');
    expect(steps[4]?.href).toBe('/projects/b1/manuscript');
  });

  it('HP3 with the assistant not connected and no words, step 1 is next and links to the providers page', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, {
      chapters: [{ path: 'drafts/ch01.md', words: 0 }],
      connected: false,
    });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(stepsOf(harness)[0]?.detail).toBe(
        'The assistant cannot answer until this works.',
      );
    }, LOAD_WAIT);

    const steps = stepsOf(harness);
    expect(steps[0]).toMatchObject({
      done: false,
      next: true,
      href: '/providers',
    });
    expect(steps[1]?.done).toBe(false);
    expect(steps[1]?.next).toBe(false);
    expect(steps[1]?.detail).toBe('0 words so far');
  });

  it('HP4 while the manuscript is loading, step 2 is not done and nothing is highlighted; the answer then completes it', async () => {
    const { doubles, book, providers } = bookDoubles();
    seedBook(doubles, {
      chapters: CHAPTERS,
      connected: true,
      conversations: 0,
    });
    const held = book.holdRoute(MANUSCRIPT_PATH);
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('Counting your words');
    }, LOAD_WAIT);
    const loading = stepsOf(harness);
    expect(loading[0]?.done).toBe(true);
    expect(loading[1]).toMatchObject({ done: false, next: false });
    expect(loading[1]?.detail).toBe('Counting words…');
    expect(loading.some((step) => step.next)).toBe(false);
    expect(
      rootOf(harness).querySelector('.hero [aria-busy="true"]'),
    ).not.toBeNull();

    // The answer arrives with 120 words: step 2 is done, and step 3 is next (no conversation yet).
    held.next({
      entries: [
        {
          path: 'drafts/ch01.md',
          part: 'body',
          status: 'draft',
          words: 120,
          graphOrdered: false,
          inOrderField: true,
        },
      ],
      totals: { body: 120, manuscript: 120 },
      orderSource: 'project',
      warnings: [],
      revision: `sha256:${'a'.repeat(64)}`,
    });
    held.complete();
    await settle(harness);
    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('120 words · 1 chapter');
    }, LOAD_WAIT);
    const steps = stepsOf(harness);
    expect(steps[1]?.done).toBe(true);
    expect(steps[2]).toMatchObject({ done: false, next: true });
  });

  it('HP5 a failed manuscript read shows its message, and Try again reads the book again', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, {
      chapters: CHAPTERS,
      connected: true,
      conversations: 1,
    });
    doubles.api.fail(
      'GET',
      MANUSCRIPT_PATH,
      new ApiError(500, 'SERVER', 'Could not read the manuscript.'),
    );
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(alertOf(harness)).toContain('Could not read the manuscript.');
    }, LOAD_WAIT);
    expect(textOf(harness)).toContain('The word count is not available.');
    // Step 2 claims nothing while its count is unknown, and the walk stops there.
    expect(stepsOf(harness).some((step) => step.next)).toBe(false);

    respondManuscript(doubles, CHAPTERS);
    buttonNamed(rootOf(harness), 'Try again').click();
    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('150 words · 2 chapters');
    }, LOAD_WAIT);
    expect(alertOf(harness)).toBe('');
  });

  it('HP6 a book with no chapters says so, and links to where a chapter is added', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { chapters: [], connected: true });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('Your book has no chapters yet.');
    }, LOAD_WAIT);
    const links = Array.from(rootOf(harness).querySelectorAll('a'));
    const hrefOf = (text: string) =>
      links
        .find((anchor) => anchor.textContent?.trim() === text)
        ?.getAttribute('href');
    // The next step is the assistant's first chapter, and its proposal is accepted in Review.
    expect(hrefOf('Ask for the first chapter')).toBe(
      '/projects/b1/write?ask=first-chapter',
    );
    expect(hrefOf('Review')).toBe('/projects/b1/review');
    expect(textOf(harness)).not.toContain('Edit pages and notes');
    expect(textOf(harness)).not.toContain('AI model'.concat(' first'));
    expect(textOf(harness)).toContain('0 chapters');
  });

  it('HP6b a book with no chapters and no AI model says the assistant needs one, and links to AI models', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { chapters: [], connected: false });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain(
        'The assistant needs an AI model first.',
      );
    }, LOAD_WAIT);
    const link = Array.from(rootOf(harness).querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Connect one in AI models',
    );
    expect(link?.getAttribute('href')).toBe('/providers');
  });

  it('HP7 a failed suggestions read is said, is retried, and claims no suggestion', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, {
      chapters: CHAPTERS,
      connected: true,
      conversations: 1,
    });
    doubles.api.fail(
      'GET',
      pendingListPath('b1'),
      new ApiError(500, 'SERVER', 'Boom.'),
    );
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(alertOf(harness)).toContain('Some of these checks failed.');
    }, LOAD_WAIT);
    expect(stepsOf(harness)[3]?.detail).toBe(
      'Could not check the suggestions.',
    );
    expect(stepsOf(harness)[3]?.next).toBe(false);
    expect(stepsOf(harness)[4]?.next).toBe(false);

    doubles.api.respond('GET', pendingListPath('b1'), { changes: [] });
    buttonNamed(rootOf(harness), 'Try again').click();
    await vi.waitFor(() => {
      expect(stepsOf(harness)[3]?.detail).toBe('Nothing waiting right now.');
    }, LOAD_WAIT);
    expect(stepsOf(harness)[4]?.next).toBe(true);
  });

  it('HP8 an assistant check that fails claims nothing, and no step is highlighted', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, {
      chapters: CHAPTERS,
      connected: true,
      conversations: 1,
    });
    doubles.api.fail(
      'GET',
      EFFECTIVE_MODEL_PATH,
      new ApiError(500, 'SERVER', 'Boom.'),
    );
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(stepsOf(harness)[0]?.detail).toBe(
        'Could not check the assistant.',
      );
    }, LOAD_WAIT);
    const steps = stepsOf(harness);
    expect(steps[0]?.done).toBe(false);
    expect(steps.some((step) => step.next)).toBe(false);
    expect(alertOf(harness)).toContain('Some of these checks failed.');
  });

  // The four codes the frame reads as not connected (the shell's NOT_CONNECTED_CODES): step 1 is next,
  // and it is not a failed check, so no alert shows.
  it.each([
    'PROVIDER_NOT_CONFIGURED',
    'PROVIDER_UNREACHABLE',
    'PROVIDER_UNAUTHORIZED',
    'PROVIDER_MODEL_NOT_FOUND',
  ])(
    'HP10 a provider that cannot answer (%s) makes step 1 the next step, and the other steps still say what they know',
    async (code) => {
      const { doubles, providers } = bookDoubles();
      seedBook(doubles, {
        chapters: CHAPTERS,
        connected: true,
        conversations: 1,
        pending: 2,
      });
      doubles.api.fail(
        'GET',
        EFFECTIVE_MODEL_PATH,
        new ApiError(503, code, 'The provider did not answer.'),
      );
      const harness = await renderRoute('/projects/b1/home', providers);

      await vi.waitFor(() => {
        expect(stepsOf(harness)[0]?.detail).toBe(
          'The assistant cannot answer until this works.',
        );
      }, LOAD_WAIT);
      const steps = stepsOf(harness);
      expect(steps[0]).toMatchObject({
        done: false,
        next: true,
        href: '/providers',
      });
      expect(steps.slice(1).some((step) => step.next)).toBe(false);
      expect(alertOf(harness)).toBe('');
      expect(steps[1]?.detail).toBe('150 words so far');
      expect(steps[3]?.detail).toBe('2 waiting for you');
    },
  );

  it('HP11 while the assistant check is pending, the rest of the page is usable and nothing is highlighted', async () => {
    const { doubles, book, providers } = bookDoubles();
    seedBook(doubles, {
      chapters: CHAPTERS,
      connected: true,
      conversations: 1,
      pending: 2,
    });
    book.holdRoute(EFFECTIVE_MODEL_PATH);
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(stepsOf(harness)[1]?.detail).toBe('150 words so far');
      expect(stepsOf(harness)[3]?.detail).toBe('2 waiting for you');
    }, LOAD_WAIT);
    const pending = stepsOf(harness);
    expect(pending[0]?.detail).toBe('Checking the assistant…');
    expect(pending.some((step) => step.next)).toBe(false);
    expect(alertOf(harness)).toBe('');
    expect(
      rootOf(harness)
        .querySelector<HTMLAnchorElement>('a.solid')
        ?.getAttribute('href'),
    ).toBe('/projects/b1/write');

    book.releaseRoute(EFFECTIVE_MODEL_PATH, {
      choice: { providerId: 'mock', model: 'gemma3' },
      source: 'app',
      contextSize: 8192,
    });
    await vi.waitFor(() => {
      expect(stepsOf(harness)[0]?.detail).toBe(
        'Connected. The assistant can answer.',
      );
    }, LOAD_WAIT);
    expect(stepsOf(harness)[3]?.next).toBe(true);
  });

  it('HP9 the page links to all pages and notes, and to the story maps', async () => {
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { chapters: CHAPTERS, connected: true });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('All pages and notes');
    }, LOAD_WAIT);
    const links = Array.from(
      rootOf(harness).querySelectorAll<HTMLAnchorElement>('a.pill'),
    );
    expect(
      links.map((link) => [
        link.textContent?.trim(),
        link.getAttribute('href'),
      ]),
    ).toEqual([
      ['All pages and notes', '/projects/b1/files'],
      ['Story maps', '/projects/b1/graphs'],
    ]);
  });
});

describe('the project Home: Continue writing resumes the chapter last read', () => {
  it('HP2 the chapter the writing view last showed is the one Continue writing opens, and the hero says so', async () => {
    localStorage.setItem('scriba.lastChapter:b1', 'drafts/ch02.md');
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { chapters: CHAPTERS });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('Pick up where you left off.');
    }, LOAD_WAIT);
    const write = rootOf(harness).querySelector<HTMLAnchorElement>('a.solid');
    expect(write?.getAttribute('href')).toBe(
      '/projects/b1/write?path=drafts%2Fch02.md',
    );
  });

  it('HP3 a remembered chapter the book no longer has is not opened: Continue writing opens the first chapter', async () => {
    localStorage.setItem('scriba.lastChapter:b1', 'drafts/gone.md');
    const { doubles, providers } = bookDoubles();
    seedBook(doubles, { chapters: CHAPTERS });
    const harness = await renderRoute('/projects/b1/home', providers);

    await vi.waitFor(() => {
      expect(textOf(harness)).toContain('Start with your first chapter.');
    }, LOAD_WAIT);
    const write = rootOf(harness).querySelector<HTMLAnchorElement>('a.solid');
    expect(write?.getAttribute('href')).toBe('/projects/b1/write');
  });

  it('HP4 storage that refuses to be read is no remembered chapter: the page still opens the first one', async () => {
    const spy = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('Storage is not available.');
      });
    try {
      const { doubles, providers } = bookDoubles();
      seedBook(doubles, { chapters: CHAPTERS });
      const harness = await renderRoute('/projects/b1/home', providers);

      await vi.waitFor(() => {
        expect(textOf(harness)).toContain('Start with your first chapter.');
      }, LOAD_WAIT);
      const write = rootOf(harness).querySelector<HTMLAnchorElement>('a.solid');
      expect(write?.getAttribute('href')).toBe('/projects/b1/write');
    } finally {
      spy.mockRestore();
    }
  });
});
