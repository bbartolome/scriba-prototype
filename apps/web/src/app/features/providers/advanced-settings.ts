import { Component, computed, effect, input, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  MatError,
  MatFormField,
  MatHint,
  MatLabel,
} from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { AdvancedControls, AdvancedProblems } from './provider-fields';
import { TEXTS } from './providers-texts';

/**
 * The five advanced fields, folded in a details disclosure (SHL-27 decisions: plain names and hints).
 * Each field has its hint under it. A problem replaces the hint as the field's error. A problem that
 * appears opens the disclosure, so no error hides inside a closed group. The disclosure is never
 * forced shut: after that, the author's own toggle decides, so a field that is typed through an
 * invalid value (clear it, then type a new number) does not close the group under the author's hand.
 */
@Component({
  selector: 'app-advanced-settings',
  imports: [
    ReactiveFormsModule,
    MatError,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
  ],
  styles: `
    .field {
      display: block;
      width: 100%;
      max-width: 40rem;
    }
    :host {
      display: block;
      min-width: 0;
    }
    summary {
      display: flex;
      align-items: center;
      min-height: 44px;
      color: var(--mat-sys-primary);
      cursor: pointer;
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
      margin: 0.25rem 0 0.5rem;
    }
  `,
  template: `
    <details [open]="open()" (toggle)="onToggle($event)">
      <summary>{{ texts.advancedHeading }}</summary>
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.temperatureLabel }}</mat-label>
        <input
          matInput
          type="number"
          step="any"
          name="temperature"
          [formControl]="group().controls.temperature"
          [errorStateMatcher]="matchers.temperature"
        />
        <mat-hint>{{ texts.temperatureHint }}</mat-hint>
        @if (problems().temperature; as message) {
          <mat-error>{{ message }}</mat-error>
        }
      </mat-form-field>
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.contextLabel }}</mat-label>
        <input
          matInput
          type="number"
          name="contextSize"
          [formControl]="group().controls.contextSize"
          [errorStateMatcher]="matchers.contextSize"
        />
        <mat-hint>{{ texts.contextHint }}</mat-hint>
        @if (problems().contextSize; as message) {
          <mat-error>{{ message }}</mat-error>
        }
      </mat-form-field>
      @if (contextNote(); as note) {
        <p class="note">{{ note }}</p>
      }
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.maxTokensLabel }}</mat-label>
        <input
          matInput
          type="number"
          name="maxTokens"
          [formControl]="group().controls.maxTokens"
          [errorStateMatcher]="matchers.maxTokens"
        />
        <mat-hint>{{ texts.maxTokensHint }}</mat-hint>
        @if (problems().maxTokens; as message) {
          <mat-error>{{ message }}</mat-error>
        }
      </mat-form-field>
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.timeoutLabel }}</mat-label>
        <input
          matInput
          type="number"
          name="timeout"
          [formControl]="group().controls.timeout"
          [errorStateMatcher]="matchers.timeout"
        />
        <mat-hint>{{ texts.timeoutHint }}</mat-hint>
        @if (problems().timeout; as message) {
          <mat-error>{{ message }}</mat-error>
        }
      </mat-form-field>
      <mat-form-field class="field" subscriptSizing="dynamic">
        <mat-label>{{ texts.retriesLabel }}</mat-label>
        <input
          matInput
          type="number"
          name="retries"
          [formControl]="group().controls.retries"
          [errorStateMatcher]="matchers.retries"
        />
        <mat-hint>{{ texts.retriesHint }}</mat-hint>
        @if (problems().retries; as message) {
          <mat-error>{{ message }}</mat-error>
        }
      </mat-form-field>
    </details>
  `,
})
export class AdvancedSettings {
  /** The five controls, held by the host form. */
  readonly group = input.required<FormGroup<AdvancedControls>>();
  /** The message for each invalid field, from advancedProblems. */
  readonly problems = input<AdvancedProblems>({});
  /** A note under the context field (the Ollama context note). */
  readonly contextNote = input<string | undefined>(undefined);

  protected readonly texts = TEXTS;
  protected readonly hasProblem = computed(
    () => Object.keys(this.problems()).length > 0,
  );
  /** Whether the disclosure is open: the author's toggle, forced open only when a problem appears. */
  protected readonly open = signal(false);

  constructor() {
    // Only a change to "a problem exists" forces the disclosure open. A problem that stays, or one
    // that is typed through, leaves the author's toggle alone.
    effect(() => {
      if (this.hasProblem()) {
        this.open.set(true);
      }
    });
  }

  /** Follows the author's own toggle, so the open state is the one on screen. */
  protected onToggle(event: Event): void {
    this.open.set((event.target as HTMLDetailsElement).open);
  }

  // Each field's error state is its own problem, so the form field shows the message as its error.
  protected readonly matchers = {
    temperature: {
      isErrorState: () => this.problems().temperature !== undefined,
    },
    contextSize: {
      isErrorState: () => this.problems().contextSize !== undefined,
    },
    maxTokens: { isErrorState: () => this.problems().maxTokens !== undefined },
    timeout: { isErrorState: () => this.problems().timeout !== undefined },
    retries: { isErrorState: () => this.problems().retries !== undefined },
  };
}
