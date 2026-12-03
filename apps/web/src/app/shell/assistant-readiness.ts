import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ApiError } from './api-error';
import {
  EFFECTIVE_MODEL_PATH,
  effectiveModelCopy,
  PROVIDER_NOT_CONFIGURED,
} from './providers-copies';
import { API_CLIENT, SSE_CLIENT } from './tokens';

/**
 * Whether the assistant can answer: `connected` when the app default resolves, `not-connected` when the
 * server says no usable provider exists, and `unknown` otherwise (loading, a network failure, or any
 * other error). The frame claims `not-connected` only on that one answer.
 */
export type AssistantState = 'unknown' | 'connected' | 'not-connected';

/**
 * The assistant's readiness, read from GET /api/providers/effective-model without a project, so the
 * app default is what counts. It is read again after each navigation and each reconcile tick; no
 * provider event exists. Only the newest read is kept, and a read in flight keeps the last settled
 * state, so the frame does not flicker on each navigation.
 */
@Injectable({ providedIn: 'root' })
export class AssistantReadiness {
  private readonly api = inject(API_CLIENT);
  private readonly events = inject(SSE_CLIENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private latest = 0;

  /** The state now. It starts as `unknown`, so nothing is claimed until a read answers. */
  readonly state = signal<AssistantState>('unknown');

  constructor() {
    this.refresh();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.refresh());
    this.events.reconcile$
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.refresh());
  }

  private refresh(): void {
    const request = ++this.latest;
    this.api
      .get(EFFECTIVE_MODEL_PATH, effectiveModelCopy)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (request === this.latest) this.state.set('connected');
        },
        error: (error: unknown) => {
          if (request !== this.latest) return;
          this.state.set(
            error instanceof ApiError && error.code === PROVIDER_NOT_CONFIGURED
              ? 'not-connected'
              : 'unknown',
          );
        },
      });
  }
}
