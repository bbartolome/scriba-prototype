// The URLs the Studio links to. A project's pages are under `projects/<id>`, and the id is one encoded
// segment. Every link the Home page and the writing view make comes from here.

function projectBase(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}`;
}

/** The project's Home: what to do next. */
export function homePath(projectId: string): string {
  return `${projectBase(projectId)}/home`;
}

/** The writing view, at the chapter in `path` when one is given (`?path=`). */
export function writingPath(projectId: string, path?: string): string {
  const base = `${projectBase(projectId)}/write`;
  return path === undefined ? base : `${base}?path=${encodeURIComponent(path)}`;
}

/** The file editor (Edit pages and notes), at the file in `path` when one is given. */
export function filesPath(projectId: string, path?: string): string {
  const base = `${projectBase(projectId)}/files`;
  return path === undefined ? base : `${base}?path=${encodeURIComponent(path)}`;
}

/** The agent chat of the project. */
export function chatPath(projectId: string): string {
  return `${projectBase(projectId)}/chat`;
}

/** The pending-change list (Review suggestions). */
export function reviewPath(projectId: string): string {
  return `${projectBase(projectId)}/review`;
}

/** The manuscript page (Arrange and export the book). */
export function manuscriptPath(projectId: string): string {
  return `${projectBase(projectId)}/manuscript`;
}

/** The story maps list. */
export function graphsPath(projectId: string): string {
  return `${projectBase(projectId)}/graphs`;
}
