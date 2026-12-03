import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import type { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import type { Allowlist } from '@bbartolome/scriba-contracts/setup-auth';
import { API_CLIENT, ApiError } from '../../shell';
import { loadAllowlistContract } from './setup-contract';
import { tailnetExplanation } from './sign-in-notice';

type AllowlistContract = Awaited<ReturnType<typeof loadAllowlistContract>>;

/** The lockout text. It names the way back, and the server's own text is not shown. */
const LOCKOUT_TEXT =
  'This change would leave this Tailscale login out of the allowlist, so it was refused. Make the change from the computer that runs Scriba.';

/**
 * The owner allowlist: the on/off switch and the logins it lists. The logins are shown read-only, because the
 * panel adds and removes none. Turning the switch on while no login is listed asks first: the server adds the
 * owner's login only when it can read it, so with no login read, every device over the tailnet is refused.
 * A refused change keeps the saved list and sets the switch back to it.
 */
@Component({
  imports: [MatButton, MatSlideToggle],
  selector: 'app-allowlist-panel',
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }

    .confirm {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      margin: 12px 0;
      padding: 12px;
      border: 1px solid var(--mat-sys-error);
      border-radius: 12px;
    }

    .confirm h3 {
      margin: 0;
      font: var(--mat-sys-title-small);
    }

    .confirm p {
      margin: 0;
    }

    button[mat-flat-button],
    button[mat-stroked-button] {
      min-height: 44px;
    }

    .problem {
      color: var(--mat-sys-error);
      font-weight: 500;
    }

    [tabindex='-1']:focus {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
  `,
  template: `
    <mat-slide-toggle
      [checked]="saved()?.enabled ?? false"
      (change)="onToggle($event)"
    >
      Allow only listed Tailscale logins
    </mat-slide-toggle>
    @if (confirming()) {
      <div class="confirm" role="group" aria-labelledby="confirm-heading">
        <h3 id="confirm-heading" tabindex="-1" #confirmHeading>
          Turn this on with no logins listed?
        </h3>
        <p>
          If Scriba can read your Tailscale login, it adds that login to the
          list, so you stay in. If it cannot, every device that reaches Scriba
          over Tailscale is refused until you turn this off from the computer
          that runs Scriba.
        </p>
        <button mat-flat-button type="button" (click)="confirmOn()">
          Turn it on
        </button>
        <button mat-stroked-button type="button" (click)="cancelOn()">
          Keep it off
        </button>
      </div>
    }
    @if (pending()) {
      <p role="status">Saving…</p>
    }
    @if (saved(); as list) {
      @if (list.logins.length > 0) {
        <ul>
          @for (login of list.logins; track login) {
            <li>{{ login }}</li>
          }
        </ul>
      } @else {
        <p>No logins are listed.</p>
      }
    }
    @if (lockout()) {
      <p role="alert" class="problem">{{ lockoutText }}</p>
    }
    @if (explanation(); as text) {
      <p>{{ text }}</p>
    }
    @if (failure(); as message) {
      <p role="alert" class="problem">{{ message }}</p>
    }
  `,
})
export class AllowlistPanel {
  private readonly api = inject(API_CLIENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  // Loaded once. A change waits for it, so a switch set before the load is not lost.
  private readonly loaded = loadAllowlistContract();
  private contract: AllowlistContract | undefined;

  private readonly toggle = viewChild.required(MatSlideToggle);
  private readonly confirmHeading =
    viewChild<ElementRef<HTMLElement>>('confirmHeading');

  protected readonly lockoutText = LOCKOUT_TEXT;
  protected readonly saved = signal<Allowlist | undefined>(undefined);
  /** True while the switch's own change is being saved. */
  protected readonly pending = signal(false);
  /** True while the author is asked to confirm turning the list on with no logins. */
  protected readonly confirming = signal(false);
  protected readonly lockout = signal(false);
  protected readonly explanation = signal<string | undefined>(undefined);
  protected readonly failure = signal<string | undefined>(undefined);

  constructor() {
    void this.load();
  }

  /**
   * A switch change. Turning it on while no login is listed does not send anything: the confirmation asks first.
   * A change made while another is saving is set back. Any other change is sent.
   */
  protected onToggle(event: MatSlideToggleChange): void {
    if (this.pending()) {
      event.source.checked = this.saved()?.enabled ?? false;
      return;
    }
    if (event.checked && (this.saved()?.logins.length ?? 0) === 0) {
      event.source.checked = false;
      this.confirming.set(true);
      afterNextRender(() => this.confirmHeading()?.nativeElement.focus(), {
        injector: this.injector,
      });
      return;
    }
    this.send(event.checked, event);
  }

  /** The author confirmed turning the list on with no logins: the change is sent. */
  protected confirmOn(): void {
    if (this.pending()) return;
    this.confirming.set(false);
    this.send(true);
    this.focusToggle();
  }

  /** The author kept the list off. Nothing is sent, and the switch takes the focus back. */
  protected cancelOn(): void {
    this.confirming.set(false);
    this.focusToggle();
  }

  /** Posts the new switch value. A refusal keeps the saved list and resets the switch to it. */
  private send(enabled: boolean, event?: MatSlideToggleChange): void {
    this.pending.set(true);
    this.loaded.then(
      (contract) => {
        this.api
          .post(contract.ALLOWLIST_ROUTE, { enabled }, contract.allowlistSchema)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (list) => {
              this.pending.set(false);
              this.saved.set(list);
              this.lockout.set(false);
              this.explanation.set(undefined);
              this.failure.set(undefined);
            },
            error: (error: unknown) => {
              this.pending.set(false);
              if (event !== undefined) {
                event.source.checked = this.saved()?.enabled ?? false;
              }
              this.fail(error, contract);
            },
          });
      },
      () => {
        this.pending.set(false);
        this.failure.set(
          'The allowlist could not be loaded, so nothing was changed.',
        );
      },
    );
  }

  private focusToggle(): void {
    afterNextRender(() => this.toggle().focus(), { injector: this.injector });
  }

  private async load(): Promise<void> {
    try {
      const contract = await this.loaded;
      this.contract = contract;
      this.api
        .get(contract.ALLOWLIST_ROUTE, contract.allowlistSchema)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (list) => this.saved.set(list),
          error: (error: unknown) => {
            this.fail(error, contract);
          },
        });
    } catch (error: unknown) {
      this.failure.set(messageOf(error));
    }
  }

  /** Shows the lockout text for its code, a tailnet explanation, or the message of any other error. */
  private fail(error: unknown, contract: AllowlistContract): void {
    const codes = contract.SETUP_AUTH_ERROR_CODES;
    if (error instanceof ApiError && error.code === codes.ALLOWLIST_LOCKOUT) {
      this.lockout.set(true);
      return;
    }
    const text =
      error instanceof ApiError
        ? tailnetExplanation(error.code, codes)
        : undefined;
    if (text !== undefined) {
      this.explanation.set(text);
    } else {
      this.failure.set(messageOf(error));
    }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The request failed.';
}
