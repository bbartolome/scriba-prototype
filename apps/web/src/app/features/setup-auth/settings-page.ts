import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { Router } from '@angular/router';
import type { VersionInfo } from '@bbartolome/scriba-contracts/platform';
import type {
  Identity,
  Preferences,
  SetupStatus,
} from '@bbartolome/scriba-contracts/setup-auth';
import { API_CLIENT, ApiError, PageFrame } from '../../shell';
import type { ApiPath, ResponseSchema } from '../../shell';
import { ProvidersPanel } from '../providers/providers.routes';
import { AllowlistPanel } from './allowlist-panel';
import { ComposeWarning } from './compose-warning';
import { PreferencesForm, type PreferenceNotice } from './preferences-form';
import { VERSION_PATH, versionInfoCopy } from './platform-copy';
import { loadSettingsContract } from './setup-contract';
import {
  DOCKER_LOGS_COMMAND,
  SIGN_IN_COMMAND,
  tailnetExplanation,
} from './sign-in-notice';
import { TailscalePanel } from './tailscale-panel';

type SettingsContract = Awaited<ReturnType<typeof loadSettingsContract>>;

/**
 * Response of POST /api/setup-auth/sign-out: a 204 with no body (setup-session.controller.ts line
 * 122). The contract has no schema for it, so the page accepts `null` or `undefined` here.
 */
const signOutCopy: ResponseSchema<null> = {
  safeParse(data) {
    return data === null || data === undefined
      ? { success: true, data: null }
      : { success: false, error: 'A 204 has no body.' };
  },
};

/**
 * The Settings page at `/settings`, in five sections: About you (the author name), Using Scriba from other
 * devices (Tailscale and the allowlist), the recovery steps behind a disclosure, This browser and version
 * (sign-out, the versions and the setup run again), and Preferences, then the AI models panel. Each read is
 * independent; a tailnet code shows its explanation and any other error shows its message. A save says
 * "Saved." only after the server answered, and its answer takes the focus.
 */
@Component({
  imports: [
    AllowlistPanel,
    ComposeWarning,
    MatButton,
    PageFrame,
    PreferencesForm,
    ProvidersPanel,
    TailscalePanel,
  ],
  selector: 'app-settings-page',
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }

    section,
    details {
      margin: 0 0 32px;
    }

    h3 {
      margin: 16px 0 4px;
      font: var(--mat-sys-title-small);
    }

    summary {
      display: flex;
      align-items: center;
      min-height: 44px;
      cursor: pointer;
    }

    summary::before {
      content: '▸';
      flex: none;
      margin-right: 8px;
      color: var(--mat-sys-primary);
    }

    details[open] > summary::before {
      content: '▾';
    }

    summary h2 {
      margin: 0;
      font: var(--mat-sys-title-large);
    }

    ol {
      padding-left: 1.25rem;
    }

    code {
      overflow-wrap: anywhere;
    }

    button[mat-flat-button],
    button[mat-stroked-button] {
      min-height: 44px;
    }

    .problem {
      color: var(--mat-sys-error);
      font-weight: 500;
    }

    .hint {
      color: var(--mat-sys-on-surface-variant);
      font-size: 14px;
    }

    [tabindex='-1']:focus {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
  `,
  template: `
    <app-page-frame
      heading="Settings"
      help="Your name, other devices and recovery."
    >
      @for (text of explanations(); track $index) {
        <p>{{ text }}</p>
      }
      @for (message of failures(); track $index) {
        <p role="alert" class="problem">{{ message }}</p>
      }

      <section aria-labelledby="about-you-heading">
        <h2 id="about-you-heading">About you</h2>
        @if (preferences(); as stored) {
          <app-preferences-form
            [stored]="stored"
            [fields]="['authorName']"
            saveLabel="Save name"
            [notice]="nameNotice()"
            (save)="onSavePreferences($event, 'name')"
          />
        }
      </section>

      <section aria-labelledby="devices-heading">
        <h2 id="devices-heading">Using Scriba from other devices</h2>
        <p>
          Optional. Scriba uses Tailscale, a private network app, to let your
          phone or laptop reach it.
        </p>
        <h3>Tailscale</h3>
        <app-tailscale-panel />
        <h3>Allowed logins</h3>
        <p class="hint">
          When "Allow only listed Tailscale logins" is on, only the logins
          listed here can reach Scriba from another device. The computer that
          runs Scriba is never blocked.
        </p>
        <app-allowlist-panel />
      </section>

      <details>
        <summary><h2>Locked out, or a link leaked?</h2></summary>
        <ol>
          <li>
            Re-open the setup URL: <code>{{ signInCommand }}</code
            >, or find it in <code>{{ dockerLogsCommand }}</code
            >.
          </li>
          <li>
            Replace a leaked token: delete
            <code>~/Books/.scriba/setup-token</code> and run
            <code>docker compose restart</code> in the install folder. Scriba
            makes a new token and rewrites
            <code>~/Books/.scriba/setup-url</code>, and every existing cookie
            stops working.
          </li>
          <li>
            Last resort: stop the stack with <code>docker compose stop</code>,
            delete the contents of <code>~/Books/.scriba/</code> (settings,
            secrets, search indexes, your own tool packs in
            <code>packs/user/</code>, and the setup token), then start the stack
            again with <code>docker compose restart</code>. Your projects are
            not touched.
          </li>
          <li>
            Allowlist locked out a tailnet device: use the Mac and the setup
            URL.
          </li>
        </ol>
      </details>

      <section aria-labelledby="browser-heading">
        <h2 id="browser-heading">This browser and version</h2>
        @if (identity(); as who) {
          <p>{{ identityText(who) }}</p>
        }
        <p>
          Signs out this browser only. A copy of the cookie elsewhere stays
          valid until the setup token changes.
        </p>
        <button mat-flat-button type="button" (click)="onSignOut()">
          Sign out this browser
        </button>
        @if (signOutFailure(); as text) {
          <p role="alert" class="problem">{{ text }}</p>
        }
        @if (version(); as info) {
          <p>Scriba {{ info.version }} (revision {{ info.revision }})</p>
          <p>Compose version {{ info.composeVersion }}</p>
        }
        @if (status(); as current) {
          <app-compose-warning [compose]="current.compose" />
        }
        <p>
          <button mat-stroked-button type="button" (click)="onRerunSetup()">
            Re-run setup
          </button>
        </p>
      </section>

      <section aria-labelledby="preferences-heading">
        <h2 id="preferences-heading">Preferences</h2>
        @if (preferences(); as stored) {
          <app-preferences-form
            [stored]="stored"
            [fields]="['defaultGenrePack']"
            saveLabel="Save default"
            [notice]="defaultsNotice()"
            (save)="onSavePreferences($event, 'defaults')"
          />
        }
        <p class="hint">
          The theme is kept on this device only. Change it in the Studio setup
          menu, under the gear.
        </p>
      </section>

      <section aria-labelledby="models-heading">
        <h2 id="models-heading">Model providers</h2>
        <app-providers-panel />
      </section>
    </app-page-frame>
  `,
})
export class SettingsPage {
  private readonly api = inject(API_CLIENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  // Loaded once. Each action waits for it, so a click made before the load is not lost.
  private readonly loaded = loadSettingsContract();
  private contract: SettingsContract | undefined;

  protected readonly signInCommand = SIGN_IN_COMMAND;
  protected readonly dockerLogsCommand = DOCKER_LOGS_COMMAND;

  protected readonly identity = signal<Identity | undefined>(undefined);
  protected readonly status = signal<SetupStatus | undefined>(undefined);
  protected readonly version = signal<VersionInfo | undefined>(undefined);
  protected readonly preferences = signal<Preferences | undefined>(undefined);
  protected readonly explanations = signal<string[]>([]);
  protected readonly failures = signal<string[]>([]);
  /** The answer to the last save of each section. Undefined until the section has saved. */
  protected readonly nameNotice = signal<PreferenceNotice | undefined>(
    undefined,
  );
  protected readonly defaultsNotice = signal<PreferenceNotice | undefined>(
    undefined,
  );
  /** The failure of the last sign-out, or undefined. */
  protected readonly signOutFailure = signal<string | undefined>(undefined);
  /** True while a sign-out is in flight. */
  private signingOut = false;

  constructor() {
    void this.load();
  }

  protected identityText(who: Identity): string {
    return who.via === 'loopback'
      ? 'Signed in from this computer (loopback).'
      : `Signed in over the tailnet as ${who.login}.`;
  }

  protected onSignOut(): void {
    this.whenLoaded((contract) => {
      if (this.signingOut) return;
      this.signingOut = true;
      this.signOutFailure.set(undefined);
      this.api
        .post(contract.SIGN_OUT_ROUTE, {}, signOutCopy)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            void this.router.navigateByUrl(contract.SETUP_PAGE_PATH);
          },
          error: (error: unknown) => {
            this.signingOut = false;
            this.signOutFailure.set(
              error instanceof ApiError
                ? error.message
                : 'Signing out failed. Try again.',
            );
          },
        });
    });
  }

  /**
   * Posts the changed fields of one section. Each section waits for its own request only: a save in the other
   * section is sent. A second save while this section is still in flight is not sent, but its notice says so
   * (the typed value stays in the field), so no save is dropped without a word. The notice says "Saving", then
   * "Saved." once the server has answered, or the server's message when it refused.
   */
  protected onSavePreferences(
    changed: Partial<Preferences>,
    section: 'name' | 'defaults',
  ): void {
    const notice = section === 'name' ? this.nameNotice : this.defaultsNotice;
    if (notice()?.tone === 'saving') {
      notice.set({
        tone: 'saving',
        text: 'Still saving. Save again once this says Saved.',
      });
      return;
    }
    notice.set({ tone: 'saving', text: 'Saving…' });
    void this.loaded.then(
      (contract) => {
        this.api
          .post(contract.PREFERENCES_ROUTE, changed, contract.preferencesSchema)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (saved) => {
              this.preferences.set(saved);
              notice.set({ tone: 'saved', text: 'Saved.' });
            },
            error: (error: unknown) =>
              notice.set({ tone: 'failed', text: messageOf(error) }),
          });
      },
      () =>
        notice.set({
          tone: 'failed',
          text: 'The settings could not be loaded, so nothing was saved.',
        }),
    );
  }

  protected onRerunSetup(): void {
    this.whenLoaded((contract) => {
      void this.router.navigateByUrl(contract.SETUP_PAGE_PATH);
    });
  }

  /** Runs an action once the contract is loaded. A failed load has its own alert, so none runs then. */
  private whenLoaded(action: (contract: SettingsContract) => void): void {
    void this.loaded.then(action, () => undefined);
  }

  private async load(): Promise<void> {
    // The contract load is inside the try: a failed load reaches the alert line.
    try {
      const contract = await this.loaded;
      this.contract = contract;
      this.read(contract.IDENTITY_ROUTE, contract.identitySchema, (who) =>
        this.identity.set(who),
      );
      this.read(contract.SETUP_STATUS_ROUTE, contract.setupStatusSchema, (s) =>
        this.status.set(s),
      );
      this.read(VERSION_PATH, versionInfoCopy, (info) =>
        this.version.set(info),
      );
      this.read(
        contract.PREFERENCES_ROUTE,
        contract.preferencesSchema,
        (stored) => this.preferences.set(stored),
      );
    } catch (error: unknown) {
      this.failures.update((list) => [...list, messageOf(error)]);
    }
  }

  private read<T>(
    path: ApiPath,
    schema: ResponseSchema<T>,
    store: (value: T) => void,
  ): void {
    this.api
      .get(path, schema)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: store,
        error: (error: unknown) => this.fail(error),
      });
  }

  /** Shows a tailnet code's explanation, or the message of any other error. */
  private fail(error: unknown): void {
    const codes = this.contract?.SETUP_AUTH_ERROR_CODES;
    const text =
      error instanceof ApiError && codes !== undefined
        ? tailnetExplanation(error.code, codes)
        : undefined;
    if (text !== undefined) {
      this.explanations.update((list) => [...list, text]);
    } else {
      this.failures.update((list) => [...list, messageOf(error)]);
    }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The request failed.';
}
