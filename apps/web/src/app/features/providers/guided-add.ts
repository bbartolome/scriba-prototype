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
 * tests the draft, step 3 picks a model and saves (SHL-27 decisions: the guided add flow).
 *
 * A save runs in order: the create (or, on a retry, the update), the key, and the app default. Each
 * step's reply is kept, so a retry after a failure never creates a second provider, and the message
 * says what was saved. The flow ends with `saved`, and the panel reports it.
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
          <button matButton type="button" (click)="close()">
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
          <mat-hint>{{ texts.baseUrlHint }}</mat-hint>
          @if (visibleUrl(); as message) {
            <mat-error>{{ message }}</mat-error>
          }
        </mat-form-field>
        @for (hint of preset()?.hints ?? []; track hint) {
          <p class="hint">{{ hint }}</p>
        }
        <app-key-field
          [control]="form.controls.key"
          [keySet]="false"
          [showState]="false"
          [required]="keyRequired()"
          [problem]="visibleKey()"
        />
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
            [disabled]="created() !== undefined"
            (click)="back()"
          >
            {{ texts.back }}
          </button>
          <button matButton="filled" type="button" (click)="next()">
            {{ texts.next }}
          </button>
          <button matButton type="button" (click)="close()">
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
        @if (alert(); as message) {
          <p role="alert" class="problem">{{ message }}</p>
        }
        <div class="actions">
          <button
            matButton="filled"
            type="button"
            [disabled]="!canSave()"
            (click)="save(true)"
          >
            {{ saving() ? texts.saving : texts.saveAndUse }}
          </button>
          <button
            matButton
            type="button"
            [disabled]="!canSave()"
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
          <button matButton type="button" (click)="close()">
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

  protected readonly store = inject(ProvidersStore);
  private readonly injector = inject(Injector);
  protected readonly texts = TEXTS;
  protected readonly pullNote = OLLAMA_PULL_NOTE;
  protected readonly titleId = `guided-add-title-${nextTitleId++}`;
  private readonly stepHeading =
    viewChild<ElementRef<HTMLElement>>('stepHeading');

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
  /** The key was saved for the created provider, so a retry does not send it again. */
  private keySaved = false;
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

  protected readonly canTest = computed(
    () =>
      !this.testing() &&
      this.fields() !== undefined &&
      this.urlProblem() === undefined &&
      this.keyProblem() === undefined,
  );

  protected readonly canSave = computed(
    () =>
      !this.saving() &&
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

  protected chooseCard(id: string): void {
    this.choice.set(id);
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
    this.shownProblems.set(false);
    this.goTo(this.step() === 'model' ? 'connect' : 'where');
  }

  /** Tests the draft without saving it. The key goes only in this request (D2 of the edit form). */
  protected test(): void {
    const fields = this.fields();
    if (fields === undefined || !this.canTest()) return;
    const key = this.values().key;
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
    if (fields === undefined || !this.canSave()) return;
    const values = this.values();
    this.saving.set(true);
    this.alert.set(undefined);
    const id = this.created();
    if (id === undefined) {
      this.store.create(this.createBody(fields, values.name)).subscribe({
        next: (read) => {
          this.created.set(read.id);
          this.saveKey(read.id, values.key, useAsDefault);
        },
        error: (error: unknown) =>
          this.fail(
            `${TEXTS.guidedNothingSaved} ${failureMessage(error, TEXTS.genericFailure)}`,
          ),
      });
      return;
    }
    this.store.update(id, fields).subscribe({
      next: () => this.saveKey(id, values.key, useAsDefault),
      error: () => this.fail(TEXTS.guidedNotUpdated),
    });
  }

  private saveKey(id: string, key: string, useAsDefault: boolean): void {
    if (key === '' || this.keySaved) {
      this.saveDefault(id, useAsDefault);
      return;
    }
    this.store.setKey(id, key).subscribe({
      next: () => {
        this.keySaved = true;
        this.saveDefault(id, useAsDefault);
      },
      error: () => this.fail(TEXTS.guidedKeyFailed),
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
      error: () => this.fail(TEXTS.guidedDefaultFailed),
    });
  }

  private finish(id: string, useAsDefault: boolean): void {
    this.saving.set(false);
    this.saved.emit({ providerId: id, useAsDefault });
  }

  private fail(message: string): void {
    this.saving.set(false);
    this.alert.set(message);
  }

  protected close(): void {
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
