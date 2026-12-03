import type { Injector } from '@angular/core';
import { BookState } from './book-state';

/**
 * Starts the Studio's background state. The app initializer calls it from a dynamic import, so the chunk
 * loads after boot and the Studio's code stays out of the initial bundle. Creating the state is enough: it
 * publishes the open book's chapters to the Go anywhere palette (EXTRA_PLACES).
 */
export function startStudio(injector: Injector): void {
  injector.get(BookState);
}
