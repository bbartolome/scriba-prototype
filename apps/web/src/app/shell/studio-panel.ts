import { A11yModule } from '@angular/cdk/a11y';
import { type ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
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
 * The Studio setup panel: the menu titled "Studio setup" and the theme toggle, in a connected overlay
 * with a backdrop and a focus trap. The studio menu renders it only while it is open (a deferred block),
 * so its code and the overlay styles load with the first open. Escape or a click outside emits `closed`.
 */
@Component({
  selector: 'app-studio-panel',
  imports: [
    A11yModule,
    OverlayModule,
    MatIcon,
    RouterLink,
    RouterLinkActive,
    ThemeToggle,
  ],
  styles: `
    .panel {
      box-sizing: border-box;
      display: grid;
      gap: 4px;
      width: min(320px, calc(100vw - 24px));
      /* A short window scrolls the panel rather than cutting off its last items. */
      max-height: calc(100dvh - 72px);
      overflow-y: auto;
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

    .item[aria-current='page'] {
      font-weight: 600;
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
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin()"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayHasBackdrop]="true"
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      (backdropClick)="closed.emit()"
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
                routerLinkActive
                [routerLinkActiveOptions]="{ exact: true }"
                ariaCurrentWhenActive="page"
                (click)="closed.emit()"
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
export class StudioPanel {
  private readonly places = inject(PlacesService);
  private readonly assistant = inject(AssistantReadiness);
  private readonly document = inject(DOCUMENT);

  /** Whether the menu shows. The deferred block stays loaded, so closing detaches the overlay here. */
  readonly open = input.required<boolean>();
  /** The gear, which the overlay is connected to. */
  readonly origin = input.required<ElementRef<HTMLElement>>();
  /** Emitted when the panel should close: Escape, a click outside, or a chosen item. */
  readonly closed = output<void>();

  protected readonly items = this.places.setup;
  protected readonly notConnected = computed(
    () => this.assistant.state() === 'not-connected',
  );
  protected readonly positions = POSITIONS;

  protected onOverlayKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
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
