import type { Injector } from '@angular/core';
import { BookState } from './book-state';

/**
 * Starts the Studio's background state. The composition root calls it after the first render, from a
 * dynamic import, so the Studio's code stays out of the initial bundle. Creating the state is enough: it
 * publishes the open book's chapters to the Go anywhere palette (EXTRA_PLACES).
 */
export function startStudio(injector: Injector): void {
  injector.get(BookState);
}
