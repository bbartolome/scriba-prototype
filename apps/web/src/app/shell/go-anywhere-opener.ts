import type { Injector } from '@angular/core';
import { MatDialog, type MatDialogRef } from '@angular/material/dialog';
import { GoAnywhere } from './go-anywhere';

/**
 * Opens the Go anywhere palette in a dialog. The frame loads this module on the first use, so the
 * palette's code and the Material dialog code stay out of the first bundle.
 */
export function openPalette(injector: Injector): MatDialogRef<GoAnywhere> {
  return injector.get(MatDialog).open(GoAnywhere, {
    autoFocus: false,
    restoreFocus: true,
    ariaLabel: 'Go anywhere',
    width: 'min(560px, calc(100vw - 24px))',
    maxWidth: 'calc(100vw - 24px)',
    position: { top: '72px' },
  });
}
