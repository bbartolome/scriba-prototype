import { Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import type { ProviderRead } from '@bbartolome/scriba-contracts/providers';
import { ApiError } from '../../shell';
import { AssistantStatus } from './assistant-status';
import { GuidedAdd } from './guided-add';
import { ProviderForm } from './provider-form';
import { DEFAULT_IN_USE_CODE, NOT_FOUND_CODE } from './providers-copies';
import { failureMessage, ProvidersStore } from './providers-store';
import { maskedKey, TEXTS } from './providers-texts';

/**
 * The AI models panel: the status banner, the list of saved AIs with the default marked, the app
 * default select, the one add entry (the guided flow), and the one open edit form. It is standalone
 * and needs only the Shell's API client (through its store), so a host page with no settings route can
 * render it. The setup wizard and the settings page embed it too (SHL-27 decisions).
 */
@Component({
  selector: 'app-providers-panel',
  imports: [
    MatButton,
    MatFormField,
    MatInput,
    MatLabel,
    AssistantStatus,
    GuidedAdd,
    ProviderForm,
  ],
  providers: [ProvidersStore],
  styles: `
    button {
      min-height: 44px;
    }
    .field {
      display: block;
      width: 100%;
      max-width: 40rem;
    }
    :host {
      display: block;
      min-width: 0;
    }
    h3 {
      margin: 1.25rem 0 0.5rem;
    }
    .rows {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 0;
      min-width: 0;
    }
    .model,
    .key-state {
      color: var(--mat-sys-on-surface-variant);
    }
    .badge {
      border-radius: 0.5rem;
      padding: 0 0.5rem;
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }
    .problem {
      color: var(--mat-sys-error);
    }
    .notice {
      margin: 0.75rem 0 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
  template: `
    <app-assistant-status (addRequested)="startAdd()" />
    @if (alert(); as message) {
      <p role="alert" class="problem">{{ message }}</p>
    }
    @if (notice(); as message) {
      <p role="status" class="notice">{{ message }}</p>
    }

    <h3>{{ texts.heading }}</h3>
    @if (store.providers(); as list) {
      @if (list.length === 0) {
        <p>{{ texts.noProviders }}</p>
      } @else {
        <ul aria-label="{{ texts.listLabel }}" class="rows">
          @for (provider of list; track provider.id) {
            <li class="row">
              <strong class="provider-id">{{ provider.id }}</strong>
              <span class="model">{{ modelLabel(provider) }}</span>
              <span class="key-state">
                @if (provider.keySet) {
                  <span>{{ texts.keySet }}</span>
                  @if (provider.keyHint; as hint) {
                    <span>{{ masked(hint) }}</span>
                  }
                } @else {
                  <span>{{ texts.noKey }}</span>
                }
              </span>
              @if (provider.id === defaultId()) {
                <span class="badge">{{ texts.defaultBadge }}</span>
              }
              @if (pendingDelete() === provider.id) {
                <p>{{ texts.deletePrompt(provider.id) }}</p>
                <div class="actions">
                  <button
                    matButton
                    type="button"
                    (click)="confirmDelete(provider.id)"
                  >
                    {{ texts.confirmDelete }}
                  </button>
                  <button
                    matButton
                    type="button"
                    (click)="pendingDelete.set(undefined)"
                  >
                    {{ texts.cancel }}
                  </button>
                </div>
              } @else {
                <button matButton type="button" (click)="edit(provider.id)">
                  {{ texts.edit }}
                </button>
                <button
                  matButton
                  type="button"
                  (click)="pendingDelete.set(provider.id)"
                >
                  {{ texts.deleteButton }}
                </button>
              }
            </li>
          }
        </ul>
      }
    } @else if (store.providersError(); as message) {
      <p role="alert" class="problem">{{ message }}</p>
      <button matButton type="button" (click)="store.loadProviders()">
        {{ texts.tryAgain }}
      </button>
    } @else {
      <p>{{ texts.loading }}</p>
    }

    @if (store.appDefaultError(); as message) {
      <p role="alert" class="problem">{{ message }}</p>
      <button matButton type="button" (click)="store.loadAppDefault()">
        {{ texts.tryAgain }}
      </button>
    } @else if (
      store.providers() !== undefined && store.appDefault() !== undefined
    ) {
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.appDefaultLabel }}</mat-label>
        <select
          matNativeControl
          name="appDefault"
          (change)="chooseDefault($event)"
        >
          @if (noDefault()) {
            <option value="" disabled [selected]="true">
              {{ texts.noDefault }}
            </option>
          }
          @for (provider of store.providers(); track provider.id) {
            <option
              [value]="provider.id"
              [selected]="provider.id === defaultId()"
            >
              {{ optionLabel(provider) }}
            </option>
          }
        </select>
      </mat-form-field>
    }

    <h3>{{ texts.addHeading }}</h3>
    @if (flowOpen()) {
      <app-guided-add (closed)="closeFlow()" (saved)="onSaved($event)" />
    } @else {
      <div class="actions">
        <button matButton="filled" type="button" (click)="startAdd()">
          {{ texts.addButton }}
        </button>
      </div>
    }

    @for (open of forms(); track open.key) {
      <app-provider-form
        [providerId]="open.providerId"
        (closed)="closeForm()"
      />
    }
  `,
})
export class ProvidersPanel {
  protected readonly store = inject(ProvidersStore);
  protected readonly texts = TEXTS;

  /** The one open edit form. A new key per open, so each open is a new form. */
  protected readonly forms = signal<{ key: number; providerId: string }[]>([]);
  /** The guided add flow is open. */
  protected readonly flowOpen = signal(false);
  protected readonly pendingDelete = signal<string | undefined>(undefined);
  protected readonly alert = signal<string | undefined>(undefined);
  /** A line after a save the flow finished: the new default, or that the default did not change. */
  protected readonly notice = signal<string | undefined>(undefined);
  private nextFormKey = 0;
  /** The control that opened the open flow or form. Focus returns to it on close. */
  private opener: HTMLElement | undefined;

  protected readonly defaultId = computed(
    () => this.store.appDefault()?.providerId,
  );

  /** No default is set, or the stored one names no listed provider (D11). */
  protected readonly noDefault = computed(() => {
    const id = this.defaultId();
    return (
      id === undefined ||
      !(this.store.providers() ?? []).some((provider) => provider.id === id)
    );
  });

  protected masked(hint: string): string {
    return maskedKey(hint);
  }

  /** The model of a row: the chosen model, or Automatic when none is set. */
  protected modelLabel(provider: ProviderRead): string {
    return provider.model === '' ? TEXTS.automatic : provider.model;
  }

  protected optionLabel(provider: ProviderRead): string {
    return provider.model === ''
      ? provider.id
      : TEXTS.providerOption(provider.id, provider.model);
  }

  protected startAdd(): void {
    this.rememberOpener();
    this.forms.set([]);
    this.pendingDelete.set(undefined);
    this.notice.set(undefined);
    this.flowOpen.set(true);
  }

  protected closeFlow(): void {
    this.flowOpen.set(false);
    this.restoreFocus();
  }

  /** The flow saved. The flow closes, and the panel says what changed. */
  protected onSaved(event: {
    providerId: string;
    useAsDefault: boolean;
  }): void {
    this.notice.set(
      event.useAsDefault
        ? TEXTS.guidedSavedDefault(event.providerId)
        : TEXTS.guidedSavedKept(event.providerId),
    );
    this.flowOpen.set(false);
    this.restoreFocus();
  }

  protected edit(providerId: string): void {
    this.rememberOpener();
    this.flowOpen.set(false);
    this.pendingDelete.set(undefined);
    this.notice.set(undefined);
    this.forms.set([{ key: this.nextFormKey++, providerId }]);
  }

  protected closeForm(): void {
    this.forms.set([]);
    this.restoreFocus();
  }

  /** Sets the app default to a provider with an empty model, so it follows that provider's model (S10). */
  protected chooseDefault(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const previous = this.defaultId();
    this.alert.set(undefined);
    this.store
      .setAppDefault({ providerId: select.value, model: '' })
      .subscribe({
        error: (error: unknown) => {
          this.alert.set(failureMessage(error, TEXTS.genericFailure));
          select.value = previous ?? '';
        },
      });
  }

  protected confirmDelete(id: string): void {
    this.pendingDelete.set(undefined);
    this.alert.set(undefined);
    this.store.remove(id).subscribe({
      next: () => {
        if (this.forms()[0]?.providerId === id) {
          this.closeForm();
        }
      },
      error: (error: unknown) => this.deleteFailed(error),
    });
  }

  private deleteFailed(error: unknown): void {
    if (
      error instanceof ApiError &&
      error.status === 409 &&
      error.code === DEFAULT_IN_USE_CODE
    ) {
      this.alert.set(TEXTS.deleteInUse);
      return;
    }
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === NOT_FOUND_CODE
    ) {
      this.alert.set(TEXTS.deleteNotFound);
      this.store.loadProviders();
      return;
    }
    this.alert.set(failureMessage(error, TEXTS.genericFailure));
  }

  /** Remembers the control that has focus, so closing the flow or form returns focus to it. */
  private rememberOpener(): void {
    const active = document.activeElement;
    this.opener = active instanceof HTMLElement ? active : undefined;
  }

  private restoreFocus(): void {
    const opener = this.opener;
    this.opener = undefined;
    if (opener?.isConnected) {
      opener.focus();
    }
  }
}
