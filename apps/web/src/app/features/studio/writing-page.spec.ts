import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shell/api-error';
import { ACTIVE_PROJECT_PATH } from '../../shell/project-store-copies';
import { EFFECTIVE_MODEL_PATH } from '../../shell/providers-copies';
import {
  restoreMatchMedia,
  stubMatchMedia,
} from '../../shell/testing/match-media';
import {
  type BookFakes,
  type BookSeed,
  bookDoubles,
  buttonNamed,
  buttonsNamed,
  chapterText,
  type ChapterSeed,
  renderRoute,
  rootOf,
  seedBook,
  settle,
} from './testing/book-fakes';
import type { ShellTestDoubles } from '../../shell/testing/test-doubles';

/** Lazy routes load in a moment, so a wait gives them up to five seconds. */
const LOAD_WAIT = { timeout: 5000 };

const CHAPTERS: readonly ChapterSeed[] = [
  { path: 'drafts/ch01.md', words: 120, status: 'draft' },
  { path: 'drafts/the-dawn.md', words: 30, status: 'outline' },
];

const FIRST = chapterText('The Storm');
const DAWN = 'Light came slowly over the hills.\n';

/** Sets up the book with its two chapters, and returns the fakes the test uses. */
function setUp(seed: BookSeed = {}): {
  doubles: ShellTestDoubles;
  book: BookFakes;
  providers: ReturnType<typeof bookDoubles>['providers'];
} {
  const { doubles, book, providers } = bookDoubles();
  seedBook(doubles, { chapters: CHAPTERS, connected: true, ...seed });
  book.setFile('drafts/ch01.md', FIRST);
  book.setFile('drafts/the-dawn.md', DAWN);
  return { doubles, book, providers };
}

/** The reading text of the page: the article's text. */
function readingOf(harness: RouterTestingHarness): string {
  harness.detectChanges();
  return (
    rootOf(harness).querySelector('article.page')?.textContent?.trim() ?? ''
  );
}

function outlineOf(harness: RouterTestingHarness): HTMLAnchorElement[] {
  harness.detectChanges();
  return Array.from(
    rootOf(harness).querySelectorAll<HTMLAnchorElement>(
      'nav[aria-label="Chapters"] a.chapter',
    ),
  );
}

function assistantOf(harness: RouterTestingHarness): HTMLElement {
  const aside = rootOf(harness).querySelector<HTMLElement>('aside.assistant');
  if (aside === null) throw new Error('No assistant.');
  return aside;
}

/** Lets a render that is due after the next paint run: a tick, then the page settles. */
async function tick(harness: RouterTestingHarness): Promise<void> {
  await settle(harness);
  TestBed.inject(ApplicationRef).tick();
  await harness.fixture.whenStable();
  harness.detectChanges();
}

/** The focus trap's anchor in front of the sheet (CdkTrapFocus puts one before and one after it). */
function anchorBefore(aside: HTMLElement): HTMLElement | null {
  const sibling = aside.previousElementSibling;
  return sibling instanceof HTMLElement &&
    sibling.classList.contains('cdk-focus-trap-anchor')
    ? sibling
    : null;
}

// A route loads its page and the chat the first time it opens, which can take longer than a test's default.
vi.setConfig({ testTimeout: 15000 });

beforeEach(() => {
  stubMatchMedia(1280, 800);
});

afterEach(() => {
  restoreMatchMedia();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('the writing view: the outline and the reading page', () => {
  it('W1 the outline lists each chapter with its number, title, words and status, and marks the one on screen', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);

    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
      expect(outlineOf(harness)[0]?.textContent).toContain('The Storm');
    }, LOAD_WAIT);

    const [first, second] = outlineOf(harness);
    expect(first?.textContent).toContain('120 words · draft');
    expect(second?.textContent).toContain('30 words · outline');
    expect(first?.getAttribute('aria-current')).toBe('page');
    expect(second?.hasAttribute('aria-current')).toBe(false);
    expect(first?.querySelector('.num')?.textContent?.trim()).toBe('1');
  });

  it('W2 the page shows the chapter text without its front matter, and its heading is the title', async () => {
    const { book, providers } = setUp();
    book.setFile(
      'drafts/ch01.md',
      '---\ntitle: Zebra Anthem\nstatus: draft\n---\n\n# The Storm\n\nRain fell.\n',
    );
    const harness = await renderRoute('/projects/b1/write', providers);

    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Rain fell.');
    }, LOAD_WAIT);
    const page = rootOf(harness).querySelector('article.page');
    expect(page?.querySelector('h1')?.textContent).toBe('The Storm');
    expect(readingOf(harness)).not.toContain('Zebra Anthem');
    // The page's own title is not repeated above its heading.
    expect(rootOf(harness).querySelector('h1.title')).toBeNull();
    expect(rootOf(harness).textContent).toContain('120 words · draft');
  });

  it('W3 ?path= opens that chapter, and a chapter without a heading takes its title from its file name', async () => {
    const { providers } = setUp();
    const harness = await renderRoute(
      '/projects/b1/write?path=drafts%2Fthe-dawn.md',
      providers,
    );

    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Light came slowly');
    }, LOAD_WAIT);
    expect(rootOf(harness).querySelector('h1.title')?.textContent).toBe(
      'The dawn',
    );
    expect(outlineOf(harness)[1]?.getAttribute('aria-current')).toBe('page');
    expect(outlineOf(harness)[0]?.hasAttribute('aria-current')).toBe(false);
  });

  it('W4 a chapter that cannot be read shows its message, and Try again reads it again', async () => {
    const { book, providers } = setUp();
    book.failFile(
      'drafts/ch01.md',
      new ApiError(404, 'FILE_NOT_FOUND', 'The chapter could not be read.'),
    );
    const harness = await renderRoute('/projects/b1/write', providers);

    await vi.waitFor(() => {
      expect(
        rootOf(harness).querySelector('[role="alert"]')?.textContent,
      ).toContain('The chapter could not be read.');
    }, LOAD_WAIT);

    book.setFile('drafts/ch01.md', FIRST);
    buttonNamed(rootOf(harness), 'Try again').click();
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Rain fell on the town.');
    }, LOAD_WAIT);
  });

  it('W5 a book with no chapters says so and links to where one is added', async () => {
    const { providers } = setUp({ chapters: [] });
    const harness = await renderRoute('/projects/b1/write', providers);

    await vi.waitFor(() => {
      expect(rootOf(harness).textContent).toContain(
        'This book has no chapters to read yet.',
      );
    }, LOAD_WAIT);
    // The empty book names the assistant and where its proposal is accepted: Review, not the files.
    const review = Array.from(rootOf(harness).querySelectorAll('a')).find(
      (link) => link.textContent?.trim() === 'Review',
    );
    expect(review?.getAttribute('href')).toBe('/projects/b1/review');
    expect(rootOf(harness).textContent).not.toContain('Add one');
  });

  it('W5b an empty book puts the request for its first chapter in the message box, and sends nothing', async () => {
    const { doubles, providers } = setUp({
      chapters: [],
      genrePack: 'fiction',
    });
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(
        buttonsNamed(rootOf(harness), 'Ask for the first chapter'),
      ).toHaveLength(1);
    }, LOAD_WAIT);

    buttonNamed(rootOf(harness), 'Ask for the first chapter').click();
    await settle(harness);

    const box = rootOf(harness).querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Intent"]',
    );
    expect(box?.value).toBe(
      'Write the first chapter of "The Long Book" as a new Markdown file in the drafts folder, so I can accept it in Review.',
    );
    expect(
      doubles.api.requests.filter((request) => request.method === 'POST'),
    ).toEqual([]);
  });

  it("W5d Home's link to the first chapter puts the request in the message box when the page opens, and the ask query leaves the URL", async () => {
    const { doubles, providers } = setUp({
      chapters: [],
      genrePack: 'fiction',
    });
    const harness = await renderRoute(
      '/projects/b1/write?ask=first-chapter',
      providers,
    );

    await vi.waitFor(() => {
      const box = rootOf(harness).querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Intent"]',
      );
      expect(box?.value).toBe(
        'Write the first chapter of "The Long Book" as a new Markdown file in the drafts folder, so I can accept it in Review.',
      );
    }, LOAD_WAIT);
    await vi.waitFor(() => {
      expect(TestBed.inject(Router).url).toBe('/projects/b1/write');
    }, LOAD_WAIT);
    expect(
      doubles.api.requests.filter((request) => request.method === 'POST'),
    ).toEqual([]);
  });

  it('W5c an empty book with no AI model says so, and links to AI models', async () => {
    const { providers } = setUp({ chapters: [], connected: false });
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(
        buttonsNamed(rootOf(harness), 'Ask for the first chapter'),
      ).toHaveLength(1);
    }, LOAD_WAIT);

    const link = Array.from(rootOf(harness).querySelectorAll('a')).find(
      (anchor) => anchor.textContent?.trim() === 'Connect one in AI models',
    );
    expect(link?.getAttribute('href')).toBe('/providers');
  });

  it('W6 a changed file of the chapter on screen is read again, and so is a reconcile tick', async () => {
    const { doubles, book, providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Rain fell on the town.');
    }, LOAD_WAIT);

    book.setFile('drafts/ch01.md', chapterText('The Storm', 'A changed line.'));
    doubles.events.push({
      module: 'project-store',
      type: 'files-changed',
      data: { projectId: 'b1', paths: ['drafts/ch01.md'] },
    });
    await settle(harness);
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('A changed line.');
    }, LOAD_WAIT);

    book.setFile('drafts/ch01.md', chapterText('The Storm', 'Ticked on.'));
    doubles.events.tick('visible');
    await settle(harness);
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Ticked on.');
    }, LOAD_WAIT);
  });

  it('W7 a reply for an earlier chapter never replaces the chapter on screen', async () => {
    const { book, providers } = setUp();
    const held = book.holdFile('drafts/ch01.md');
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);

    await TestBed.inject(Router).navigateByUrl(
      '/projects/b1/write?path=drafts%2Fthe-dawn.md',
    );
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Light came slowly');
    }, LOAD_WAIT);

    // The first chapter's reply arrives late. It must not show.
    held.next(FIRST);
    held.complete();
    await settle(harness);
    expect(readingOf(harness)).toContain('Light came slowly');
    expect(readingOf(harness)).not.toContain('Rain fell');
    expect(outlineOf(harness)[1]?.getAttribute('aria-current')).toBe('page');
  });

  it('W8 the chapter has its words and status, and Edit this page opens it in the files page', async () => {
    const { providers } = setUp();
    const harness = await renderRoute(
      '/projects/b1/write?path=drafts%2Fthe-dawn.md',
      providers,
    );
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Light came slowly');
    }, LOAD_WAIT);

    const edit = Array.from(rootOf(harness).querySelectorAll('a')).find(
      (link) => link.textContent?.trim() === 'Edit this page',
    );
    expect(edit?.getAttribute('href')).toBe(
      '/projects/b1/files?path=drafts%2Fthe-dawn.md',
    );
    expect(rootOf(harness).textContent).toContain('30 words · outline');
  });
});

describe('the writing view: focus, the assistant and the suggestions', () => {
  it('W9 Focus hides the outline and the assistant on a computer, and Show panels brings them back', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);

    const outline = rootOf(harness).querySelector<HTMLElement>('nav.outline');
    const focus = buttonNamed(rootOf(harness), 'Focus');
    expect(focus.getAttribute('aria-pressed')).toBe('false');
    focus.click();
    await settle(harness);

    expect(
      buttonNamed(rootOf(harness), 'Show panels').getAttribute('aria-pressed'),
    ).toBe('true');
    expect(outline?.hasAttribute('hidden')).toBe(true);
    expect(assistantOf(harness).hasAttribute('hidden')).toBe(true);
    expect(readingOf(harness)).toContain('Rain fell on the town.');

    buttonNamed(rootOf(harness), 'Show panels').click();
    await settle(harness);
    expect(
      buttonNamed(rootOf(harness), 'Focus').getAttribute('aria-pressed'),
    ).toBe('false');
    expect(outline?.hasAttribute('hidden')).toBe(false);
    expect(assistantOf(harness).hasAttribute('hidden')).toBe(false);
  });

  it('W10 a suggestion chip puts its text in the message box, and sends nothing', async () => {
    const { doubles, providers } = setUp({ genrePack: 'fiction' });
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(
        buttonsNamed(rootOf(harness), 'Tighten the dialogue'),
      ).toHaveLength(1);
    }, LOAD_WAIT);

    buttonNamed(rootOf(harness), 'Tighten the dialogue').click();
    await settle(harness);

    const box = rootOf(harness).querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Intent"]',
    );
    expect(box?.value).toBe('Tighten the dialogue in "The Storm".');
    expect(
      doubles.api.requests.filter((request) => request.method === 'POST'),
    ).toEqual([]);
  });

  it.each([
    [
      'fiction',
      'fiction',
      [
        'Tighten the dialogue',
        'What happens next?',
        'Check this against my world rules',
      ],
    ],
    [
      'nonfiction',
      'nonfiction',
      [
        'Tighten this section',
        'What is the main point?',
        'Check this against my sources',
      ],
    ],
    [
      'a pack the Studio does not name',
      'essay',
      ['Tighten this page', 'What comes next?', 'Check this against my notes'],
    ],
  ])(
    'W11 the suggestion chips for %s are worded for the book',
    async (_name, genrePack, labels) => {
      const { providers } = setUp({ genrePack });
      const harness = await renderRoute('/projects/b1/write', providers);

      await vi.waitFor(() => {
        const group = rootOf(harness).querySelector('[role="group"]');
        expect(
          Array.from(group?.querySelectorAll('button') ?? [], (button) =>
            button.textContent?.trim(),
          ),
        ).toEqual(labels);
      }, LOAD_WAIT);
    },
  );

  // The four codes the frame reads as not connected (the shell's NOT_CONNECTED_CODES).
  it.each([
    'PROVIDER_NOT_CONFIGURED',
    'PROVIDER_UNREACHABLE',
    'PROVIDER_UNAUTHORIZED',
    'PROVIDER_MODEL_NOT_FOUND',
  ])(
    'W12 a book whose assistant is not connected (%s) shows the warning, with a link to set one up',
    async (code) => {
      const { doubles, providers } = setUp();
      doubles.api.fail(
        'GET',
        EFFECTIVE_MODEL_PATH,
        new ApiError(409, code, 'The app default cannot answer.'),
      );
      const harness = await renderRoute('/projects/b1/write', providers);

      await vi.waitFor(() => {
        expect(rootOf(harness).querySelector('p.warn')?.textContent).toContain(
          'The assistant is not connected yet.',
        );
      }, LOAD_WAIT);
      const setup =
        rootOf(harness).querySelector<HTMLAnchorElement>('p.warn a');
      expect(setup?.textContent?.trim()).toBe('Set one up');
      expect(setup?.getAttribute('href')).toBe('/providers');
    },
  );

  it('W12b a check that fails for another reason claims nothing: no warning', async () => {
    const { doubles, providers } = setUp();
    doubles.api.fail(
      'GET',
      EFFECTIVE_MODEL_PATH,
      new ApiError(500, 'SERVER', 'Boom.'),
    );
    const harness = await renderRoute('/projects/b1/write', providers);

    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('The Storm');
    }, LOAD_WAIT);
    expect(rootOf(harness).querySelector('p.warn')).toBeNull();
  });

  it('W13 the suggestions waiting link to the review page', async () => {
    const { providers } = setUp({ pending: 2 });
    const harness = await renderRoute('/projects/b1/write', providers);

    await vi.waitFor(() => {
      expect(rootOf(harness).textContent).toContain('2 suggestions to review');
    }, LOAD_WAIT);
    const review = Array.from(rootOf(harness).querySelectorAll('a')).find(
      (link) => link.textContent?.includes('suggestions to review'),
    );
    expect(review?.getAttribute('href')).toBe('/projects/b1/review');
  });
});

describe('the writing view on a phone', () => {
  beforeEach(() => {
    restoreMatchMedia();
    stubMatchMedia(390, 844);
  });

  it('W14a a landscape phone (844 by 390) is a phone: the phone class follows the device class, not the width', async () => {
    restoreMatchMedia();
    stubMatchMedia(844, 390);
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);
    await tick(harness);

    expect(rootOf(harness).querySelector('.writing')?.classList).toContain(
      'phone',
    );
    expect(buttonNamed(rootOf(harness), 'Ask')).toBeDefined();
    expect(assistantOf(harness).hasAttribute('hidden')).toBe(true);
  });

  it('W14 the chapters are chips with the current one marked, reading is the only mode, and the assistant is closed', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);
    await tick(harness);

    expect(outlineOf(harness)[0]?.getAttribute('aria-current')).toBe('page');
    expect(rootOf(harness).textContent).toContain(
      'Reading only on a phone. Edit on a tablet or computer.',
    );
    expect(
      Array.from(rootOf(harness).querySelectorAll('a')).some(
        (link) => link.textContent?.trim() === 'Edit this page',
      ),
    ).toBe(false);
    expect(buttonsNamed(rootOf(harness), 'Focus')).toHaveLength(0);
    expect(assistantOf(harness).hasAttribute('hidden')).toBe(true);
    expect(buttonNamed(rootOf(harness), 'Ask')).toBeDefined();
  });

  it('W15 a chapter chip opens that chapter and moves aria-current to it', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);

    outlineOf(harness)[1]?.click();
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Light came slowly');
    }, LOAD_WAIT);
    expect(outlineOf(harness)[1]?.getAttribute('aria-current')).toBe('page');
    expect(outlineOf(harness)[0]?.hasAttribute('aria-current')).toBe(false);
  });

  it('W16 Ask opens the assistant as a dialog with focus on Close; Escape closes it and returns focus to Ask', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);
    await tick(harness);

    const ask = buttonNamed(rootOf(harness), 'Ask');
    ask.click();
    await tick(harness);

    const aside = assistantOf(harness);
    expect(aside.hasAttribute('hidden')).toBe(false);
    expect(aside.getAttribute('role')).toBe('dialog');
    expect(aside.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement?.textContent?.trim()).toBe('Close');

    aside.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await tick(harness);
    expect(aside.hasAttribute('hidden')).toBe(true);
    expect(document.activeElement).toBe(ask);
  });

  it('W17 the backdrop and the Close button each close the sheet, and Close returns focus to Ask', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);
    await tick(harness);

    const ask = buttonNamed(rootOf(harness), 'Ask');
    const aside = assistantOf(harness);
    ask.click();
    await tick(harness);
    expect(aside.hasAttribute('hidden')).toBe(false);

    rootOf(harness).querySelector<HTMLElement>('.scrim')?.click();
    await tick(harness);
    expect(aside.hasAttribute('hidden')).toBe(true);

    ask.click();
    await tick(harness);
    buttonNamed(aside, 'Close').click();
    await tick(harness);
    expect(aside.hasAttribute('hidden')).toBe(true);
    expect(document.activeElement).toBe(ask);
  });

  it('W18 while the sheet is open, its focus trap is in place', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);
    await tick(harness);

    buttonNamed(rootOf(harness), 'Ask').click();
    await tick(harness);
    // The trap's anchors sit beside the sheet. They take a tab stop only while the trap is on.
    const aside = assistantOf(harness);
    expect(anchorBefore(aside)?.getAttribute('tabindex')).toBe('0');

    buttonNamed(aside, 'Close').click();
    await tick(harness);
    expect(anchorBefore(aside)?.hasAttribute('tabindex') ?? false).toBe(false);
  });

  it('W19 on a phone the selected chapter chip is scrolled into view', async () => {
    const { providers } = setUp();
    const scrolled: string[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.textContent?.trim() ?? '');
    };
    try {
      const harness = await renderRoute(
        '/projects/b1/write?path=drafts%2Fthe-dawn.md',
        providers,
      );
      await vi.waitFor(() => {
        expect(readingOf(harness)).toContain('Light came slowly');
      }, LOAD_WAIT);
      await tick(harness);
      expect(scrolled.some((text) => text.includes('The dawn'))).toBe(true);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('W20 Escape closes the sheet from the page, and the page behind does not scroll while the sheet is open', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);
    await tick(harness);

    buttonNamed(rootOf(harness), 'Ask').click();
    await tick(harness);
    const aside = assistantOf(harness);
    expect(document.body.style.overflow).toBe('hidden');

    // Focus is on the page, not in the sheet (as after a Send or a tap on plain text): Escape still closes it.
    document.body.focus();
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await tick(harness);
    expect(aside.hasAttribute('hidden')).toBe(true);
    expect(document.body.style.overflow).toBe('');
  });

  it('W21 focus that leaves the open sheet for nothing comes back to the sheet', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write', providers);
    await vi.waitFor(() => {
      expect(outlineOf(harness)).toHaveLength(2);
    }, LOAD_WAIT);
    await tick(harness);

    buttonNamed(rootOf(harness), 'Ask').click();
    await tick(harness);
    const aside = assistantOf(harness);
    expect(aside.getAttribute('tabindex')).toBe('-1');

    // A tap on plain text moves the focus to the page: the sheet takes it back.
    buttonNamed(aside, 'Close').blur();
    await tick(harness);
    expect(document.activeElement).toBe(aside);
    expect(aside.hasAttribute('hidden')).toBe(false);
  });

  it('W22 the page scroll is restored to its own setting when the sheet closes', async () => {
    const { providers } = setUp();
    document.body.style.overflow = 'auto';
    try {
      const harness = await renderRoute('/projects/b1/write', providers);
      await vi.waitFor(() => {
        expect(outlineOf(harness)).toHaveLength(2);
      }, LOAD_WAIT);
      await tick(harness);

      buttonNamed(rootOf(harness), 'Ask').click();
      await tick(harness);
      expect(document.body.style.overflow).toBe('hidden');

      buttonNamed(assistantOf(harness), 'Close').click();
      await tick(harness);
      expect(document.body.style.overflow).toBe('auto');
    } finally {
      document.body.style.overflow = '';
    }
  });
});

/** The text of the page's alert, or undefined when the page has none. */
function alertOf(harness: RouterTestingHarness): string | undefined {
  harness.detectChanges();
  return rootOf(harness).querySelector('[role="alert"]')?.textContent?.trim();
}

/** The link of the alert that goes to the first chapter. */
function firstChapterLinkOf(
  harness: RouterTestingHarness,
): HTMLAnchorElement | undefined {
  return Array.from(
    rootOf(harness).querySelectorAll<HTMLAnchorElement>('[role="alert"] a'),
  ).find((link) => link.textContent?.trim() === 'Go to the first chapter');
}

describe('the writing view: the path of the URL', () => {
  it('W23 a path that is not a chapter is never read: the page says the chapter is not found, and links to the first one', async () => {
    const { providers, book } = setUp();
    const harness = await renderRoute(
      '/projects/b1/write?path=project.yaml',
      providers,
    );
    await vi.waitFor(() => {
      expect(alertOf(harness)).toContain('Chapter not found.');
    }, LOAD_WAIT);

    expect(book.reads).not.toContain('project.yaml');
    expect(readingOf(harness)).toBe('');
    expect(firstChapterLinkOf(harness)?.getAttribute('href')).toMatch(
      /path=drafts(%2F|\/)ch01\.md$/,
    );
  });

  it('W24 an empty path is no path: the first chapter is on screen, with no alert', async () => {
    const { providers } = setUp();
    const harness = await renderRoute('/projects/b1/write?path=', providers);
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Rain fell on the town.');
    }, LOAD_WAIT);
    expect(alertOf(harness)).toBeUndefined();
  });

  it('W25 the link to the first chapter opens it', async () => {
    const { providers } = setUp();
    const harness = await renderRoute(
      '/projects/b1/write?path=drafts%2Fmissing.md',
      providers,
    );
    await vi.waitFor(() => {
      expect(firstChapterLinkOf(harness)).toBeDefined();
    }, LOAD_WAIT);

    firstChapterLinkOf(harness)?.click();
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Rain fell on the town.');
    }, LOAD_WAIT);
    expect(alertOf(harness)).toBeUndefined();
    expect(TestBed.inject(Router).url).toMatch(/path=drafts(%2F|\/)ch01\.md$/);
  });

  it('W26 a project change drops the path of the old book from the URL', async () => {
    const { doubles, providers } = setUp();
    const harness = await renderRoute(
      '/projects/b1/write?path=drafts%2Fthe-dawn.md',
      providers,
    );
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Light came slowly');
    }, LOAD_WAIT);

    // The server's active project is b2 now, so the URL of b2 is allowed and the page is for b2.
    doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: 'b2' });
    await harness.navigateByUrl('/projects/b2/write?path=drafts%2Fthe-dawn.md');
    await vi.waitFor(() => {
      expect(TestBed.inject(Router).url).toBe('/projects/b2/write');
    }, LOAD_WAIT);
  });
});

describe('the assistant column on a computer', () => {
  it('W27 the latest turn of the assistant is brought into view while the run writes', async () => {
    const { doubles, providers } = setUp();
    const scrolled: string[] = [];
    const original = Element.prototype.scrollIntoView;
    // The turns are the stream's articles: a scroll into view of one of them is recorded by its class.
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.className);
    };
    try {
      const harness = await renderRoute('/projects/b1/write', providers);
      await vi.waitFor(() => {
        expect(outlineOf(harness)).toHaveLength(2);
      }, LOAD_WAIT);
      await tick(harness);
      scrolled.length = 0;

      doubles.events.push({
        module: 'agent-loop',
        type: 'run-started',
        data: { runId: 'r1', seq: 1 },
      });
      doubles.events.push({
        module: 'agent-loop',
        type: 'token-delta',
        data: { runId: 'r1', seq: 2, text: 'Hel' },
      });
      await tick(harness);
      expect(scrolled).toContain('turn');
      expect(
        rootOf(harness).querySelector('section.stream')?.lastElementChild
          ?.className,
      ).toBe('turn');
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

describe('the writing view: the chapter Home resumes at', () => {
  it('W28 the chapter on screen is kept for the project, so its Home resumes there', async () => {
    const { providers } = setUp();
    const harness = await renderRoute(
      '/projects/b1/write?path=drafts%2Fthe-dawn.md',
      providers,
    );
    await vi.waitFor(() => {
      expect(readingOf(harness)).toContain('Light came slowly');
    }, LOAD_WAIT);

    expect(localStorage.getItem('scriba.lastChapter:b1')).toBe(
      'drafts/the-dawn.md',
    );
  });
});
