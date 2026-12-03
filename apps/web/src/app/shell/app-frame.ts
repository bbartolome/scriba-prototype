import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import type { MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { ActiveBook } from './active-book';
import { ConnectionStatus } from './connection-status';
import { DeviceClassService } from './device-class';
import type { GoAnywhere } from './go-anywhere';
import { PlacesService, type Place } from './places';
import { StudioMenu } from './studio-menu';

/**
 * Where the home button goes: the active book's Home page (SHL-26), or the landing page `/` while no
 * book is active or its id is not known yet. It is the only place that names the home targets.
 */
export function homeHrefOf(activeId: string | null | undefined): string {
  return activeId === null || activeId === undefined
    ? '/'
    : `/projects/${encodeURIComponent(activeId)}/home`;
}

/** The name shown in the home button when no project is active or its title is not known. */
const FALLBACK_TITLE = 'Scriba';

/**
 * True when the event target is a field or an editable area, where the shortcuts must not act. The
 * editors use CodeMirror, whose content is `contenteditable`.
 */
function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
    ) !== null
  );
}

/**
 * The top bar on every screen: the Studio setup gear, the home button with the book's title, the
 * "Go anywhere" palette trigger and the connection indicator. It also owns the keyboard: Ctrl+K or
 * Cmd+K opens the palette, and Alt+[ and Alt+] go to the previous and next route place, wrapping at
 * both ends. Focus moves to the page after a shortcut.
 */
@Component({
  selector: 'app-frame',
  imports: [ConnectionStatus, MatIcon, RouterLink, StudioMenu],
  host: { '(document:keydown)': 'onKeydown($event)' },
  styles: `
    :host {
      position: sticky;
      top: 0;
      z-index: 10;
      display: block;
    }

    .bar {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 56px;
      padding: 6px 12px;
      min-width: 0;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }

    .home {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      gap: 6px;
      min-width: 0;
      padding: 6px 8px;
      border-radius: 999px;
      color: inherit;
      font-size: 18px;
      font-weight: 600;
      text-decoration: none;
    }

    .home:hover {
      background: var(--mat-sys-surface-container-highest);
    }

    .home:focus-visible,
    .go:focus-visible,
    .search:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }

    .home mat-icon {
      flex: none;
    }

    .book {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .go {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      background: transparent;
      color: var(--mat-sys-on-surface-variant);
      font: inherit;
      font-size: 14px;
      white-space: nowrap;
      cursor: pointer;
    }

    .go:hover {
      background: var(--mat-sys-surface-container-highest);
    }

    .search {
      display: grid;
      flex: none;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .search:hover {
      background: var(--mat-sys-surface-container-highest);
    }
  `,
  template: `
    <header class="bar">
      <app-studio-menu />
      <a class="home" [routerLink]="home()">
        <mat-icon aria-hidden="true">home</mat-icon>
        <span class="book">{{ title() }}</span>
      </a>
      @if (phone()) {
        <button
          type="button"
          class="search"
          aria-label="Go anywhere"
          aria-keyshortcuts="Control+K Meta+K"
          (click)="openGoAnywhere()"
        >
          <mat-icon aria-hidden="true">search</mat-icon>
        </button>
      } @else {
        <button
          type="button"
          class="go"
          aria-keyshortcuts="Control+K Meta+K"
          (click)="openGoAnywhere()"
        >
          <mat-icon aria-hidden="true">search</mat-icon>
          <span>Go anywhere… (Ctrl+K)</span>
        </button>
      }
      <app-connection-status />
    </header>
  `,
})
export class AppFrame {
  private readonly devices = inject(DeviceClassService);
  private readonly injector = inject(Injector);
  private readonly places = inject(PlacesService);
  private readonly studio = viewChild.required(StudioMenu);
  private readonly router = inject(Router);
  private readonly book = inject(ActiveBook);
  private readonly document = inject(DOCUMENT);

  /** The home link's target: the active book's Home, or the landing page. */
  protected readonly home = computed(() => homeHrefOf(this.book.activeId()));
  protected readonly phone = computed(
    () => this.devices.deviceClass() === 'phone',
  );
  protected readonly title = computed(
    () => this.book.title() ?? FALLBACK_TITLE,
  );

  /** The open palette, while one is open. */
  private palette: MatDialogRef<GoAnywhere> | undefined;
  /** True while the palette's code loads, so a second press does not open a second palette. */
  private opening = false;

  /**
   * Opens the palette, unless it is open or still opening. The studio menu closes first, so focus is back
   * on the gear for the palette to restore when it closes. The palette's code loads on this first use.
   */
  protected async openGoAnywhere(): Promise<void> {
    if (this.palette !== undefined || this.opening) return;
    this.opening = true;
    try {
      this.studio().close();
      const { openPalette } = await import('./go-anywhere-opener');
      const ref = openPalette(this.injector);
      this.palette = ref;
      ref.afterClosed().subscribe(() => {
        this.palette = undefined;
      });
    } finally {
      this.opening = false;
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    // A key that a field or an editor already used is not a shortcut. CodeMirror's Ctrl+K deletes to the
    // end of the line and calls preventDefault, so the palette must not open as well.
    if (event.defaultPrevented) return;
    if (
      event.key.toLowerCase() === 'k' &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey
    ) {
      event.preventDefault();
      void this.openGoAnywhere();
      return;
    }
    this.placeShortcut(event);
  }

  /**
   * Alt+[ opens the previous route place and Alt+] the next, wrapping at both ends. It needs Alt and no
   * other modifier, matches the key by `event.code` (so Option+[ works on a Mac), and does nothing while
   * the event comes from a field or an editor.
   */
  private placeShortcut(event: KeyboardEvent): void {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const step =
      event.code === 'BracketLeft' ? -1 : event.code === 'BracketRight' ? 1 : 0;
    if (step === 0 || isEditable(event.target)) return;
    const places: readonly Place[] = this.places.routed();
    if (places.length === 0) return;

    const path = this.router.url.split(/[?#]/)[0] ?? '';
    const current = places.findIndex((place) => place.href === path);
    let target: number;
    if (current === -1) {
      target = step > 0 ? 0 : places.length - 1;
    } else {
      target = (current + step + places.length) % places.length;
    }
    const place = places[target];
    if (place === undefined) return;

    event.preventDefault();
    void this.router.navigateByUrl(place.href).then(() => {
      this.document.querySelector<HTMLElement>('main')?.focus();
    });
  }
}
