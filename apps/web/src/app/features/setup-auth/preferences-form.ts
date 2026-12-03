import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  Injector,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import type { Preferences } from '@bbartolome/scriba-contracts/setup-auth';

type PreferenceKey = keyof Preferences;

const PREFERENCE_KEYS: readonly PreferenceKey[] = [
  'authorName',
  'defaultGenrePack',
];

/** The built-in packs offered as the genre pack choices. `core` is always active, so it is not one. */
export const GENRE_PACK_CHOICES = ['nonfiction', 'fiction'] as const;

/**
 * What the form says about its last save. `saving` is shown while the request is in flight; `saved` and
 * `failed` take the focus, so a screen reader and a keyboard user land on the answer.
 */
export interface PreferenceNotice {
  readonly tone: 'saving' | 'saved' | 'failed';
  readonly text: string;
}

/**
 * The preference fields. The author name is free text. The genre pack offers the built-in packs as choices
 * and accepts any other text. A page shows one field (Settings) or both (the setup wizard). The form keeps its
 * own drafts and emits only the fields whose text differs from the stored value. The Save button is disabled
 * when none differ. The form makes no API call; the page posts what it emits and sets `notice` from the answer.
 */
@Component({
  imports: [MatButton],
  selector: 'app-preferences-form',
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-width: 36rem;
    }

    label {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    input {
      box-sizing: border-box;
      width: 100%;
      min-height: 44px;
      padding: 8px 12px;
      font: inherit;
      font-size: 16px;
    }

    .hint {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font-size: 14px;
    }

    button[mat-flat-button] {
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
    @for (field of fields(); track field) {
      @if (field === 'authorName') {
        <label>
          Author name
          <input
            type="text"
            name="authorName"
            autocomplete="name"
            aria-describedby="author-hint"
            [value]="shownValue('authorName')"
            (input)="onInput('authorName', $event)"
          />
        </label>
        <span class="hint" id="author-hint">
          Used as the author of an exported book that does not name one.
        </span>
      } @else {
        <label>
          Default genre pack
          <input
            type="text"
            name="defaultGenrePack"
            list="genre-pack-choices"
            aria-describedby="genre-hint"
            [value]="shownValue('defaultGenrePack')"
            (input)="onInput('defaultGenrePack', $event)"
          />
        </label>
        <span class="hint" id="genre-hint">
          The kind the setup wizard suggests for your first book.
        </span>
        <datalist id="genre-pack-choices">
          @for (choice of genrePackChoices; track choice) {
            <option [value]="choice"></option>
          }
        </datalist>
      }
    }
    <div>
      <button
        mat-flat-button
        type="button"
        [disabled]="!hasChanges()"
        (click)="onSave()"
      >
        {{ saveLabel() }}
      </button>
    </div>
    @if (notice(); as current) {
      @if (current.tone === 'failed') {
        <p role="alert" tabindex="-1" class="problem" #noticeLine>
          {{ current.text }}
        </p>
      } @else {
        <p role="status" tabindex="-1" #noticeLine>{{ current.text }}</p>
      }
    }
  `,
})
export class PreferencesForm {
  private readonly injector = inject(Injector);
  private readonly noticeLine =
    viewChild<ElementRef<HTMLElement>>('noticeLine');

  /** The stored values. The page sets them again from the answer of each save. */
  readonly stored = input.required<Preferences>();

  /** The fields this form shows, in order. */
  readonly fields = input<readonly PreferenceKey[]>(PREFERENCE_KEYS);

  /** The label of the Save button. */
  readonly saveLabel = input('Save preferences');

  /** The answer to the last save, or undefined when there is none to show. */
  readonly notice = input<PreferenceNotice | undefined>(undefined);

  /** The changed fields only. */
  readonly save = output<Partial<Preferences>>();

  protected readonly genrePackChoices = GENRE_PACK_CHOICES;

  private readonly drafts = signal<Partial<Record<PreferenceKey, string>>>({});

  protected readonly changes = computed<Partial<Preferences>>(() => {
    const drafts = this.drafts();
    const stored = this.stored();
    const changed: Partial<Preferences> = {};
    for (const key of PREFERENCE_KEYS) {
      const draft = drafts[key];
      if (draft !== undefined && draft !== (stored[key] ?? '')) {
        changed[key] = draft;
      }
    }
    return changed;
  });

  protected readonly hasChanges = computed(
    () => Object.keys(this.changes()).length > 0,
  );

  constructor() {
    // A saved or failed answer takes the focus, because the Save button is disabled once the draft is saved.
    effect(() => {
      const current = this.notice();
      if (current === undefined || current.tone === 'saving') return;
      untracked(() =>
        afterNextRender(() => this.noticeLine()?.nativeElement.focus(), {
          injector: this.injector,
        }),
      );
    });
  }

  protected shownValue(key: PreferenceKey): string {
    return this.drafts()[key] ?? this.stored()[key] ?? '';
  }

  protected onInput(key: PreferenceKey, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.drafts.update((drafts) => ({ ...drafts, [key]: value }));
  }

  protected onSave(): void {
    const changed = this.changes();
    if (Object.keys(changed).length === 0) return;
    this.save.emit(changed);
  }
}
