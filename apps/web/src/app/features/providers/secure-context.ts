import { InjectionToken } from '@angular/core';

/**
 * Whether the page is a secure context (HTTPS, or localhost). The key field shows a note when it is
 * not, so a key is not typed over plain HTTP without a warning (SHL-27 decisions: insecure context).
 * A spec overrides the token; the default reads the browser's value.
 */
export const SECURE_CONTEXT = new InjectionToken<boolean>(
  'Whether the page is a secure context',
  {
    providedIn: 'root',
    factory: () =>
      typeof window !== 'undefined' && window.isSecureContext === true,
  },
);
