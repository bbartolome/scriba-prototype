// The suggestion chips of the writing view. A chip puts its prompt in the message box; the author sends it.
// The wording follows the book's genre pack, so a nonfiction book is not asked about its world rules.

/** One suggestion chip: its label, and the prompt it puts in the message box for a chapter. */
export interface WritingPrompt {
  readonly label: string;
  readonly prompt: (chapter: string) => string;
}

const FICTION: readonly WritingPrompt[] = [
  {
    label: 'Tighten the dialogue',
    prompt: (chapter) => `Tighten the dialogue in "${chapter}".`,
  },
  {
    label: 'What happens next?',
    prompt: (chapter) => `What happens next in "${chapter}"?`,
  },
  {
    label: 'Check this against my world rules',
    prompt: (chapter) => `Check "${chapter}" against my world rules.`,
  },
];

const NONFICTION: readonly WritingPrompt[] = [
  {
    label: 'Tighten this section',
    prompt: (chapter) => `Tighten the writing in "${chapter}".`,
  },
  {
    label: 'What is the main point?',
    prompt: (chapter) => `What is the main point of "${chapter}"?`,
  },
  {
    label: 'Check this against my sources',
    prompt: (chapter) => `Check "${chapter}" against my sources.`,
  },
];

const GENERAL: readonly WritingPrompt[] = [
  {
    label: 'Tighten this page',
    prompt: (chapter) => `Tighten the writing in "${chapter}".`,
  },
  {
    label: 'What comes next?',
    prompt: (chapter) => `What should come next in "${chapter}"?`,
  },
  {
    label: 'Check this against my notes',
    prompt: (chapter) => `Check "${chapter}" against my notes.`,
  },
];

/** The chips for a book's genre pack. A pack the Studio does not name gets the general wording. */
export function promptsFor(
  genrePack: string | undefined,
): readonly WritingPrompt[] {
  if (genrePack === 'fiction') return FICTION;
  if (genrePack === 'nonfiction') return NONFICTION;
  return GENERAL;
}

/**
 * The `ask` query of the writing view that puts the request for the first chapter in the message box. Home's
 * "Ask for the first chapter" link names it (SHL-29 rework), so the request is there when the page opens.
 */
export const FIRST_CHAPTER_ASK = 'first-chapter';

/**
 * The request that starts an empty book. The assistant writes the chapter as a proposal in the drafts folder, which the
 * author accepts in Review; nothing is saved until then. Without a title the request names no book.
 */
export function firstChapterPrompt(title: string | undefined): string {
  const book = title === undefined ? 'this book' : `"${title}"`;
  return `Write the first chapter of ${book} as a new Markdown file in the drafts folder, so I can accept it in Review.`;
}
