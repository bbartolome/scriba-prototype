import { TestBed } from '@angular/core/testing';
import { NEVER } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActiveBook } from './active-book';
import { ApiError } from './api-error';
import { ACTIVE_PROJECT_PATH, PROJECTS_PATH } from './project-store-copies';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from './testing/test-doubles';

afterEach(() => {
  vi.restoreAllMocks();
});

/** Provides the fakes and returns the book service, which reads at construction. */
function bookOf(doubles: ShellTestDoubles): ActiveBook {
  TestBed.configureTestingModule({ providers: doubles.providers });
  return TestBed.inject(ActiveBook);
}

/** Holds the project list open: its read never answers, and every other read goes on as canned. */
function holdProjectList(doubles: ShellTestDoubles): void {
  const answer = doubles.api.get.bind(doubles.api);
  vi.spyOn(doubles.api, 'get').mockImplementation((path, schema, params) =>
    path === PROJECTS_PATH ? NEVER : answer(path, schema, params),
  );
}

function respondBookAndList(
  doubles: ShellTestDoubles,
  id: string,
  title: string,
): void {
  doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: id });
  doubles.api.respond('GET', PROJECTS_PATH, {
    projects: [{ id, title, active: true, status: 'ok' }],
  });
}

describe('active book: the id and the title', () => {
  it('AB1 the active id is set as soon as the server answers, before the project list does', () => {
    const doubles = createShellTestDoubles();
    doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: 'b1' });
    holdProjectList(doubles);

    const book = bookOf(doubles);

    expect(book.activeId()).toBe('b1');
    expect(book.title()).toBeUndefined();
  });

  it('AB2 a failed project list clears the title and keeps the id', () => {
    const doubles = createShellTestDoubles();
    respondBookAndList(doubles, 'b1', 'First');
    const book = bookOf(doubles);
    expect(book.title()).toBe('First');

    doubles.api.fail(
      'GET',
      PROJECTS_PATH,
      new ApiError(0, 'CLIENT_NETWORK', 'Could not reach the server.'),
    );
    doubles.events.tick('reopen');

    expect(book.activeId()).toBe('b1');
    expect(book.title()).toBeUndefined();
  });

  it('AB3 a switch to another book drops the old title until the new list answers', () => {
    const doubles = createShellTestDoubles();
    respondBookAndList(doubles, 'b1', 'First');
    const book = bookOf(doubles);
    expect(book.title()).toBe('First');

    doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: 'b2' });
    holdProjectList(doubles);
    doubles.events.tick('reopen');

    expect(book.activeId()).toBe('b2');
    expect(book.title()).toBeUndefined();
  });

  it('AB4 no active project: the id is null and the title is cleared', () => {
    const doubles = createShellTestDoubles();
    respondBookAndList(doubles, 'b1', 'First');
    const book = bookOf(doubles);

    doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: null });
    doubles.events.tick('reopen');

    expect(book.activeId()).toBeNull();
    expect(book.title()).toBeUndefined();
  });
});
