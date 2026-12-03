import {
  Component,
  computed,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { catchError, map, Observable, of, Subject, switchMap } from 'rxjs';
import { API_CLIENT, ApiError } from '../../shell';
import { EFFECTIVE_MODEL_PATH, effectiveModelCopy } from './providers-copies';
import { TEXTS } from './providers-texts';
import { ProvidersStore } from './providers-store';

/** The four codes that mean the assistant is not connected yet (the Shell's readiness codes). */
export type NotConnectedCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'PROVIDER_UNREACHABLE'
  | 'PROVIDER_UNAUTHORIZED'
  | 'PROVIDER_MODEL_NOT_FOUND';

const NOT_CONNECTED_CODES: readonly NotConnectedCode[] = [
  'PROVIDER_NOT_CONFIGURED',
  'PROVIDER_UNREACHABLE',
  'PROVIDER_UNAUTHORIZED',
  'PROVIDER_MODEL_NOT_FOUND',
];

/** What the banner knows. `unknown` covers every failure that is not a setup answer. */
export type AssistantState =
  | { kind: 'checking' }
  | { kind: 'connected'; providerId: string; model: string }
  | { kind: 'not-connected'; code: NotConnectedCode }
  | { kind: 'unknown' };

/**
 * The state a failed check reports. Only the four codes mean "not connected"; a network failure, a
 * timeout, a rate limit or a bad response means the check could not tell (SHL-27 decisions).
 */
export function stateOfError(error: unknown): AssistantState {
  if (
    error instanceof ApiError &&
    NOT_CONNECTED_CODES.some((code) => code === error.code)
  ) {
    return {
      kind: 'not-connected',
      code: error.code as NotConnectedCode,
    };
  }
  return { kind: 'unknown' };
}

/** The banner's words for a state: a title, and the detail or next action under it. */
export function bannerText(state: AssistantState): {
  title: string;
  detail?: string;
} {
  switch (state.kind) {
    case 'checking':
      return { title: TEXTS.statusChecking };
    case 'connected':
      return {
        title: TEXTS.statusConnected,
        detail: TEXTS.statusConnectedDetail(state.providerId, state.model),
      };
    case 'not-connected':
      return {
        title: TEXTS.statusNotConnected,
        detail: notConnectedDetail(state.code),
      };
    case 'unknown':
      return {
        title: TEXTS.statusUnknown,
        detail: TEXTS.statusUnknownDetail,
      };
  }
}

function notConnectedDetail(code: NotConnectedCode): string {
  switch (code) {
    case 'PROVIDER_NOT_CONFIGURED':
      return TEXTS.statusNoDefault;
    case 'PROVIDER_UNREACHABLE':
      return TEXTS.statusUnreachable;
    case 'PROVIDER_UNAUTHORIZED':
      return TEXTS.statusUnauthorized;
    case 'PROVIDER_MODEL_NOT_FOUND':
      return TEXTS.statusModelNotFound;
  }
}

/**
 * The status banner at the top of the AI models panel (SHL-27 decisions: the status banner). A
 * check reads the effective model. A model the provider chose by listing (source auto) has reached
 * the provider already. An explicit model answers without a call, so the check also lists the
 * provider's models: a read that reaches the provider and bills nothing. "Connected" is claimed only
 * after one of those calls succeeded.
 */
@Component({
  selector: 'app-assistant-status',
  imports: [MatButton],
  styles: `
    button {
      min-height: 44px;
    }
    :host {
      display: block;
      min-width: 0;
    }
    .banner {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      border-left: 4px solid var(--mat-sys-outline);
      border-radius: 0.5rem;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }
    .banner.ok {
      border-left-color: var(--mat-sys-primary);
    }
    .banner.bad {
      border-left-color: var(--mat-sys-error);
    }
    .title,
    .detail {
      margin: 0;
    }
    .title {
      font-weight: 600;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
  template: `
    <section
      class="banner"
      [class.ok]="state().kind === 'connected'"
      [class.bad]="state().kind === 'not-connected'"
      [attr.aria-busy]="state().kind === 'checking'"
      aria-label="{{ view().title }}"
    >
      <div role="status">
        <p class="title">{{ view().title }}</p>
        @if (view().detail; as detail) {
          <p class="detail">{{ detail }}</p>
        }
      </div>
      <div class="actions">
        @if (showAdd()) {
          <button
            matButton="filled"
            type="button"
            (click)="addRequested.emit()"
          >
            {{ texts.addButton }}
          </button>
        }
        <button
          matButton
          type="button"
          [disabled]="state().kind === 'checking'"
          (click)="check()"
        >
          {{ texts.checkAgain }}
        </button>
      </div>
    </section>
  `,
})
export class AssistantStatus {
  private readonly api = inject(API_CLIENT);
  private readonly store = inject(ProvidersStore);
  private readonly destroyRef = inject(DestroyRef);

  /** The author chose to add an AI from the banner's next action. */
  readonly addRequested = output<void>();

  protected readonly texts = TEXTS;
  protected readonly state = signal<AssistantState>({ kind: 'checking' });
  protected readonly view = computed(() => bannerText(this.state()));
  protected readonly showAdd = computed(() => {
    const current = this.state();
    return (
      current.kind === 'not-connected' &&
      current.code === 'PROVIDER_NOT_CONFIGURED'
    );
  });

  private readonly trigger = new Subject<void>();

  constructor() {
    this.trigger
      .pipe(
        switchMap(() => this.readiness()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((next) => this.state.set(next));
    this.store.written$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.check());
    this.check();
  }

  /** Checks again. A check in flight is superseded, so only the newest answer counts. */
  protected check(): void {
    this.state.set({ kind: 'checking' });
    this.trigger.next();
  }

  private readiness(): Observable<AssistantState> {
    return this.api.get(EFFECTIVE_MODEL_PATH, effectiveModelCopy).pipe(
      switchMap((reply) =>
        reply.source === 'auto'
          ? of(reply)
          : this.store
              .listModels(reply.choice.providerId)
              .pipe(map(() => reply)),
      ),
      map((reply): AssistantState => ({
        kind: 'connected',
        providerId: reply.choice.providerId,
        model: reply.choice.model,
      })),
      catchError((error: unknown) => of(stateOfError(error))),
    );
  }
}
