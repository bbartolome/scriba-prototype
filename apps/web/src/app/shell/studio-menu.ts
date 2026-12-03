import { A11yModule } from '@angular/cdk/a11y';
import { type ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AssistantReadiness } from './assistant-readiness';
import { PlacesService } from './places';
import { ThemeToggle } from './theme-toggle';

/** The menu sits under the gear and opens downwards, or upwards when there is no room below. */
const POSITIONS: ConnectedPosition[] = [
  {
    originX: 'start',
    originY: 'bottom',
    overlayX: 'start',
    overlayY: 'top',
    offsetY: 8,
  },
  {
    originX: 'start',
    originY: 'top',
    overlayX: 'start',
    overlayY: 'bottom',
    offsetY: -8,
  },
];

/**
 * The Studio setup gear. It opens the menu titled "Studio setup": the setup places (from the route
 * table's `nav.setup`) and the theme toggle. The menu traps focus while open. Escape or a click
 * outside closes it, and focus returns to the gear. The gear shows a dot, with a text description for
 * screen readers, while the assistant is not connected.
 */
@Component({
  selector: 'app-studio-menu',
  imports: [A11yModule, OverlayModule, MatIcon, RouterLink, ThemeToggle],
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

    .panel {
      box-sizing: border-box;
      display: grid;
      gap: 4px;
      width: min(320px, calc(100vw - 24px));
      padding: 12px 8px 8px;
      border-radius: 16px;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface);
      box-shadow: 0 12px 32px rgb(0 0 0 / 0.25);
    }

    .title {
      margin: 0 12px 4px;
      font-size: 14px;
      font-weight: 600;
      color: var(--mat-sys-on-surface-variant);
    }

    .menu {
      display: grid;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      color: inherit;
      text-decoration: none;
    }

    .item:hover,
    .item:focus-visible {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      outline: none;
    }

    .label {
      flex: 1 1 auto;
      min-width: 0;
    }

    .note {
      flex-basis: 100%;
      padding-left: 36px;
      font-size: 12px;
      color: var(--mat-sys-error);
    }

    .theme {
      margin-top: 6px;
      padding: 10px 12px 4px;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
  `,
  template: `
    <button
      #trigger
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
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="trigger"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayHasBackdrop]="true"
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      (backdropClick)="close()"
      (overlayKeydown)="onOverlayKeydown($event)"
    >
      <div class="panel" cdkTrapFocus cdkTrapFocusAutoCapture>
        <h2 id="studio-setup-title" class="title">Studio setup</h2>
        <ul
          role="menu"
          aria-labelledby="studio-setup-title"
          class="menu"
          (keydown)="onMenuKeydown($event)"
        >
          @for (item of items(); track item.href) {
            <li role="none">
              <a
                role="menuitem"
                class="item"
                [routerLink]="item.href"
                (click)="close()"
              >
                <mat-icon aria-hidden="true">{{ item.icon }}</mat-icon>
                <span class="label">{{ item.label }}</span>
                @if (item.needsAssistant && notConnected()) {
                  <span class="note">Not connected yet</span>
                }
              </a>
            </li>
          }
        </ul>
        <div class="theme">
          <app-theme-toggle />
        </div>
      </div>
    </ng-template>
  `,
})
export class StudioMenu {
  private readonly places = inject(PlacesService);
  private readonly assistant = inject(AssistantReadiness);
  private readonly document = inject(DOCUMENT);

  protected readonly trigger =
    viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  protected readonly open = signal(false);
  protected readonly items = this.places.setup;
  protected readonly notConnected = computed(
    () => this.assistant.state() === 'not-connected',
  );
  protected readonly positions = POSITIONS;

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.open.set(true);
    }
  }

  /** Closes the menu and returns focus to the gear, from where the menu was opened. */
  protected close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  protected onOverlayKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
  }

  /** Arrow keys, Home and End move focus among the menu items, and the ends do not wrap. */
  protected onMenuKeydown(event: KeyboardEvent): void {
    const menu = event.currentTarget as HTMLElement;
    const entries = Array.from(
      menu.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    const current = entries.indexOf(this.document.activeElement as HTMLElement);
    let next: number | undefined;
    switch (event.key) {
      case 'ArrowDown':
        next = Math.min(current + 1, entries.length - 1);
        break;
      case 'ArrowUp':
        next = Math.max(current - 1, 0);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = entries.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    entries[next]?.focus();
  }
}
