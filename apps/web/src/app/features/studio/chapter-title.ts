import { lexer, type Token } from 'marked';
import { stripFrontMatter } from '../../shell/front-matter';

// The title of a chapter. Chapters have no title field: the title is the chapter's first level-one heading (`# Title`,
// or a heading underlined with `===`), after any front matter. The Markdown lexer finds it, so a heading inside a code
// fence or an HTML comment is not one. A file without one is named after its file name.

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** The characters of HTML entities (`&amp;`, `&#39;`, `&#x27;`), as a title shows them. */
function decodeEntities(text: string): string {
  return text.replace(
    /&(#[xX][0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g,
    (entity, body: string) => {
      if (body.startsWith('#')) {
        const code =
          body[1] === 'x' || body[1] === 'X'
            ? parseInt(body.slice(2), 16)
            : Number(body.slice(1));
        return code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : entity;
      }
      return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
    },
  );
}

/** The words of inline tokens: their markup is dropped (emphasis and links keep their words, code keeps its text). */
function plainTextOf(tokens: readonly Token[]): string {
  return tokens
    .map((token) => {
      if (token.type === 'html') return '';
      if ('tokens' in token && Array.isArray(token.tokens)) {
        return plainTextOf(token.tokens);
      }
      return 'text' in token && typeof token.text === 'string'
        ? decodeEntities(token.text)
        : '';
    })
    .join('');
}

/**
 * The name of a chapter from its path, for a chapter with no heading: `drafts/the-storm.md` is "The storm".
 * The first letter is capitalised and the separators become spaces.
 */
export function fallbackTitleOf(path: string): string {
  const name = path.split('/').pop() ?? path;
  const words = name.replace(/\.md$/i, '').replace(/[-_]+/g, ' ').trim();
  if (words === '') return path;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The first level-one heading of a chapter's text (after its front matter), as plain text, or undefined when it has
 * none. Attributes (`{#id}`) and closing marks are not part of the title.
 */
export function headingOf(text: string): string | undefined {
  for (const token of lexer(stripFrontMatter(text))) {
    if (token.type !== 'heading' || token.depth !== 1) continue;
    const title = plainTextOf(token.tokens ?? [])
      .replace(/\s*\{[^}]*\}\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (title !== '') return title;
  }
  return undefined;
}

/** The title a chapter shows: its first heading when it has one, otherwise its file name. */
export function chapterTitleOf(text: string, path: string): string {
  return headingOf(text) ?? fallbackTitleOf(path);
}
