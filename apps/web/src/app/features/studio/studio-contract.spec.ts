import {
  AGENT_CONVERSATIONS_ROUTE,
  conversationListSchema,
} from '@bbartolome/scriba-contracts/agent-loop';
import {
  MANUSCRIPT_ROUTE,
  manuscriptViewSchema,
} from '@bbartolome/scriba-contracts/compile-export';
import {
  filesChangedDataSchema,
  PROJECT_PENDING_ROUTE,
  pendingListSchema,
} from '@bbartolome/scriba-contracts/project-store';
import { describe, expect, it } from 'vitest';
import {
  AGENT_CONVERSATIONS_PATH,
  changedPathsOf,
  conversationListCopy,
  eventProjectOf,
  MANUSCRIPT_PATH,
  manuscriptCopy,
  pendingListCopy,
  pendingListPath,
} from './studio-contract';

type Checkable = { safeParse(data: unknown): { success: boolean } };

/** A copy takes a sample the contract takes, and refuses one the contract refuses. */
function agreesWithContract(
  copy: Checkable,
  contract: Checkable,
  samples: { valid: unknown[]; invalid: unknown[] },
): void {
  for (const sample of samples.valid) {
    expect(contract.safeParse(sample).success).toBe(true);
    expect(copy.safeParse(sample).success).toBe(true);
  }
  for (const sample of samples.invalid) {
    expect(contract.safeParse(sample).success).toBe(false);
    expect(copy.safeParse(sample).success).toBe(false);
  }
}

const FILE = {
  path: 'drafts/ch01.md',
  part: 'body',
  status: 'draft',
  words: 120,
  graphOrdered: false,
  inOrderField: true,
};

const VIEW = {
  entries: [FILE],
  totals: { body: 120, manuscript: 150 },
  orderSource: 'project',
  warnings: [],
  revision: `sha256:${'a'.repeat(64)}`,
};

describe('studio contract copies', () => {
  it('S1 the manuscript copy takes the views the contract takes, and refuses the ones it refuses', () => {
    agreesWithContract(manuscriptCopy, manuscriptViewSchema, {
      valid: [
        VIEW,
        { ...VIEW, entries: [] },
        { ...VIEW, entries: [{ ...FILE, part: 'front', status: 'final' }] },
      ],
      invalid: [
        { ...VIEW, entries: [{ ...FILE, path: 'notes/a.md' }] },
        { ...VIEW, entries: [{ ...FILE, path: 'drafts/../a.md' }] },
        { ...VIEW, entries: [{ ...FILE, status: 'done' }] },
        { ...VIEW, entries: [{ ...FILE, words: -1 }] },
        { ...VIEW, totals: { body: 1 } },
        { ...VIEW, entries: 'nope' },
      ],
    });
  });

  it('S2 the pending copy counts the changes the contract lists', () => {
    agreesWithContract(pendingListCopy, pendingListSchema, {
      valid: [{ changes: [] }],
      invalid: [{}, { changes: 'two' }],
    });
    expect(pendingListCopy.safeParse({ changes: [] })).toEqual({
      success: true,
      data: { count: 0 },
    });
  });

  it('S3 the conversation copy counts the list the contract lists', () => {
    agreesWithContract(conversationListCopy, conversationListSchema, {
      valid: [{ conversations: [] }],
      invalid: [{}, { conversations: null }],
    });
  });

  it('S4 the event helpers read the files-changed data the contract gives', () => {
    const data = { projectId: 'b1', paths: ['drafts/ch01.md', 'notes/a.md'] };
    expect(filesChangedDataSchema.safeParse(data).success).toBe(true);
    expect(eventProjectOf(data)).toBe('b1');
    expect(changedPathsOf(data)).toEqual(['drafts/ch01.md', 'notes/a.md']);

    expect(filesChangedDataSchema.safeParse({ projectId: 'b1' }).success).toBe(
      false,
    );
    expect(eventProjectOf({ projectId: '' })).toBeUndefined();
    expect(changedPathsOf({ projectId: 'b1', paths: [1, ''] })).toEqual([]);
  });

  it('S5 the routes are the contract routes, with the project id encoded as one segment', () => {
    expect(MANUSCRIPT_PATH).toBe(MANUSCRIPT_ROUTE);
    expect(AGENT_CONVERSATIONS_PATH).toBe(AGENT_CONVERSATIONS_ROUTE);
    expect(pendingListPath('b1')).toBe(
      PROJECT_PENDING_ROUTE.replace(':projectId', 'b1'),
    );
    expect(pendingListPath('a/b')).toBe(
      '/api/project-store/projects/a%2Fb/pending',
    );
  });
});
