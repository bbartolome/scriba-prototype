import type { ApiPath, ResponseSchema } from '../../shell';

// Hand-written copies of the routes and response shapes the Studio reads (the Home page and the writing
// view). This file imports only types from the contract: the browser ships no runtime zod, so a value
// import would not load. studio-contract.spec.ts checks each copy against the contract.

/** GET of the manuscript view (`MANUSCRIPT_ROUTE`). The Studio reads the entries and the totals. */
export const MANUSCRIPT_PATH = '/api/compile-export/manuscript' as ApiPath;

/** GET of the agent conversations of the active project (`AGENT_CONVERSATIONS_ROUTE`). */
export const AGENT_CONVERSATIONS_PATH =
  '/api/agent-loop/conversations' as ApiPath;

/** The open-change list of one project (`PROJECT_PENDING_ROUTE`), with its id encoded as one segment. */
export function pendingListPath(projectId: string): ApiPath {
  return `/api/project-store/projects/${encodeURIComponent(projectId)}/pending` as ApiPath;
}

/** The status values of a manuscript file (`MANUSCRIPT_STATUSES`). */
export type ManuscriptStatusValue = 'outline' | 'draft' | 'revised' | 'final';

/** The part values of a manuscript file (`MANUSCRIPT_PARTS`). */
export type ManuscriptPartValue = 'front' | 'body' | 'back';

/** One manuscript file, as the Studio reads it. */
export interface ManuscriptFile {
  readonly path: string;
  readonly part: ManuscriptPartValue;
  readonly status: ManuscriptStatusValue;
  readonly words: number;
}

/** The manuscript view, as the Studio reads it: its files in order, and the word totals. */
export interface ManuscriptReadout {
  readonly entries: readonly ManuscriptFile[];
  readonly totals: { readonly body: number; readonly manuscript: number };
}

const STATUSES: readonly ManuscriptStatusValue[] = [
  'outline',
  'draft',
  'revised',
  'final',
];
const PARTS: readonly ManuscriptPartValue[] = ['front', 'body', 'back'];

// MANUSCRIPT_PATH_PATTERN of the contract: a `drafts/` path, with no `.` or `..` segment and no backslash.
const MANUSCRIPT_PATH_PATTERN =
  /^drafts\/(?:(?!\.{1,2}(?:\/|$))[^/\\\0]+\/)*(?!\.{1,2}$)[^/\\\0]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** One file, checked as the contract's manuscript entry schema checks the fields the Studio reads. */
function fileOf(value: unknown): ManuscriptFile | undefined {
  if (!isRecord(value)) return undefined;
  const { path, part, status, words } = value;
  if (
    typeof path !== 'string' ||
    !MANUSCRIPT_PATH_PATTERN.test(path) ||
    !PARTS.some((known) => known === part) ||
    !STATUSES.some((known) => known === status) ||
    !isCount(words)
  ) {
    return undefined;
  }
  return {
    path,
    part: part as ManuscriptPartValue,
    status: status as ManuscriptStatusValue,
    words,
  };
}

/** Response of GET the manuscript route (`manuscriptViewSchema`), for the fields the Studio reads. */
export const manuscriptCopy: ResponseSchema<ManuscriptReadout> = {
  safeParse(data) {
    if (!isRecord(data) || !Array.isArray(data['entries'])) {
      return { success: false, error: 'the manuscript has no entries list' };
    }
    const files: ManuscriptFile[] = [];
    for (const item of data['entries']) {
      const file = fileOf(item);
      if (file === undefined) {
        return { success: false, error: 'an entry does not match' };
      }
      files.push(file);
    }
    const totals = data['totals'];
    if (
      !isRecord(totals) ||
      !isCount(totals['body']) ||
      !isCount(totals['manuscript'])
    ) {
      return { success: false, error: 'totals do not match' };
    }
    return {
      success: true,
      data: {
        entries: files,
        totals: { body: totals['body'], manuscript: totals['manuscript'] },
      },
    };
  },
};

/** Response of GET .../pending (`pendingListSchema`): only the count of open changes is read. */
export const pendingListCopy: ResponseSchema<{ readonly count: number }> = {
  safeParse(data) {
    const changes = isRecord(data) ? data['changes'] : undefined;
    if (!Array.isArray(changes)) {
      return { success: false, error: 'changes is not a list' };
    }
    return { success: true, data: { count: changes.length } };
  },
};

/** Response of GET the conversations route (`conversationListSchema`): only the count is read. */
export const conversationListCopy: ResponseSchema<{ readonly count: number }> =
  {
    safeParse(data) {
      const list = isRecord(data) ? data['conversations'] : undefined;
      if (!Array.isArray(list)) {
        return { success: false, error: 'conversations is not a list' };
      }
      return { success: true, data: { count: list.length } };
    },
  };

/**
 * The project a pending event or a files-changed event names, when the event has the shape its contract
 * schema gives. Undefined otherwise.
 */
export function eventProjectOf(data: unknown): string | undefined {
  if (!isRecord(data)) return undefined;
  const { projectId } = data;
  return typeof projectId === 'string' && projectId !== ''
    ? projectId
    : undefined;
}

/** The paths of a files-changed event (`filesChangedDataSchema`), when it has that shape. */
export function changedPathsOf(data: unknown): readonly string[] {
  if (!isRecord(data) || !Array.isArray(data['paths'])) return [];
  return data['paths'].filter(
    (path): path is string => typeof path === 'string' && path !== '',
  );
}
