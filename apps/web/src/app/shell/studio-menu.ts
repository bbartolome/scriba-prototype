import {
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIcon } from '@angular/material/icon';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AssistantReadiness } from './assistant-readiness';
import { StudioPanel } from './studio-panel';

/**
 * The Studio setup gear. It opens the menu titled "Studio setup" (the panel, loaded on the first open):
 * the setup places and the theme toggle. The menu traps focus while open. Escape or a click outside
 * closes it, and focus returns to the gear. Navigating away closes it too. The gear shows a dot, with
 * a text description for screen readers, while the assistant is not connected.
 */
@Component({
  selector: 'app-studio-menu',
  imports: [MatIcon, StudioPanel],
  styles: `
    :host {
      display: contents;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    .gear {
      position: relative;
      display: grid;
      place-items: center;
      flex: none;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .gear:hover,
    .gear[aria-expanded='true'] {
      background: var(--mat-sys-surface-container-highest);
    }

    .gear:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }

    .dot {
      position: absolute;
      top: 8px;
      right: 8px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--mat-sys-error);
      box-shadow: 0 0 0 2px var(--mat-sys-surface-container);
    }
  `,
  template: `
    <button
      #gearButton
      type="button"
      class="gear"
      aria-label="Studio setup"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-describedby]="notConnected() ? 'studio-setup-status' : null"
      (click)="toggle()"
    >
      <mat-icon aria-hidden="true">settings</mat-icon>
      @if (notConnected()) {
        <span class="dot" aria-hidden="true"></span>
      }
    </button>
    @if (notConnected()) {
      <span id="studio-setup-status" class="visually-hidden"
        >AI assistant not connected yet</span
      >
    }
    @defer (when open(); prefetch on idle) {
      <app-studio-panel [open]="open()" [origin]="gear()" (closed)="close()" />
    }
  `,
})
export class StudioMenu {
  private readonly assistant = inject(AssistantReadiness);
  private readonly router = inject(Router);

  /** The gear. Its template reference is named differently, so the template reads this signal. */
  protected readonly gear =
    viewChild.required<ElementRef<HTMLButtonElement>>('gearButton');
  protected readonly open = signal(false);
  protected readonly notConnected = computed(
    () => this.assistant.state() === 'not-connected',
  );

  constructor() {
    // A navigation leaves the page the menu was about, so the menu closes without taking focus back.
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.open.set(false));
  }

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.open.set(true);
      // The assistant may have connected since the last read, so the menu reads it again.
      this.assistant.refresh();
    }
  }

  /** Closes the menu and returns focus to the gear, from where the menu was opened. */
  close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.gear().nativeElement.focus();
  }
}
