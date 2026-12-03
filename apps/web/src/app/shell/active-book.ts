import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, filter, map, of, switchMap, tap } from 'rxjs';
import {
  ACTIVE_PROJECT_PATH,
  activeProjectCopy,
  PROJECTS_PATH,
  projectListCopy,
} from './project-store-copies';
import { API_CLIENT, SSE_CLIENT } from './tokens';

/**
 * The server's active project, as the frame shows it: its id, and its title (or its id when it has no
 * title). Read at start, on each `project-switched` event and on each reconcile tick. The id is set as
 * soon as the active-project read answers. The title follows once the project list answers; a failed
 * list clears the title and keeps the id, and a failed active read clears the title.
 */
@Injectable({ providedIn: 'root' })
export class ActiveBook {
  private readonly api = inject(API_CLIENT);
  private readonly events = inject(SSE_CLIENT);
  private readonly destroyRef = inject(DestroyRef);
  private latest = 0;

  /** The active project's id: null when none is active, undefined until the first answer. */
  readonly activeId = signal<string | null | undefined>(undefined);

  /** The active project's title, or undefined when none is active, before the first answer, or after a failed read. */
  readonly title = signal<string | undefined>(undefined);

  constructor() {
    this.read();
    this.events
      .stream('project-store')
      .pipe(
        filter((envelope) => envelope.type === 'project-switched'),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.read());
    this.events.reconcile$
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.read());
  }

  /** Reads the active id, then its title from the list. Only the newest read is kept. */
  private read(): void {
    const request = ++this.latest;
    this.api
      .get(ACTIVE_PROJECT_PATH, activeProjectCopy)
      .pipe(
        tap(({ active }) => {
          if (request !== this.latest) return;
          // A title is the old book's until the list answers, so it goes when the book changes.
          if (this.activeId() !== active) this.title.set(undefined);
          this.activeId.set(active);
        }),
        switchMap(({ active }) =>
          active === null
            ? of(undefined)
            : this.api.get(PROJECTS_PATH, projectListCopy).pipe(
                map((list) => {
                  const entry = list.projects.find(
                    (project) => project.id === active,
                  );
                  const title = entry?.title;
                  return title === undefined || title === '' ? active : title;
                }),
                // A failed list clears the title only. The id, set above, stays.
                catchError(() => of(undefined)),
              ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (title) => {
          if (request === this.latest) this.title.set(title);
        },
        error: () => {
          if (request === this.latest) this.title.set(undefined);
        },
      });
  }
}
