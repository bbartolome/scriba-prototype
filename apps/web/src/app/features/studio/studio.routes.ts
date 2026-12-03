import { Routes } from '@angular/router';

// The studio feature's entry file. Other code imports only from here (ESLint boundaries). Each page loads
// lazily from its own file, so the app's routes reach the page code only when the page is opened.

// `homeRoutes` is the project's Home (`/projects/:projectId/home`): what to do next.
export const homeRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./home-page').then((feature) => feature.HomePage),
  },
];

// `writingRoutes` is the writing view (`/projects/:projectId/write`, with an optional `?path=`).
export const writingRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./writing-page').then((feature) => feature.WritingPage),
  },
];
