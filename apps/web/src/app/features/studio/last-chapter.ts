/**
 * The chapter a project's writing view last showed, kept in this browser under a key of the project. Storage can be
 * refused (private browsing, a full quota, none at all), so each access is guarded: a refused read says there is no
 * chapter, and a refused write keeps nothing. The caller checks that the chapter is still in the book.
 */

function keyOf(projectId: string): string {
  return `scriba.lastChapter:${projectId}`;
}

/** The path of the chapter the project's writing view last showed, if one was kept and can be read. */
export function lastChapterOf(projectId: string): string | undefined {
  try {
    return localStorage.getItem(keyOf(projectId)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Keeps the chapter on screen for the project's Home to resume at. */
export function rememberChapter(projectId: string, path: string): void {
  try {
    localStorage.setItem(keyOf(projectId), path);
  } catch {
    // Not kept: the next Home opens the first chapter.
  }
}
