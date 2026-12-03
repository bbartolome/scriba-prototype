import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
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
  ConnectionTestResult,
  Preset,
} from '@bbartolome/scriba-contracts/providers';
import { AdvancedSettings } from './advanced-settings';
import { ConnectionTestResultView } from './connection-test-result';
import { KeyField } from './key-field';
import {
  advancedControls,
  advancedProblems,
  AdvancedValues,
  draftOf,
  providerFieldsOf,
} from './provider-fields';
import {
  contractUrl,
  isOllamaProvider,
  OLLAMA_CONTEXT_NOTE,
  OLLAMA_PULL_NOTE,
} from './providers-copies';
import { TEXTS } from './providers-texts';
import {
  CreateBody,
  failureMessage,
  ProviderFields,
  ProvidersStore,
} from './providers-store';

/** The card that stands for another server (no preset). */
export const ANOTHER_SERVER = 'another';

type Step = 'where' | 'connect' | 'model';

let nextTitleId = 0;

/** The plain description under a preset's card (SHL-27 decisions: the guided add flow). */
export function cardAbout(presetId: string): string {
  switch (presetId) {
    case 'ollama':
      return TEXTS.choiceOllama;
    case 'lm-studio':
      return TEXTS.choiceLmStudio;
    case 'openai':
      return TEXTS.choiceOpenAi;
    case 'openrouter':
      return TEXTS.choiceOpenRouter;
    default:
      return '';
  }
}

/**
 * The guided add flow: step 1 picks where the AI runs, step 2 gives its server address and key and
 * tests the draft, step 3 picks a model, tests the draft with it, and saves (SHL-27 decisions: the
 * guided add flow).
 *
 * A save runs in order: the create (or, on a retry, the update), the key, and the app default. Each
 * step's reply is kept, so a retry after a failure never creates a second provider, and the message
 * says what was saved. A key is sent only when the flow shows its key field, and only once per value:
 * a corrected key on a retry is sent. The flow reports `savingChange` so the panel can hold its other
 * controls while a save runs, and it ends with `saved`, which the panel reports.
 */
@Component({
  selector: 'app-guided-add',
  imports: [
    ReactiveFormsModule,
    MatButton,
    MatError,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    AdvancedSettings,
    ConnectionTestResultView,
    KeyField,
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
      margin-top: 1rem;
      padding: 1rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 0.75rem;
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface);
    }
    h3 {
      margin: 0 0 0.5rem;
      outline: none;
    }
    fieldset {
      border: 0;
      margin: 0;
      padding: 0;
      min-width: 0;
    }
    .card {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      min-height: 44px;
      margin: 0.5rem 0;
      padding: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 0.5rem;
      background: var(--mat-sys-surface);
      cursor: pointer;
    }
    .card.on {
      border-color: var(--mat-sys-primary);
      box-shadow: inset 0 0 0 1px var(--mat-sys-primary);
    }
    .card input {
      margin-top: 0.25rem;
      width: 20px;
      height: 20px;
      flex: none;
    }
    .card-about,
    .hint {
      display: block;
      color: var(--mat-sys-on-surface-variant);
      margin: 0.25rem 0;
    }
    .problem {
      color: var(--mat-sys-error);
      margin: 0.25rem 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }
  `,
  template: `
    <h3 #stepHeading tabindex="-1" [id]="titleId">{{ stepTitle() }}</h3>
    @switch (step()) {
      @case ('where') {
        <fieldset [attr.aria-labelledby]="titleId">
          <p class="hint">{{ texts.stepWhereHint }}</p>
          @for (card of cards(); track card.id) {
            <label class="card" [class.on]="choice() === card.id">
              <input
                type="radio"
                name="where"
                [value]="card.id"
                [checked]="choice() === card.id"
                [disabled]="created() !== undefined"
                (change)="chooseCard(card.id)"
              />
              <span>
                <strong>{{ card.label }}</strong>
                <span class="card-about">{{ card.about }}</span>
              </span>
            </label>
          }
        </fieldset>
        @if (presetsError(); as message) {
          <p role="alert" class="problem">{{ message }}</p>
          <button matButton type="button" (click)="store.loadPresets()">
            {{ texts.tryAgain }}
          </button>
        }
        <div class="actions">
          <button
            matButton="filled"
            type="button"
            [disabled]="choice() === undefined"
            (click)="next()"
          >
            {{ texts.next }}
          </button>
          <button
            matButton
            type="button"
            [disabled]="saving()"
            (click)="close()"
          >
            {{ texts.close }}
          </button>
        </div>
      }
      @case ('connect') {
        @if (isAnother()) {
          <mat-form-field class="field" subscriptSizing="dynamic">
            <mat-label>{{ texts.nameLabel }}</mat-label>
            <input
              matInput
              name="label"
              autocomplete="off"
              [readonly]="created() !== undefined"
              [formControl]="form.controls.name"
              [errorStateMatcher]="nameMatcher"
            />
            <mat-hint>{{ texts.nameHint }}</mat-hint>
            @if (visibleName(); as message) {
              <mat-error>{{ message }}</mat-error>
            }
          </mat-form-field>
        }
        <mat-form-field class="field" subscriptSizing="dynamic">
          <mat-label>{{ texts.baseUrlLabel }}</mat-label>
          <input
            matInput
            type="url"
            name="baseURL"
            inputmode="url"
            autocomplete="off"
            [formControl]="form.controls.baseURL"
            [errorStateMatcher]="urlMatcher"
          />
          <mat-hint>{{ serverHint() }}</mat-hint>
          @if (visibleUrl(); as message) {
            <mat-error>{{ message }}</mat-error>
          }
        </mat-form-field>
        @for (hint of preset()?.hints ?? []; track hint) {
          <p class="hint">{{ hint }}</p>
        }
        @if (keyShown()) {
          <app-key-field
            [control]="form.controls.key"
            [keySet]="false"
            [showState]="false"
            [required]="keyRequired()"
            [problem]="visibleKey()"
            [fieldHint]="keyHint()"
          />
        }
        <div class="actions">
          <button
            matButton="filled"
            type="button"
            [disabled]="!canTest()"
            (click)="test()"
          >
            {{ testing() ? texts.testing : texts.testConnection }}
          </button>
        </div>
        <p class="hint">{{ texts.testDraftHint }}</p>
        @if (testAlert(); as message) {
          <p role="alert" class="problem">{{ message }}</p>
        }
        <app-connection-test-result [result]="result()" />
        @if (result(); as current) {
          <p role="status">
            {{ current.ok ? texts.guidedTestNext : texts.guidedTestNextFailed }}
          </p>
        }
        <div class="actions">
          <button
            matButton
            type="button"
            [disabled]="saving() || created() !== undefined"
            (click)="back()"
          >
            {{ texts.back }}
          </button>
          <button matButton="filled" type="button" (click)="next()">
            {{ texts.next }}
          </button>
          <button
            matButton
            type="button"
            [disabled]="saving()"
            (click)="close()"
          >
            {{ texts.close }}
          </button>
        </div>
      }
      @case ('model') {
        <mat-form-field class="field" subscriptSizing="dynamic">
          <mat-label>{{ texts.modelNameLabel }}</mat-label>
          <input
            matInput
            name="model"
            autocomplete="off"
            [formControl]="form.controls.model"
          />
          <mat-hint>{{ texts.automaticHint }}</mat-hint>
        </mat-form-field>
        @if (isOllama()) {
          <p class="hint">{{ pullNote }}</p>
        }
        <app-advanced-settings
          [group]="form.controls.advanced"
          [problems]="advancedProblemsOf()"
          [contextNote]="contextNote()"
        />
        <div class="actions">
          <button
            matButton
            type="button"
            [disabled]="!canTest()"
            (click)="test()"
          >
            {{ testing() ? texts.testing : texts.testConnection }}
          </button>
        </div>
        <p class="hint">{{ texts.testDraftHint }}</p>
        @if (testAlert(); as message) {
          <p role="alert" class="problem">{{ message }}</p>
        }
        <app-connection-test-result [result]="result()" />
        @if (alert(); as message) {
          <p #alertBox role="alert" tabindex="-1" class="problem">
            {{ message }}
          </p>
        }
        <div class="actions">
          <button
            matButton="filled"
            type="button"
            [disabled]="!saveReady()"
            (click)="save(true)"
          >
            {{ saving() ? texts.saving : texts.saveAndUse }}
          </button>
          <button
            matButton
            type="button"
            [disabled]="!saveReady()"
            (click)="save(false)"
          >
            {{ texts.saveKeepDefault }}
          </button>
          <button
            matButton
            type="button"
            [disabled]="saving()"
            (click)="back()"
          >
            {{ texts.back }}
          </button>
          <button
            matButton
            type="button"
            [disabled]="saving()"
            (click)="close()"
          >
            {{ texts.close }}
          </button>
        </div>
      }
    }
  `,
})
export class GuidedAdd {
  /** The flow closed. Nothing is saved after this, but a provider that was created stays listed. */
  readonly closed = output<void>();
  /** The save finished: the provider, and whether it is now the app default. */
  readonly saved = output<{ providerId: string; useAsDefault: boolean }>();
  /** A save started (true) or ended (false). The panel holds its other controls while it runs. */
  readonly savingChange = output<boolean>();

  protected readonly store = inject(ProvidersStore);
  private readonly injector = inject(Injector);
  protected readonly texts = TEXTS;
  protected readonly pullNote = OLLAMA_PULL_NOTE;
  protected readonly titleId = `guided-add-title-${nextTitleId++}`;
  private readonly stepHeading =
    viewChild<ElementRef<HTMLElement>>('stepHeading');
  private readonly alertRef = viewChild<ElementRef<HTMLElement>>('alertBox');

  protected readonly step = signal<Step>('where');
  /** The card chosen in step 1: a preset id, or ANOTHER_SERVER. */
  protected readonly choice = signal<string | undefined>(undefined);
  /** The card the address was last filled from, so a new card fills it again. */
  private filledFor: string | undefined;
  /** Set by Next on step 2 or 3: the problems show from then on. */
  private readonly shownProblems = signal(false);
  protected readonly testing = signal(false);
  protected readonly result = signal<ConnectionTestResult | undefined>(
    undefined,
  );
  protected readonly testAlert = signal<string | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly alert = signal<string | undefined>(undefined);
  /** The provider this flow created. Undefined until a create replies. */
  protected readonly created = signal<string | undefined>(undefined);
  /**
   * The key value the created provider holds, as the last key save sent it. A retry sends the key only
   * when the typed value differs, so a corrected key goes out and an unchanged one does not.
   */
  private savedKey: string | undefined;
  /** Bumps on each value change, so a test reply for older values is dropped. */
  private version = 0;

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    baseURL: new FormControl('', { nonNullable: true }),
    model: new FormControl('', { nonNullable: true }),
    key: new FormControl('', { nonNullable: true }),
    advanced: advancedControls(),
  });
  private readonly values = signal(this.form.getRawValue());

  protected readonly presetsError = this.store.presetsError;

  protected readonly cards = computed(() => {
    const presets: Preset[] = this.store.presets() ?? [];
    return [
      ...presets.map((preset) => ({
        id: preset.id,
        label: preset.label,
        about: cardAbout(preset.id),
      })),
      {
        id: ANOTHER_SERVER,
        label: TEXTS.customUrl,
        about: TEXTS.choiceAnother,
      },
    ];
  });

  protected readonly isAnother = computed(
    () => this.choice() === ANOTHER_SERVER,
  );

  /** The chosen preset, once the presets have loaded. Undefined for another server. */
  protected readonly preset = computed(() => {
    const id = this.choice();
    if (id === undefined || id === ANOTHER_SERVER) return undefined;
    return this.store.presets()?.find((preset) => preset.id === id);
  });

  protected readonly keyRequired = computed(
    () => this.preset()?.keyRequired === true,
  );

  /** The key field shows only for a preset that needs a key, or for another server (which may ask for one). */
  protected readonly keyShown = computed(
    () => this.keyRequired() || this.isAnother(),
  );

  /** The server-address hint: a local preset may show a localhost example, an online one never does. */
  protected readonly serverHint = computed(() => {
    const preset = this.preset();
    if (preset === undefined) return TEXTS.baseUrlHintOther;
    return preset.keyRequired
      ? TEXTS.baseUrlHintOnline
      : TEXTS.baseUrlHintLocal;
  });

  /** The key hint: an online service's key comes from its account; a local or other server's is optional. */
  protected readonly keyHint = computed(() =>
    this.keyRequired() ? TEXTS.keyHint : TEXTS.keyHintOptional,
  );

  protected readonly isOllama = computed(() => {
    const preset = this.preset();
    return (
      preset !== undefined &&
      isOllamaProvider({
        id: preset.id,
        baseURL: this.values().baseURL,
      })
    );
  });

  protected readonly contextNote = computed(() =>
    this.isOllama() ? OLLAMA_CONTEXT_NOTE : undefined,
  );

  protected readonly stepTitle = computed(() => {
    const preset = this.preset();
    switch (this.step()) {
      case 'where':
        return TEXTS.stepWhere;
      case 'connect':
        return preset
          ? TEXTS.stepConnect(preset.label)
          : TEXTS.stepConnectAnother;
      case 'model':
        return preset ? TEXTS.stepModel(preset.label) : TEXTS.stepModelAnother;
    }
  });

  // The problems. Each is computed from the values; the visible ones show only after Next (D-shown).
  private readonly nameProblem = computed(() =>
    this.isAnother() && !/[A-Za-z0-9]/.test(this.values().name)
      ? TEXTS.nameInvalid
      : undefined,
  );
  private readonly urlProblem = computed(() =>
    contractUrl(this.values().baseURL) === undefined
      ? TEXTS.urlInvalid
      : undefined,
  );
  private readonly keyProblem = computed(() =>
    this.keyRequired() && this.values().key === ''
      ? TEXTS.keyRequired
      : undefined,
  );
  protected readonly visibleName = computed(() =>
    this.shownProblems() ? this.nameProblem() : undefined,
  );
  protected readonly visibleUrl = computed(() =>
    this.shownProblems() ? this.urlProblem() : undefined,
  );
  protected readonly visibleKey = computed(() =>
    this.shownProblems() ? this.keyProblem() : undefined,
  );
  protected readonly advancedProblemsOf = computed(() =>
    advancedProblems(this.values().advanced as AdvancedValues),
  );

  /** The seven fields, or undefined while one is invalid. */
  private readonly fields = computed<ProviderFields | undefined>(() =>
    providerFieldsOf(
      { baseURL: this.values().baseURL, model: this.values().model },
      this.values().advanced as AdvancedValues,
    ),
  );

  /** A test needs a valid draft. A test already running is not a reason to disable the button (focus). */
  protected readonly canTest = computed(
    () =>
      this.fields() !== undefined &&
      this.urlProblem() === undefined &&
      this.keyProblem() === undefined,
  );

  /**
   * Whether Save can run: the draft is valid. A save already running is not in this rule: the button
   * stays enabled, the save guards itself, and the panel holds the other controls (savingChange).
   */
  protected readonly saveReady = computed(
    () =>
      this.fields() !== undefined &&
      this.nameProblem() === undefined &&
      this.urlProblem() === undefined &&
      this.keyProblem() === undefined &&
      Object.keys(this.advancedProblemsOf()).length === 0,
  );

  protected readonly nameMatcher = {
    isErrorState: () => this.visibleName() !== undefined,
  };
  protected readonly urlMatcher = {
    isErrorState: () => this.visibleUrl() !== undefined,
  };

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.values.set(this.form.getRawValue());
      this.version++;
      this.result.set(undefined);
      this.testAlert.set(undefined);
    });
    // The flow opens on its first step, so its heading takes focus (SHL-27 decisions: focus).
    afterNextRender(() => this.stepHeading()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  /** A new card starts a new draft: the name, key, model and test result of the last card do not carry over. */
  protected chooseCard(id: string): void {
    if (id === this.choice()) return;
    this.choice.set(id);
    this.form.patchValue({ name: '', key: '', model: '' });
    this.result.set(undefined);
    this.testAlert.set(undefined);
  }

  /** Step 1 to 2: fills the address from the card, once for each card. */
  protected next(): void {
    switch (this.step()) {
      case 'where': {
        const id = this.choice();
        if (id === undefined) return;
        if (id !== this.filledFor) {
          this.filledFor = id;
          this.form.patchValue({
            baseURL:
              id === ANOTHER_SERVER ? '' : (this.preset()?.baseURL ?? ''),
          });
        }
        this.goTo('connect');
        return;
      }
      case 'connect':
        this.shownProblems.set(true);
        if (
          this.nameProblem() !== undefined ||
          this.urlProblem() !== undefined ||
          this.keyProblem() !== undefined
        ) {
          return;
        }
        this.goTo('model');
        return;
      case 'model':
        return;
    }
  }

  protected back(): void {
    if (this.saving()) return;
    // Step 2 is locked once the provider exists: its address, name and card are the saved ones.
    if (this.step() === 'connect' && this.created() !== undefined) return;
    this.shownProblems.set(false);
    this.goTo(this.step() === 'model' ? 'connect' : 'where');
  }

  /** Tests the draft without saving it, with the model typed in step 3 when there is one. */
  protected test(): void {
    const fields = this.fields();
    if (fields === undefined || !this.canTest() || this.testing()) return;
    const key = this.keyForRequest();
    const version = this.version;
    this.testing.set(true);
    this.result.set(undefined);
    this.testAlert.set(undefined);
    this.store
      .testConnection({
        draft: draftOf(fields),
        ...(key === '' ? {} : { key }),
      })
      .subscribe({
        next: (result) => {
          this.testing.set(false);
          if (version === this.version) this.result.set(result);
        },
        error: (error: unknown) => {
          this.testing.set(false);
          if (version === this.version) {
            this.testAlert.set(failureMessage(error, TEXTS.genericFailure));
          }
        },
      });
  }

  /** The save chain: create (or update on a retry), key, app default. Each failure stops the chain. */
  protected save(useAsDefault: boolean): void {
    const fields = this.fields();
    if (this.saving() || fields === undefined || !this.saveReady()) return;
    const values = this.values();
    const key = this.keyForRequest();
    this.setSaving(true);
    this.alert.set(undefined);
    const id = this.created();
    if (id === undefined) {
      this.store.create(this.createBody(fields, values.name)).subscribe({
        next: (read) => {
          this.created.set(read.id);
          this.saveKey(read.id, key, useAsDefault);
        },
        error: (error: unknown) =>
          this.fail(
            `${TEXTS.guidedNothingSaved} ${failureMessage(error, TEXTS.genericFailure)}`,
          ),
      });
      return;
    }
    this.store.update(id, fields).subscribe({
      next: () => this.saveKey(id, key, useAsDefault),
      error: (error: unknown) =>
        this.fail(
          TEXTS.guidedNotUpdated(failureMessage(error, TEXTS.genericFailure)),
        ),
    });
  }

  /** The key a request sends: the typed one when the key field shows, and nothing when it is hidden. */
  private keyForRequest(): string {
    return this.keyShown() ? this.values().key : '';
  }

  private saveKey(id: string, key: string, useAsDefault: boolean): void {
    if (key === '' || key === this.savedKey) {
      this.saveDefault(id, useAsDefault);
      return;
    }
    this.store.setKey(id, key).subscribe({
      next: () => {
        this.savedKey = key;
        this.saveDefault(id, useAsDefault);
      },
      error: (error: unknown) =>
        this.fail(
          TEXTS.guidedKeyFailed(failureMessage(error, TEXTS.genericFailure)),
        ),
    });
  }

  private saveDefault(id: string, useAsDefault: boolean): void {
    if (!useAsDefault) {
      this.finish(id, false);
      return;
    }
    // The model is left empty, so the default follows the provider's model (S10 of the edit form).
    this.store.setAppDefault({ providerId: id, model: '' }).subscribe({
      next: () => this.finish(id, true),
      error: (error: unknown) =>
        this.fail(
          TEXTS.guidedDefaultFailed(
            this.savedKey !== undefined,
            failureMessage(error, TEXTS.genericFailure),
          ),
        ),
    });
  }

  private finish(id: string, useAsDefault: boolean): void {
    this.setSaving(false);
    this.saved.emit({ providerId: id, useAsDefault });
  }

  /** A failed step: the alert says what was and was not saved, and focus moves to it. */
  private fail(message: string): void {
    this.setSaving(false);
    this.alert.set(message);
    afterNextRender(() => this.alertRef()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.savingChange.emit(value);
  }

  /** Close is held while a save runs, so the save cannot be left half done. */
  protected close(): void {
    if (this.saving()) return;
    this.closed.emit();
  }

  private createBody(fields: ProviderFields, name: string): CreateBody {
    const preset = this.preset();
    return preset
      ? { ...fields, kind: 'openai-compatible', presetId: preset.id }
      : { ...fields, kind: 'openai-compatible', label: name };
  }

  private goTo(step: Step): void {
    this.step.set(step);
    afterNextRender(() => this.stepHeading()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }
}
