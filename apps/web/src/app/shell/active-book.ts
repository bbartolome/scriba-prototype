import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, map, of, switchMap } from 'rxjs';
import {
  ACTIVE_PROJECT_PATH,
  activeProjectCopy,
  PROJECTS_PATH,
  projectListCopy,
} from './project-store-copies';
import { API_CLIENT, SSE_CLIENT } from './tokens';

/**
 * The server's active project, as the frame shows it: its id, and its title (or its id when it has no
 * title). Read at start, on each `project-switched` event and on each reconcile tick. A failed read
 * keeps the last id and clears the title, so the frame shows its fallback name.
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
        switchMap(({ active }) =>
          active === null
            ? of({ active, title: undefined })
            : this.api.get(PROJECTS_PATH, projectListCopy).pipe(
                map((list) => {
                  const entry = list.projects.find(
                    (project) => project.id === active,
                  );
                  const title = entry?.title;
                  return {
                    active,
                    title: title === undefined || title === '' ? active : title,
                  };
                }),
              ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ active, title }) => {
          if (request !== this.latest) return;
          this.activeId.set(active);
          this.title.set(title);
        },
        error: () => {
          if (request !== this.latest) return;
          this.title.set(undefined);
        },
      });
  }
}
