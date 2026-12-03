import { describe, expect, it } from 'vitest';
import { type HomeFacts, homeSteps, nextStepIndex } from './home-steps';

const ALL_DONE: HomeFacts = {
  assistant: 'connected',
  words: 900,
  conversations: 2,
  pending: 0,
};

function doneOf(facts: HomeFacts): boolean[] {
  return homeSteps(facts).map((step) => step.done);
}

function nextOf(facts: HomeFacts): number[] {
  return homeSteps(facts)
    .map((step, index) => (step.next ? index : -1))
    .filter((index) => index >= 0);
}

describe('home steps: completion', () => {
  it('H1 step 1 is done only when the assistant is connected', () => {
    expect(doneOf({ ...ALL_DONE, assistant: 'connected' })[0]).toBe(true);
    expect(doneOf({ ...ALL_DONE, assistant: 'not-connected' })[0]).toBe(false);
    expect(doneOf({ ...ALL_DONE, assistant: 'unknown' })[0]).toBe(false);
  });

  it('H2 step 2 is done only when the manuscript has words', () => {
    const base = { ...ALL_DONE, words: 1 };
    expect(doneOf(base)[1]).toBe(true);
    expect(doneOf({ ...base, words: 0 })[1]).toBe(false);
    expect(doneOf({ ...base, words: undefined })[1]).toBe(false);
  });

  it('H3 step 3 is done only when the project has a conversation', () => {
    const base = { ...ALL_DONE, conversations: 1 };
    expect(doneOf(base)[2]).toBe(true);
    expect(doneOf({ ...base, conversations: 0 })[2]).toBe(false);
    expect(doneOf({ ...base, conversations: undefined })[2]).toBe(false);
  });

  it('H4 steps 4 and 5 are never done, whatever the facts say', () => {
    const facts: HomeFacts[] = [
      ALL_DONE,
      { ...ALL_DONE, pending: 0 },
      { ...ALL_DONE, pending: 7 },
      { assistant: 'not-connected', words: 0, conversations: 0, pending: 0 },
    ];
    for (const fact of facts) {
      const done = doneOf(fact);
      expect(done[3]).toBe(false);
      expect(done[4]).toBe(false);
    }
  });

  it('H5 nothing is done while every read is unknown', () => {
    const unknown: HomeFacts = {
      assistant: 'unknown',
      words: undefined,
      conversations: undefined,
      pending: undefined,
    };
    expect(doneOf(unknown)).toEqual([false, false, false, false, false]);
  });
});

describe('home steps: the next step', () => {
  it('H6 the next step is the first open one of steps 1 to 3', () => {
    expect(
      nextStepIndex({
        assistant: 'not-connected',
        words: 0,
        conversations: 0,
        pending: 0,
      }),
    ).toBe(0);
    expect(
      nextStepIndex({
        assistant: 'connected',
        words: 0,
        conversations: 0,
        pending: 0,
      }),
    ).toBe(1);
    expect(
      nextStepIndex({
        assistant: 'connected',
        words: 10,
        conversations: 0,
        pending: 0,
      }),
    ).toBe(2);
  });

  it('H7 with steps 1 to 3 done, suggestions pending make step 4 next, and none make step 5 next', () => {
    expect(nextStepIndex({ ...ALL_DONE, pending: 3 })).toBe(3);
    expect(nextStepIndex({ ...ALL_DONE, pending: 0 })).toBe(4);
    expect(nextStepIndex(ALL_DONE)).toBe(4);
    expect(nextOf({ ...ALL_DONE, pending: 3 })).toEqual([3]);
    expect(nextOf({ ...ALL_DONE, pending: 0 })).toEqual([4]);
  });

  it('H8 an unknown read stops the walk: nothing that depends on it is highlighted', () => {
    // The assistant is unknown: step 1 is not highlighted, and nothing after it is either.
    expect(
      nextOf({
        assistant: 'unknown',
        words: 0,
        conversations: 0,
        pending: 2,
      }),
    ).toEqual([]);
    // The words are unknown: step 2 is not highlighted, and step 3 and beyond wait for it too.
    expect(
      nextOf({
        assistant: 'connected',
        words: undefined,
        conversations: 0,
        pending: 2,
      }),
    ).toEqual([]);
    // The conversations are unknown: step 3 is not highlighted, and step 4 is held back too.
    expect(
      nextOf({
        assistant: 'connected',
        words: 5,
        conversations: undefined,
        pending: 2,
      }),
    ).toEqual([]);
  });

  it('H9 step 4 is not highlighted while the pending count is unknown', () => {
    expect(
      nextOf({
        assistant: 'connected',
        words: 5,
        conversations: 1,
        pending: undefined,
      }),
    ).toEqual([]);
  });

  it('H10 at most one step is next, for every combination of facts', () => {
    const values = [undefined, 0, 1, 4] as const;
    const assistants = ['connected', 'not-connected', 'unknown'] as const;
    for (const assistant of assistants) {
      for (const words of values) {
        for (const conversations of values) {
          for (const pending of values) {
            const facts: HomeFacts = {
              assistant,
              words,
              conversations,
              pending,
            };
            expect(nextOf(facts).length).toBeLessThanOrEqual(1);
            // A done step is never the next one.
            homeSteps(facts).forEach((step) => {
              if (step.done) expect(step.next).toBe(false);
            });
          }
        }
      }
    }
  });
});
