import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { filterPlaces, PlacesService, type Place } from './places';

/** The id of an option in the palette's listbox, by its index. */
function optionId(index: number): string {
  return `go-anywhere-option-${index}`;
}

/**
 * The "Go anywhere" palette, opened in a dialog by the frame. A search field filters the places the
 * device can show, and a listbox lists them (combobox and listbox pattern). Arrow keys move through
 * the list, Enter goes to the active place, and Escape closes the dialog (MatDialog). On a touch
 * screen the field does not take focus when the palette opens, so the keyboard stays shut.
 */
@Component({
  selector: 'app-go-anywhere',
  imports: [MatIcon],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px;
      box-sizing: border-box;
    }

    .field {
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      padding: 12px;
      border: 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      background: transparent;
      color: inherit;
      /* 16px or more, so a phone does not zoom in when the field takes focus. */
      font: inherit;
      font-size: 16px;
    }

    .field:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: -2px;
    }

    .list {
      display: grid;
      gap: 2px;
      margin: 0;
      padding: 0;
      max-height: 60vh;
      overflow-y: auto;
      list-style: none;
    }

    .option {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 8px;
      cursor: pointer;
    }

    .option[aria-selected='true'] {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }

    .option span {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .empty {
      margin: 0;
      padding: 12px;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  template: `
    <input
      #field
      class="field"
      type="text"
      role="combobox"
      aria-label="Go anywhere"
      placeholder="Where to?"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      aria-autocomplete="list"
      aria-controls="go-anywhere-list"
      [attr.aria-expanded]="matches().length > 0"
      [attr.aria-activedescendant]="
        matches().length > 0 ? optionId(active()) : null
      "
      [value]="query()"
      (input)="onInput($event)"
      (keydown)="onKeydown($event)"
    />
    @if (matches().length > 0) {
      <ul id="go-anywhere-list" class="list" role="listbox" aria-label="Places">
        @for (place of matches(); track $index; let i = $index) {
          <li
            role="option"
            class="option"
            [id]="optionId(i)"
            [attr.aria-selected]="i === active()"
            (click)="go(place)"
            (mouseenter)="active.set(i)"
          >
            <mat-icon aria-hidden="true">{{ place.icon }}</mat-icon>
            <span>{{ place.label }}</span>
          </li>
        }
      </ul>
    } @else {
      <p class="empty" role="status">Nothing matches.</p>
    }
  `,
})
export class GoAnywhere {
  private readonly places = inject(PlacesService);
  private readonly router = inject(Router);
  private readonly ref = inject<MatDialogRef<GoAnywhere>>(MatDialogRef);
  private readonly document = inject(DOCUMENT);
  private readonly field =
    viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly query = signal('');
  protected readonly active = signal(0);
  protected readonly matches = computed<Place[]>(() =>
    filterPlaces(this.places.all(), this.query()),
  );

  protected readonly optionId = optionId;

  constructor() {
    afterNextRender(() => {
      if (!this.isCoarsePointer()) this.field().nativeElement.focus();
    });
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.active.set(0);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const count = this.matches().length;
      if (count === 0) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.active.update((index) => (index + step + count) % count);
    } else if (event.key === 'Enter') {
      const place = this.matches()[this.active()];
      if (place === undefined) return;
      event.preventDefault();
      this.go(place);
    }
  }

  /** Goes to a place and closes the palette. */
  protected go(place: Place): void {
    this.ref.close();
    void this.router.navigateByUrl(place.href);
  }

  private isCoarsePointer(): boolean {
    const view = this.document.defaultView;
    return (
      view !== null &&
      typeof view.matchMedia === 'function' &&
      view.matchMedia('(pointer: coarse)').matches
    );
  }
}
