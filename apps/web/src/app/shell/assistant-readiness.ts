import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { catchError, filter, map, of, Subject, switchMap } from 'rxjs';
import { ApiError } from './api-error';
import {
  EFFECTIVE_MODEL_PATH,
  effectiveModelCopy,
  NOT_CONNECTED_CODES,
} from './providers-copies';
import { API_CLIENT, SSE_CLIENT } from './tokens';

/**
 * Whether the assistant can answer: `connected` when the app default resolves, `not-connected` when the
 * server reports that the app default has no working provider, and `unknown` otherwise (loading, no HTTP
 * answer, or any other error). The frame claims `not-connected` only on one of the codes in
 * NOT_CONNECTED_CODES.
 */
export type AssistantState = 'unknown' | 'connected' | 'not-connected';

/** The state an error reads as: not connected for the provider codes the frame names, unknown otherwise. */
function stateOf(error: unknown): AssistantState {
  return error instanceof ApiError && NOT_CONNECTED_CODES.includes(error.code)
    ? 'not-connected'
    : 'unknown';
}

/**
 * The assistant's readiness, read from GET /api/providers/effective-model without a project, so the
 * app default is what counts. It is read at start, after each navigation, on each reconcile tick and
 * when the Studio setup menu opens (`refresh`). A new read cancels the one in flight, so only the
 * newest answer sets the state. While a read is in flight the last settled state stays, so the frame
 * does not flicker.
 */
@Injectable({ providedIn: 'root' })
export class AssistantReadiness {
  private readonly api = inject(API_CLIENT);
  private readonly events = inject(SSE_CLIENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reads = new Subject<void>();

  /** The state now. It starts as `unknown`, so nothing is claimed until a read answers. */
  readonly state = signal<AssistantState>('unknown');

  /**
   * True once a read has settled, with any answer. A page uses it to tell "still checking" from "could not
   * check" (the Studio's Home), since `unknown` covers both.
   */
  readonly answered = signal(false);

  constructor() {
    this.reads
      .pipe(
        switchMap(() =>
          this.api.get(EFFECTIVE_MODEL_PATH, effectiveModelCopy).pipe(
            map((): AssistantState => 'connected'),
            catchError((error: unknown) => of(stateOf(error))),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((state) => {
        this.state.set(state);
        this.answered.set(true);
      });

    this.refresh();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.refresh());
    this.events.reconcile$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh());
  }

  /** Reads the readiness again. The Studio setup menu calls it when it opens. */
  refresh(): void {
    this.reads.next();
  }
}
