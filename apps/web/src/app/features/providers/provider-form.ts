import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatError,
  MatFormField,
  MatHint,
  MatLabel,
} from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import type {
  ConnectionTestRequest,
  ConnectionTestResult,
} from '@bbartolome/scriba-contracts/providers';
import { AdvancedSettings } from './advanced-settings';
import { ConnectionTestResultView } from './connection-test-result';
import { KeyField } from './key-field';
import { ModelListState, ModelPicker } from './model-picker';
import {
  advancedControls,
  advancedProblems,
  AdvancedValues,
  providerFieldsOf,
} from './provider-fields';
import {
  contractUrl,
  isLocalServer,
  isOllamaProvider,
  OLLAMA_CONTEXT_NOTE,
  OLLAMA_PULL_NOTE,
} from './providers-copies';
import { TEXTS } from './providers-texts';
import {
  errorMessage,
  failureMessage,
  ProviderFields,
  ProvidersStore,
} from './providers-store';

/**
 * The edit form of one saved provider: every field the provider has, the key, the model, and the
 * connection test (SHL-27 decisions: the guided add flow owns adding). A save is the update, then the
 * key if one is typed. The two message fields are the alert (role "alert") and the status (role
 * "status"). Focus moves to the heading when the form opens.
 */
@Component({
  selector: 'app-provider-form',
  imports: [
    ReactiveFormsModule,
    MatButton,
    MatError,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    AdvancedSettings,
    ModelPicker,
    KeyField,
    ConnectionTestResultView,
  ],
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
    .provider-form {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      max-width: 40rem;
      min-width: 0;
      padding: 0.5rem 0;
    }
    h3 {
      outline: none;
    }
    .problem {
      color: var(--mat-sys-error);
      margin: 0;
    }
    .hint {
      color: var(--mat-sys-on-surface-variant);
      margin: 0.25rem 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
  template: `
    <form class="provider-form" (submit)="$event.preventDefault()">
      <h3 #heading tabindex="-1">{{ headingText() }}</h3>
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.baseUrlLabel }}</mat-label>
        <input
          matInput
          name="baseURL"
          [formControl]="form.controls.baseURL"
          [errorStateMatcher]="urlMatcher"
        />
        <mat-hint>{{ serverHint() }}</mat-hint>
        @if (problems().baseURL; as message) {
          <mat-error>{{ message }}</mat-error>
        }
      </mat-form-field>
      <app-model-picker
        [state]="modelList()"
        [value]="model()"
        (valueChange)="setModel($event)"
        (retry)="retryModels()"
      />
      @if (pullNoteShown()) {
        <p class="hint">{{ pullNote }}</p>
      }
      <app-advanced-settings
        [group]="form.controls.advanced"
        [problems]="advancedProblemsOf()"
        [contextNote]="ollama() ? contextNote : undefined"
      />
      <app-key-field
        [control]="form.controls.key"
        [keySet]="keySet()"
        [keyHint]="keyHint()"
        [settled]="keySettled()"
        [fieldHint]="keyFieldHint()"
        (remove)="removeKey()"
      />
      @if (alert(); as message) {
        <p role="alert" class="problem">{{ message }}</p>
      }
      @if (status(); as message) {
        <p role="status">{{ message }}</p>
      }
      <p class="hint">{{ texts.testSavedNote }}</p>
      <div class="actions">
        <button
          matButton="filled"
          type="button"
          [disabled]="!canSave()"
          (click)="save()"
        >
          {{ texts.save }}
        </button>
        <!-- Test is never disabled: a press during a test is ignored, and the focus stays on it. -->
        <button matButton type="button" (click)="test()">
          {{ testing() ? texts.testing : texts.testConnection }}
        </button>
        <button matButton type="button" [disabled]="saving()" (click)="close()">
          {{ texts.close }}
        </button>
      </div>
      <app-connection-test-result [result]="result()" [omitHint]="omitHint()" />
    </form>
  `,
})
export class ProviderForm implements OnInit {
  /** The saved provider this form edits. */
  readonly providerId = input.required<string>();
  readonly closed = output<void>();
  /** A save started (true) or ended (false). The panel holds its other controls while it runs. */
  readonly savingChange = output<boolean>();

  protected readonly store = inject(ProvidersStore);
  protected readonly texts = TEXTS;
  private readonly injector = inject(Injector);
  private readonly headingRef = viewChild<ElementRef<HTMLElement>>('heading');

  /** The form's alert field: a failed update, key save or Remove, or a failed test request. */
  protected readonly alert = signal<string | undefined>(undefined);
  /** The form's status field: `Saved.` after a save that went through. */
  protected readonly status = signal<string | undefined>(undefined);
  protected readonly modelList = signal<ModelListState>({ state: 'unsaved' });
  /** How many key steps have ended in this form (see KeyField's `settled`). */
  protected readonly keySettled = signal(0);
  /** A connection test is in flight: the test button waits (MPR-10 D3). */
  protected readonly testing = signal(false);
  /** A save is in flight (the update, then the key). Close waits for it, and a second Save is ignored. */
  protected readonly saving = signal(false);
  /** The last connection test's result. A new test clears it (MPR-10 D3). */
  protected readonly result = signal<ConnectionTestResult | undefined>(
    undefined,
  );
  protected readonly contextNote = OLLAMA_CONTEXT_NOTE;
  protected readonly pullNote = OLLAMA_PULL_NOTE;

  protected readonly form = new FormGroup({
    baseURL: new FormControl('', { nonNullable: true }),
    model: new FormControl('', { nonNullable: true }),
    key: new FormControl('', { nonNullable: true }),
    advanced: advancedControls(),
  });

  private readonly values = signal(this.form.getRawValue());

  protected readonly headingText = computed(() =>
    TEXTS.editHeading(this.providerId()),
  );

  private readonly saved = computed(() =>
    this.store
      .providers()
      ?.find((provider) => provider.id === this.providerId()),
  );

  protected readonly keySet = computed(() => this.saved()?.keySet ?? false);
  protected readonly keyHint = computed(() => this.saved()?.keyHint);
  protected readonly model = computed(() => this.values().model);

  protected readonly problems = computed(() => {
    const found: { baseURL?: string } = {};
    if (contractUrl(this.values().baseURL) === undefined) {
      found.baseURL = TEXTS.urlInvalid;
    }
    return found;
  });

  protected readonly advancedProblemsOf = computed(() =>
    advancedProblems(this.values().advanced as AdvancedValues),
  );

  /** The seven fields, or undefined while a field is invalid (D13). */
  private readonly fields = computed<ProviderFields | undefined>(() =>
    providerFieldsOf(
      { baseURL: this.values().baseURL, model: this.values().model },
      this.values().advanced as AdvancedValues,
    ),
  );

  protected readonly canSave = computed(
    () =>
      this.fields() !== undefined &&
      Object.keys(this.problems()).length === 0 &&
      Object.keys(this.advancedProblemsOf()).length === 0,
  );

  /**
   * Whether the provider is Ollama (MPR-10 D5): by its id, or by the stored base URL's port, and by
   * the typed URL until the saved one is read.
   */
  protected readonly ollama = computed(() =>
    isOllamaProvider({
      id: this.providerId(),
      baseURL: this.saved()?.baseURL ?? this.values().baseURL,
    }),
  );

  /** The pull note is on screen: an Ollama provider whose model list is empty (MPR-10 D6). */
  protected readonly pullNoteShown = computed(
    () => this.ollama() && this.modelList().state === 'empty',
  );

  /** The hint the result view leaves out while the pull note is on screen (MPR-10 D8). */
  protected readonly omitHint = computed(() =>
    this.pullNoteShown() ? OLLAMA_PULL_NOTE : undefined,
  );

  /** The server-address hint: a local server may show a localhost example; any other never does. */
  protected readonly serverHint = computed(() =>
    isLocalServer(this.values().baseURL)
      ? TEXTS.baseUrlHintLocal
      : TEXTS.baseUrlHintOther,
  );

  /** The key hint: a local server's key is optional, and any other service's key comes from its account. */
  protected readonly keyFieldHint = computed(() =>
    isLocalServer(this.values().baseURL)
      ? TEXTS.keyHintOptional
      : TEXTS.keyHint,
  );

  protected readonly urlMatcher = {
    isErrorState: () => this.problems().baseURL !== undefined,
  };

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.values.set(this.form.getRawValue()));
    afterNextRender(() => this.headingRef()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  ngOnInit(): void {
    const saved = this.saved();
    if (saved) {
      this.form.patchValue({
        baseURL: saved.baseURL,
        model: saved.model,
        ...this.advancedOf(saved),
      });
    }
    this.requestModels(this.providerId());
  }

  protected setModel(model: string): void {
    this.form.controls.model.setValue(model);
  }

  protected retryModels(): void {
    this.requestModels(this.providerId());
  }

  /** Save: the update, then the key step if a key was typed (D6, D7). A save in flight is not repeated. */
  protected save(): void {
    const fields = this.fields();
    if (this.saving() || fields === undefined || !this.canSave()) {
      return;
    }
    const key = this.form.controls.key.value;
    const id = this.providerId();
    this.alert.set(undefined);
    this.status.set(undefined);
    this.setSaving(true);
    this.store.update(id, fields).subscribe({
      next: () => this.afterSave(id, key),
      error: (error: unknown) => {
        this.setSaving(false);
        this.alert.set(failureMessage(error, TEXTS.genericFailure));
      },
    });
  }

  /** Deletes the key of the saved provider. Its reply replaces the row, then the list is read. */
  protected removeKey(): void {
    const id = this.providerId();
    this.store.clearKey(id).subscribe({
      next: () => this.requestModels(id),
      error: (error: unknown) =>
        this.alert.set(failureMessage(error, TEXTS.genericFailure)),
    });
  }

  /**
   * Tests the saved provider by its id, with the typed key when one is typed (MPR-10 D1, D2). The
   * reply is shown in the result view. A failed request goes to the alert field (D3).
   */
  protected test(): void {
    if (this.testing()) {
      return;
    }
    const id = this.providerId();
    const key = this.form.controls.key.value;
    const body: ConnectionTestRequest =
      key === '' ? { providerId: id } : { providerId: id, key };
    this.alert.set(undefined);
    this.result.set(undefined);
    this.testing.set(true);
    this.store.testConnection(body).subscribe({
      next: (result) => {
        this.testing.set(false);
        this.result.set(result);
      },
      error: (error: unknown) => {
        this.testing.set(false);
        this.alert.set(failureMessage(error, TEXTS.genericFailure));
      },
    });
  }

  /** Close is held while a save runs, so the key step is not left behind. */
  protected close(): void {
    if (this.saving()) {
      return;
    }
    this.closed.emit();
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.savingChange.emit(value);
  }

  private advancedOf(saved: {
    temperature: number;
    contextSize: number;
    maxTokens: number;
    timeout: number;
    retries: number;
  }) {
    return {
      temperature: saved.temperature,
      contextSize: saved.contextSize,
      maxTokens: saved.maxTokens,
      timeout: saved.timeout,
      retries: saved.retries,
    };
  }

  private afterSave(id: string, key: string): void {
    if (key === '') {
      this.finish(id, true);
      return;
    }
    this.store.setKey(id, key).subscribe({
      next: () => this.finish(id, true),
      error: () => {
        this.alert.set(TEXTS.keySaveFailed);
        this.finish(id, false);
      },
    });
  }

  /** The key step has ended: clear the key, show `Saved.` if it went through, and read the list. */
  private finish(id: string, saved: boolean): void {
    this.setSaving(false);
    this.form.controls.key.setValue('');
    this.keySettled.update((count) => count + 1);
    if (saved) {
      this.status.set(TEXTS.saved);
    }
    this.requestModels(id);
  }

  private requestModels(id: string): void {
    this.modelList.set({ state: 'loading' });
    this.store.listModels(id).subscribe({
      next: (models) =>
        this.modelList.set(
          models.length === 0 ? { state: 'empty' } : { state: 'ready', models },
        ),
      error: (error: unknown) =>
        this.modelList.set({ state: 'failed', message: errorMessage(error) }),
    });
  }
}
