import {
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatError,
  MatFormField,
  MatHint,
  MatLabel,
} from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { maskedKey, TEXTS } from './providers-texts';
import { SECURE_CONTEXT } from './secure-context';

let nextNoteId = 0;

/**
 * The write-only key field (D8). It shows the key state and, when a key is set, Replace and Remove.
 * The typed text lives only in the form's key control; nothing here renders a key. Under the input:
 * a hint, and on a page that is not a secure context, a note that the key would travel unencrypted
 * (SHL-27 decisions: insecure context). The note is linked to the input with aria-describedby.
 */
@Component({
  selector: 'app-key-field',
  imports: [
    ReactiveFormsModule,
    MatButton,
    MatError,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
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
    .key-state {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }
    .note {
      color: var(--mat-sys-error);
      margin: 0.25rem 0 0.5rem;
    }
  `,
  template: `
    @if (showState()) {
      <div class="key-state">
        @if (keySet()) {
          <span>{{ texts.keySet }}</span>
          @if (keyHint(); as hint) {
            <span>{{ masked(hint) }}</span>
          }
          <button matButton type="button" (click)="toggleReplace()">
            {{ texts.replace }}
          </button>
          <button matButton type="button" (click)="remove.emit()">
            {{ texts.removeKey }}
          </button>
        } @else {
          <span>{{ texts.noKey }}</span>
        }
      </div>
    }
    @if (!keySet() || replacing()) {
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.keyLabel }}</mat-label>
        <input
          matInput
          name="key"
          type="password"
          autocomplete="new-password"
          spellcheck="false"
          [attr.aria-required]="required() ? 'true' : null"
          [aria-describedby]="secure ? '' : noteId"
          [formControl]="control()"
          [errorStateMatcher]="problemMatcher"
        />
        <mat-hint>{{ fieldHint() }}</mat-hint>
        @if (problem(); as message) {
          <mat-error>{{ message }}</mat-error>
        }
      </mat-form-field>
      @if (!secure) {
        <p class="note" [id]="noteId">{{ texts.keyNotSecure }}</p>
      }
    }
  `,
})
export class KeyField {
  readonly control = input.required<FormControl<string>>();
  readonly keySet = input.required<boolean>();
  readonly keyHint = input<string | undefined>(undefined);
  readonly required = input(false);
  /** Counts the key steps that have ended. A change ends a Replace, so the input is hidden again. */
  readonly settled = input(0);
  /** Whether the saved state (Key set, the masked hint, Replace, Remove) shows. The add flow hides it. */
  readonly showState = input(true);
  /** The message for an invalid key, shown as the field's error. */
  readonly problem = input<string | undefined>(undefined);
  /** The hint under the input. An online service's key says where it comes from; a local one does not. */
  readonly fieldHint = input<string>(TEXTS.keyHint);
  readonly remove = output<void>();

  protected readonly texts = TEXTS;
  protected readonly replacing = signal(false);
  protected readonly secure = inject(SECURE_CONTEXT);
  protected readonly noteId = `key-note-${nextNoteId++}`;
  protected readonly problemMatcher = {
    isErrorState: () => this.problem() !== undefined,
  };

  constructor() {
    effect(() => {
      this.keySet();
      this.settled();
      this.replacing.set(false);
    });
  }

  protected masked(hint: string): string {
    return maskedKey(hint);
  }

  /** Shows the input; a second press hides it and clears what was typed. */
  protected toggleReplace(): void {
    if (this.replacing()) {
      this.control().setValue('');
      this.replacing.set(false);
    } else {
      this.replacing.set(true);
    }
  }
}
