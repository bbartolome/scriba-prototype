import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  DestroyRef,
  ErrorHandler,
  inject,
  Injector,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  SecurityContext,
} from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideRouter } from '@angular/router';
import { provideMarkdown, SANITIZE } from 'ngx-markdown';
import { APP_ROUTES } from './app.routes';
import { EXTRA_PLACES, PublishedPlaces } from './shell/places';
import { PwaUpdate } from './shell/pwa-update';
import { SseClient } from './shell/sse-client';
import { SSE_CLIENT } from './shell/tokens';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(APP_ROUTES),
    provideHttpClient(),
    provideMarkdown({
      sanitize: { provide: SANITIZE, useValue: SecurityContext.HTML },
    }),
    { provide: SSE_CLIENT, useClass: SseClient },
    // The palette's extra places are the ones the features publish (the Studio's chapters).
    { provide: EXTRA_PLACES, useFactory: () => inject(PublishedPlaces).places },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    provideAppInitializer(() => {
      inject(SSE_CLIENT).start();
    }),
    provideAppInitializer(() => {
      inject(PwaUpdate).start();
    }),
    provideAppInitializer(() => {
      // The Studio's state publishes the open book's chapters to the palette. It loads from its own chunk,
      // after boot, so the Studio's code is not in the initial bundle. The chunk can arrive after the
      // injector is destroyed (a test tears the app down), and then there is nothing to start.
      const injector = inject(Injector);
      const errors = inject(ErrorHandler);
      let destroyed = false;
      inject(DestroyRef).onDestroy(() => (destroyed = true));
      import('./features/studio/studio-boot')
        .then((feature) => {
          if (!destroyed) feature.startStudio(injector);
        })
        .catch((error: unknown) => errors.handleError(error));
    }),
  ],
};
