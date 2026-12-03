import { RouterTestingHarness } from '@angular/router/testing';
import type { SseEnvelope } from '@bbartolome/scriba-contracts/platform';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shell/api-error';
import type { ShellTestDoubles } from '../../shell/testing/test-doubles';
import {
  restoreMatchMedia,
  stubMatchMedia,
} from '../../shell/testing/match-media';
import {
  AGENT_RUN_STOP,
  AGENT_RUNS,
  type BookFakes,
  bookDoubles,
  buttonNamed,
  chapterText,
  type ChapterSeed,
  postsTo,
  renderRoute,
  rootOf,
  seedBook,
  settle,
} from './testing/book-fakes';

/** Lazy routes load in a moment, so a wait gives them up to five seconds. */
const LOAD_WAIT = { timeout: 5000 };

const CHAPTERS: readonly ChapterSeed[] = [
  { path: 'drafts/ch01.md', words: 120, status: 'draft' },
];

/** The writing view of a fiction book, with the assistant connected and no earlier conversation. */
function setUp(): {
  doubles: ShellTestDoubles;
  book: BookFakes;
  providers: ReturnType<typeof bookDoubles>['providers'];
} {
  const { doubles, book, providers } = bookDoubles();
  seedBook(doubles, {
    chapters: CHAPTERS,
    connected: true,
    genrePack: 'fiction',
  });
  book.setFile('drafts/ch01.md', chapterText('The Storm'));
  doubles.api.respond('POST', AGENT_RUNS, {
    runId: 'r1',
    conversationId: 'c1',
  });
  return { doubles, book, providers };
}

/** The assistant panel of the writing view. */
function assistantOf(harness: RouterTestingHarness): HTMLElement {
  const aside = rootOf(harness).querySelector<HTMLElement>('aside.assistant');
  if (aside === null) throw new Error('No assistant.');
  return aside;
}

function pushAgent(
  doubles: ShellTestDoubles,
  type: string,
  data: Record<string, unknown>,
): void {
  doubles.events.push({
    module: 'agent-loop',
    type,
    data,
  } satisfies SseEnvelope);
}

/** Types the intent into the panel's message box, as a user does. */
function typeIntent(harness: RouterTestingHarness, text: string): void {
  const box = assistantOf(harness).querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Intent"]',
  );
  if (box === null) throw new Error('No message box.');
  box.value = text;
  box.dispatchEvent(new Event('input'));
}

function sendButton(harness: RouterTestingHarness): HTMLButtonElement {
  return buttonNamed(assistantOf(harness), 'Send');
}

function markdownTexts(harness: RouterTestingHarness): string[] {
  return Array.from(
    assistantOf(harness).querySelectorAll('app-markdown-preview'),
    (element) => (element.textContent ?? '').trim(),
  );
}

async function renderWriting(
  providers: ReturnType<typeof bookDoubles>['providers'],
): Promise<RouterTestingHarness> {
  const harness = await renderRoute('/projects/b1/write', providers);
  await vi.waitFor(() => {
    expect(rootOf(harness).querySelector('aside.assistant')).not.toBeNull();
  }, LOAD_WAIT);
  return harness;
}

beforeEach(() => {
  stubMatchMedia(1280, 800);
});

afterEach(() => {
  restoreMatchMedia();
  vi.restoreAllMocks();
});

// The same allowance as the writing page spec: a route and the chat load the first time they open.
vi.setConfig({ testTimeout: 15000 });

describe('the writing view: the embedded assistant', () => {
  it('C1 the panel offers New conversation and a link to the full chat, and no settings or conversation list', async () => {
    const { providers } = setUp();
    const harness = await renderWriting(providers);
    await settle(harness);

    const aside = assistantOf(harness);
    expect(buttonNamed(aside, 'New conversation')).toBeDefined();
    expect(
      Array.from(aside.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Settings',
      ),
    ).toBe(false);
    expect(
      aside.querySelector('section[aria-label="Conversations"]'),
    ).toBeNull();
    const full = Array.from(aside.querySelectorAll('a')).find(
      (link) => link.textContent?.trim() === 'Open the full chat',
    );
    expect(full?.getAttribute('href')).toBe('/projects/b1/chat');
  });

  it('C2 a send posts the intent, and the streamed tokens fill the reply', async () => {
    const { doubles, providers } = setUp();
    const harness = await renderWriting(providers);
    await settle(harness);

    typeIntent(harness, 'Outline my book');
    await settle(harness);
    sendButton(harness).click();
    await settle(harness);
    expect(postsTo(doubles, AGENT_RUNS)).toEqual([
      { intent: 'Outline my book' },
    ]);

    pushAgent(doubles, 'run-started', { runId: 'r1', seq: 1 });
    pushAgent(doubles, 'token-delta', { runId: 'r1', seq: 2, text: 'Hel' });
    pushAgent(doubles, 'token-delta', { runId: 'r1', seq: 3, text: 'lo' });
    await settle(harness);
    expect(markdownTexts(harness)).toEqual(['Hello']);
  });

  it('C3 a tool call shows a card that moves from pending to done', async () => {
    const { doubles, providers } = setUp();
    const harness = await renderWriting(providers);
    await settle(harness);

    typeIntent(harness, 'Read the chapter');
    await settle(harness);
    sendButton(harness).click();
    await settle(harness);

    pushAgent(doubles, 'run-started', { runId: 'r1', seq: 1 });
    pushAgent(doubles, 'tool-call-started', {
      runId: 'r1',
      seq: 2,
      callId: 'c1',
      name: 'read_file',
      family: 'project',
    });
    await settle(harness);
    const card = () =>
      assistantOf(harness).querySelector('app-tool-call-card')?.textContent ??
      '';
    expect(card()).toContain('Pending');

    pushAgent(doubles, 'tool-call-args', {
      runId: 'r1',
      seq: 3,
      callId: 'c1',
      arguments: { path: 'drafts/ch01.md' },
      valid: true,
    });
    pushAgent(doubles, 'tool-call-result', {
      runId: 'r1',
      seq: 4,
      callId: 'c1',
      summary: '1 file',
      output: 'Read it.',
    });
    await settle(harness);
    expect(card()).toContain('Done');
    expect(card()).toContain('1 file');
  });

  it('C4 Stop is shown while the run is active, posts the stop, and goes when the run ends', async () => {
    const { doubles, providers } = setUp();
    doubles.api.respond('POST', AGENT_RUN_STOP, {});
    const harness = await renderWriting(providers);
    await settle(harness);

    typeIntent(harness, 'Outline my book');
    await settle(harness);
    sendButton(harness).click();
    await settle(harness);
    pushAgent(doubles, 'run-started', { runId: 'r1', seq: 1 });
    await settle(harness);
    buttonNamed(assistantOf(harness), 'Stop').click();
    await settle(harness);

    expect(doubles.api.requests).toContainEqual({
      method: 'POST',
      path: AGENT_RUN_STOP,
      body: { runId: 'r1' },
    });
    pushAgent(doubles, 'run-ended', {
      runId: 'r1',
      seq: 2,
      reason: 'stopped',
      pendingChangeIds: [],
    });
    await settle(harness);
    expect(
      Array.from(assistantOf(harness).querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Stop',
      ),
    ).toBe(false);
  });

  it('C5 a refused start shows its message in an alert, and the page keeps working', async () => {
    const { doubles, providers } = setUp();
    doubles.api.fail(
      'POST',
      AGENT_RUNS,
      new ApiError(500, 'SERVER', 'The agent could not start.'),
    );
    const harness = await renderWriting(providers);
    await settle(harness);

    typeIntent(harness, 'Outline my book');
    await settle(harness);
    sendButton(harness).click();
    await vi.waitFor(() => {
      expect(
        assistantOf(harness).querySelector('[role="alert"]')?.textContent,
      ).toContain('The agent could not start.');
    }, LOAD_WAIT);
    expect(rootOf(harness).querySelector('article.page')).not.toBeNull();
  });

  it('C6 New conversation clears the stream, and the next send starts a conversation of its own', async () => {
    const { doubles, providers } = setUp();
    const harness = await renderWriting(providers);
    await settle(harness);

    typeIntent(harness, 'First question');
    await settle(harness);
    sendButton(harness).click();
    await settle(harness);
    pushAgent(doubles, 'run-started', { runId: 'r1', seq: 1 });
    pushAgent(doubles, 'token-delta', {
      runId: 'r1',
      seq: 2,
      text: 'First answer',
    });
    pushAgent(doubles, 'run-ended', {
      runId: 'r1',
      seq: 3,
      reason: 'completed',
      pendingChangeIds: [],
    });
    await settle(harness);
    expect(markdownTexts(harness)).toEqual(['First answer']);

    buttonNamed(assistantOf(harness), 'New conversation').click();
    await settle(harness);
    expect(markdownTexts(harness)).toEqual([]);

    typeIntent(harness, 'Second question');
    await settle(harness);
    sendButton(harness).click();
    await settle(harness);
    expect(postsTo(doubles, AGENT_RUNS)).toEqual([
      { intent: 'First question' },
      { intent: 'Second question' },
    ]);
  });

  it('C7 a suggestion chip fills the message box, and the text is sent only when Send is pressed', async () => {
    const { doubles, providers } = setUp();
    const harness = await renderWriting(providers);
    await settle(harness);

    buttonNamed(rootOf(harness), 'What happens next?').click();
    await settle(harness);
    const box = assistantOf(harness).querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Intent"]',
    );
    expect(box?.value).toBe('What happens next in "The Storm"?');
    expect(postsTo(doubles, AGENT_RUNS)).toEqual([]);

    sendButton(harness).click();
    await settle(harness);
    expect(postsTo(doubles, AGENT_RUNS)).toEqual([
      { intent: 'What happens next in "The Storm"?' },
    ]);
  });
});
