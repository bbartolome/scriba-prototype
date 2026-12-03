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
import type { EffectiveModel } from '@bbartolome/scriba-contracts/providers';
import {
  catchError,
  map,
  Observable,
  of,
  Subject,
  switchMap,
  timeout,
  TimeoutError,
} from 'rxjs';
import { API_CLIENT, ApiError } from '../../shell';
import { EFFECTIVE_MODEL_PATH, effectiveModelCopy } from './providers-copies';
import { TEXTS } from './providers-texts';
import { ProvidersStore } from './providers-store';

/** The codes that mean the assistant is not connected yet (the Shell's readiness codes, and the bad response). */
export type NotConnectedCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'PROVIDER_UNREACHABLE'
  | 'PROVIDER_UNAUTHORIZED'
  | 'PROVIDER_MODEL_NOT_FOUND'
  | 'PROVIDER_BAD_RESPONSE';

const NOT_CONNECTED_CODES: readonly NotConnectedCode[] = [
  'PROVIDER_NOT_CONFIGURED',
  'PROVIDER_UNREACHABLE',
  'PROVIDER_UNAUTHORIZED',
  'PROVIDER_MODEL_NOT_FOUND',
  'PROVIDER_BAD_RESPONSE',
];

/**
 * The longest the client waits for one check. Past it the banner says the check could not finish, and
 * Check again stays usable (SHL-27 decisions: the status banner).
 */
export const CHECK_LIMIT_MS = 15_000;

/**
 * What the banner knows. Each state claims only what a check proved (SHL-27 decisions):
 * - `connected`: the provider was reached without a key, and its list includes the model.
 * - `reached`: the provider was reached and its list includes the model, but the key was not tested
 *   (a model list can be public).
 * - `unconfirmed`: the provider was reached, but its list does not include the chosen model.
 * - `not-connected`: a setup answer from the provider or the app.
 * - `unknown`: every other result. Nothing is claimed.
 */
export type AssistantState =
  | { kind: 'checking' }
  | { kind: 'connected'; providerId: string; model: string }
  | { kind: 'reached'; providerId: string; model: string }
  | { kind: 'unconfirmed'; providerId: string; model: string }
  | {
      kind: 'not-connected';
      code: NotConnectedCode;
      /** No app default is set, so the banner says so and offers Add. */
      noDefault: boolean;
      /** The server's message, and its details.hint when it has one. */
      message: string;
      hint?: string;
    }
  | { kind: 'unknown'; slow: boolean };

/** The banner's words for a state: a title, the detail under it, and a hint line when the server gave one. */
export interface BannerText {
  title: string;
  detail?: string;
  hint?: string;
}

/**
 * The state a failed check reports. Only the five codes mean "not connected"; a network failure, a
 * timeout, a rate limit or any other answer means the check could not tell (SHL-27 decisions).
 */
export function stateOfError(
  error: unknown,
  noDefault = false,
): AssistantState {
  if (error instanceof TimeoutError) {
    return { kind: 'unknown', slow: true };
  }
  if (
    error instanceof ApiError &&
    NOT_CONNECTED_CODES.some((code) => code === error.code)
  ) {
    return {
      kind: 'not-connected',
      code: error.code as NotConnectedCode,
      noDefault,
      message: error.message,
      hint: hintOf(error.details),
    };
  }
  return { kind: 'unknown', slow: false };
}

/** The `hint` of an error's details, when the server gave one. */
function hintOf(details: unknown): string | undefined {
  if (
    typeof details === 'object' &&
    details !== null &&
    'hint' in details &&
    typeof details.hint === 'string'
  ) {
    return details.hint;
  }
  return undefined;
}

/**
 * Whether a model list includes the chosen model. Ollama lists a model with its tag (`name:latest`),
 * and a name typed without a tag means `:latest`, so the two are compared without that tag.
 */
export function listsModel(models: readonly string[], model: string): boolean {
  const bare = (name: string): string =>
    name.endsWith(':latest') ? name.slice(0, -':latest'.length) : name;
  return models.some((name) => bare(name) === bare(model));
}

/** The banner's words for a state. */
export function bannerText(state: AssistantState): BannerText {
  switch (state.kind) {
    case 'checking':
      return { title: TEXTS.statusChecking };
    case 'connected':
      return {
        title: TEXTS.statusConnected,
        detail: TEXTS.statusConnectedDetail(state.providerId, state.model),
      };
    case 'reached':
      return {
        title: TEXTS.statusReached,
        detail: TEXTS.statusReachedDetail(state.providerId, state.model),
      };
    case 'unconfirmed':
      return {
        title: TEXTS.statusUnconfirmed,
        detail: TEXTS.statusUnconfirmedDetail(state.providerId, state.model),
      };
    case 'not-connected':
      return notConnectedText(state);
    case 'unknown':
      return {
        title: TEXTS.statusUnknown,
        detail: state.slow
          ? TEXTS.statusUnknownSlow
          : TEXTS.statusUnknownDetail,
      };
  }
}

function notConnectedText(
  state: Extract<AssistantState, { kind: 'not-connected' }>,
): BannerText {
  const title = TEXTS.statusNotConnected;
  switch (state.code) {
    case 'PROVIDER_NOT_CONFIGURED':
      // A missing default is said as a missing default. Any other not-configured answer (a fresh
      // Ollama with no model listed, a key reference with no stored key) gives the server's own words.
      if (state.noDefault) {
        return { title, detail: TEXTS.statusNoDefault };
      }
      return {
        title,
        detail: `${state.message} ${TEXTS.statusNotConfiguredNext}`,
        hint: state.hint,
      };
    case 'PROVIDER_UNREACHABLE':
      return { title, detail: TEXTS.statusUnreachable };
    case 'PROVIDER_UNAUTHORIZED':
      return { title, detail: TEXTS.statusUnauthorized };
    case 'PROVIDER_MODEL_NOT_FOUND':
      return { title, detail: TEXTS.statusModelNotFound };
    case 'PROVIDER_BAD_RESPONSE':
      return { title, detail: TEXTS.statusBadResponse };
  }
}

/**
 * The status banner at the top of the AI models panel (SHL-27 decisions: the status banner). A
 * check reads the effective model. A model the provider chose by listing (source auto) has reached
 * the provider already. An explicit model answers without a call, so the check also lists the
 * provider's models and looks for the chosen one: a read that reaches the provider and bills nothing.
 * "Connected" is claimed only for a keyless provider whose list includes the model; a keyed one is
 * "reached", because a list can be public.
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
    .detail,
    .hint {
      margin: 0;
    }
    .title {
      font-weight: 600;
    }
    .hint {
      color: var(--mat-sys-on-surface-variant);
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
        @if (view().hint; as hint) {
          <p class="hint">{{ hint }}</p>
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
        <!-- Never disabled: a check can wait up to its limit, and Check again must stay usable and keep focus. -->
        <button matButton type="button" (click)="check()">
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
      current.code === 'PROVIDER_NOT_CONFIGURED' &&
      current.noDefault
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

  /**
   * Checks again. A check in flight is superseded, so only the newest answer counts. The button stays
   * operable while a check runs, so a press during one starts a new check.
   */
  protected check(): void {
    this.state.set({ kind: 'checking' });
    this.trigger.next();
  }

  private readiness(): Observable<AssistantState> {
    return this.api.get(EFFECTIVE_MODEL_PATH, effectiveModelCopy).pipe(
      switchMap((reply) => this.listingOf(reply)),
      map(({ reply, listed }) =>
        this.stateOf(reply.choice.providerId, reply.choice.model, listed),
      ),
      timeout({ first: CHECK_LIMIT_MS }),
      catchError((error: unknown) =>
        of(stateOfError(error, this.store.appDefault() === null)),
      ),
    );
  }

  /** Whether the chosen model is listed. An auto model came from the list, so it is listed by construction. */
  private listingOf(
    reply: EffectiveModel,
  ): Observable<{ reply: EffectiveModel; listed: boolean }> {
    if (reply.source === 'auto') {
      return of({ reply, listed: true });
    }
    return this.store.listModels(reply.choice.providerId).pipe(
      map((models) => ({
        reply,
        listed: listsModel(models, reply.choice.model),
      })),
    );
  }

  private stateOf(
    providerId: string,
    model: string,
    listed: boolean,
  ): AssistantState {
    if (!listed) {
      return { kind: 'unconfirmed', providerId, model };
    }
    return this.keyed(providerId)
      ? { kind: 'reached', providerId, model }
      : { kind: 'connected', providerId, model };
  }

  /** Whether the provider has a key, or might have one: until the providers are read, it is taken to have one. */
  private keyed(providerId: string): boolean {
    const provider = this.store
      .providers()
      ?.find((entry) => entry.id === providerId);
    return provider?.keySet !== false;
  }
}
