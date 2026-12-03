// The title of a chapter. Chapters have no title field: the title is the chapter's first level-one heading
// (`# Title`), after any front matter. A file without one is named after its file name.

/** The text after a YAML front matter block, or the whole text when it has none. */
function bodyOf(text: string): string {
  const source = text.replace(/^\uFEFF/, '');
  const lines = source.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return source;
  const close = lines.findIndex(
    (line, index) => index > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(line),
  );
  return close === -1 ? source : lines.slice(close + 1).join('\n');
}

/** The first `# ` heading outside a code fence, without its closing marks or attributes. */
function firstHeadingOf(body: string): string | undefined {
  let inFence = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^ {0,3}(?:```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^# +(.+)$/.exec(line);
    const title = (match?.[1] ?? '')
      .replace(/\s*\{[^}]*\}\s*$/, '')
      .replace(/\s+#+\s*$/, '')
      .trim();
    if (title !== '') return title;
  }
  return undefined;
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

/** The first heading of a chapter's text (after its front matter), or undefined when it has none. */
export function headingOf(text: string): string | undefined {
  return firstHeadingOf(bodyOf(text));
}

/** The title a chapter shows: its first heading when it has one, otherwise its file name. */
export function chapterTitleOf(text: string, path: string): string {
  return headingOf(text) ?? fallbackTitleOf(path);
}
