// The front matter of a Markdown text: a YAML block at its start, between `---` lines (or a closing `...`). It is
// hidden for display (the reading page) and for the title of a chapter, by the one rule (decision 5). The rule
// follows Pandoc's block shape, with a guard for prose and for scene breaks: a block counts only when every line
// between its marks is YAML-shaped (a mapping key, a comment, or a continuation line) and at least one is a key.
// So a leading `---` that is a scene break, with prose or a heading between it and the next `---`, is kept.

const BOM = '\u{FEFF}';
const OPENING = /^---[ \t]*$/;
const CLOSING = /^(?:---|\.\.\.)[ \t]*$/;
const BLANK = /^[ \t]*$/;
// A mapping key, as the guard reads it. A stand-in for a YAML parser, which the front matter never reaches.
const KEY = /^[^\s#:][^:]*:(?:[ \t]|$)/;
// A line a YAML block may hold: a key, a comment, an indented continuation, or a sequence item.
const YAML_LINE = /^(?:#|[^\s#:][^:]*:(?:[ \t]|$)|[ \t]+\S|-(?:[ \t]|$))/;
const LEADING_BLANK_LINES = /^(?:[ \t]*(?:\r\n|\n|\r))+/;

function bare(line: string): string {
  return line.replace(/(?:\r\n|\n|\r)$/, '');
}

/** The text after a leading front-matter block, or the whole text (without its byte-order mark) when it has none. */
export function stripFrontMatter(text: string): string {
  const source = text.startsWith(BOM) ? text.slice(1) : text;
  const lines = source.match(/[^\r\n]*(?:\r\n|\n|\r)|[^\r\n]+$/g) ?? [];
  const [opening, second] = lines;
  if (opening === undefined || second === undefined) return source;
  if (!OPENING.test(bare(opening))) return source;
  if (BLANK.test(bare(second))) return source;
  for (let i = 1; i < lines.length; i++) {
    if (!CLOSING.test(bare(lines[i]))) continue;
    const between = lines
      .slice(1, i)
      .map(bare)
      .filter((line) => !BLANK.test(line));
    const yaml =
      between.length === 0 ||
      (between.some((line) => KEY.test(line)) &&
        between.every((line) => YAML_LINE.test(line)));
    if (!yaml) return source;
    return lines
      .slice(i + 1)
      .join('')
      .replace(LEADING_BLANK_LINES, '');
  }
  return source;
}
