// The five steps of the Home page and the rule that completes them and picks the next one. Pure: the
// page reads the facts and shows the result, and home-steps.spec.ts checks the rule.

/**
 * What the Home page knows. A count is `undefined` while it is not known (loading or a failed read); the
 * assistant is `unknown` in the same cases, and in any answer that claims nothing.
 */
export interface HomeFacts {
  readonly assistant: 'connected' | 'not-connected' | 'unknown';
  /** The manuscript's words, from the manuscript read. */
  readonly words: number | undefined;
  /** The project's conversations, from the agent-loop list. */
  readonly conversations: number | undefined;
  /** The open pending changes (suggestions), from the pending list. */
  readonly pending: number | undefined;
}

/** One step as the page shows it. Steps 4 and 5 are never done. */
export interface HomeStep {
  readonly done: boolean;
  /** The step the author should do next. At most one step is next. */
  readonly next: boolean;
}

/** One check of the walk: done, open (the author should do it), or unknown (the walk stops). */
type Check = 'done' | 'open' | 'unknown';

function assistantCheck(facts: HomeFacts): Check {
  if (facts.assistant === 'connected') return 'done';
  return facts.assistant === 'not-connected' ? 'open' : 'unknown';
}

function countCheck(count: number | undefined): Check {
  if (count === undefined) return 'unknown';
  return count > 0 ? 'done' : 'open';
}

/**
 * The index of the next step (0 to 4), or undefined when none is highlighted. Steps 1 to 3 are walked in
 * order: the first one that is open is next, and an unknown one stops the walk, so nothing that depends on
 * it is highlighted. Step 4 is next while suggestions are pending; with none, step 5 is next.
 */
export function nextStepIndex(facts: HomeFacts): number | undefined {
  const checks: readonly Check[] = [
    assistantCheck(facts),
    countCheck(facts.words),
    countCheck(facts.conversations),
  ];
  for (let index = 0; index < checks.length; index++) {
    const check = checks[index];
    if (check === 'unknown') return undefined;
    if (check === 'open') return index;
  }
  if (facts.pending === undefined) return undefined;
  return facts.pending > 0 ? 3 : 4;
}

/** The five steps, in order, with the completion and the next step of each. */
export function homeSteps(facts: HomeFacts): HomeStep[] {
  const next = nextStepIndex(facts);
  const done = [
    assistantCheck(facts) === 'done',
    countCheck(facts.words) === 'done',
    countCheck(facts.conversations) === 'done',
    false,
    false,
  ];
  return done.map((isDone, index) => ({ done: isDone, next: index === next }));
}
