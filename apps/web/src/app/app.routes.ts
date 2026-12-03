import { Routes } from '@angular/router';
import { activeProjectGuard } from './shell/active-project-guard';
import { withDeviceGate } from './shell/device-class';
import { NotFoundPage } from './shell/not-found';
import type { ShellRouteData } from './shell/route-data';

/**
 * Project-scoped routes. Features append their entries here, under
 * `projects/:projectId/`. Each entry loads only its own export. A project with no
 * child path (a switch or a bare link) opens its Home.
 */
export const PROJECT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'home',
  },
  {
    path: 'home',
    pathMatch: 'full',
    data: {
      scope: 'project',
      minDeviceClass: 'phone',
      nav: { label: 'Home: what to do next', icon: 'home', order: 5 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/studio/studio.routes').then(
        (feature) => feature.homeRoutes,
      ),
  },
  {
    path: 'write',
    pathMatch: 'full',
    data: {
      scope: 'project',
      minDeviceClass: 'phone',
      nav: { label: 'Read my chapters', icon: 'menu_book', order: 6 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/studio/studio.routes').then(
        (feature) => feature.writingRoutes,
      ),
  },
  {
    path: 'chat',
    pathMatch: 'full',
    data: {
      scope: 'project',
      minDeviceClass: 'phone',
      nav: { label: 'Ask the assistant', icon: 'forum', order: 10 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/agent-loop/agent-loop.routes').then(
        (feature) => feature.chatRoutes,
      ),
  },
  {
    path: 'files',
    pathMatch: 'full',
    data: {
      scope: 'project',
      minDeviceClass: 'phone',
      nav: { label: 'Edit pages and notes', icon: 'edit', order: 30 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/project-store/project-store.routes').then(
        (feature) => feature.filesRoutes,
      ),
  },
  {
    path: 'review',
    pathMatch: 'full',
    data: {
      scope: 'project',
      minDeviceClass: 'phone',
      nav: { label: 'Review suggestions', icon: 'rate_review', order: 20 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/project-store/project-store.routes').then(
        (feature) => feature.reviewRoutes,
      ),
  },
  {
    path: 'graphs',
    data: {
      scope: 'project',
      minDeviceClass: 'phone',
      nav: { label: 'Story maps', icon: 'account_tree', order: 50 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/graph-runner/graph-runner.routes').then(
        (feature) => feature.graphsRoutes,
      ),
  },
  {
    path: 'manuscript',
    pathMatch: 'full',
    data: {
      scope: 'project',
      minDeviceClass: 'phone',
      nav: {
        label: 'Arrange and export the book',
        icon: 'download',
        order: 40,
      },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/compile-export/compile-export.routes').then(
        (feature) => feature.manuscriptRoutes,
      ),
  },
];

/**
 * The root route table. App-level feature entries go above the `**` entry;
 * each owned path uses `pathMatch: 'full'` unless it has a child route.
 */
export const APP_ROUTES: Routes = withDeviceGate([
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./shell/landing').then((feature) => feature.LandingPage),
  },
  {
    path: 'projects/:projectId/switch',
    pathMatch: 'full',
    loadComponent: () =>
      import('./shell/switch-project').then(
        (feature) => feature.SwitchProjectPage,
      ),
  },
  {
    path: 'projects/:projectId',
    canActivate: [activeProjectGuard],
    children: [...PROJECT_ROUTES, { path: '**', component: NotFoundPage }],
  },
  // The developer page. It has no nav entry, so it is in neither the Studio setup menu nor the palette.
  {
    path: 'core-gate',
    pathMatch: 'full',
    data: {
      scope: 'app',
      minDeviceClass: 'phone',
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./shell/core-gate/core-gate.routes').then(
        (feature) => feature.coreGateRoutes,
      ),
  },
  {
    path: 'setup',
    pathMatch: 'full',
    data: {
      scope: 'app',
      minDeviceClass: 'phone',
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/setup-auth/setup-auth.routes').then(
        (feature) => feature.setupRoutes,
      ),
  },
  {
    path: 'settings',
    pathMatch: 'full',
    data: {
      scope: 'app',
      minDeviceClass: 'phone',
      nav: { label: 'Settings', icon: 'settings', order: 90, setup: 4 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/setup-auth/setup-auth.routes').then(
        (feature) => feature.settingsRoutes,
      ),
  },
  {
    path: 'projects',
    pathMatch: 'full',
    data: {
      scope: 'app',
      minDeviceClass: 'phone',
      nav: { label: 'Your books', icon: 'auto_stories', order: 60, setup: 3 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/project-store/project-store.routes').then(
        (feature) => feature.projectsRoutes,
      ),
  },
  {
    path: 'tools',
    pathMatch: 'full',
    data: {
      scope: 'app',
      minDeviceClass: 'phone',
      nav: { label: 'Writing tools', icon: 'build', order: 70, setup: 2 },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/tool-registry/tool-registry.routes').then(
        (feature) => feature.toolsRoutes,
      ),
  },
  {
    path: 'providers',
    pathMatch: 'full',
    data: {
      scope: 'app',
      minDeviceClass: 'phone',
      nav: {
        label: 'AI models',
        icon: 'smart_toy',
        order: 80,
        setup: 1,
        needsAssistant: true,
      },
    } satisfies ShellRouteData,
    loadChildren: () =>
      import('./features/providers/providers.routes').then(
        (feature) => feature.providersRoutes,
      ),
  },
  {
    path: 'about',
    pathMatch: 'full',
    data: {
      scope: 'app',
      minDeviceClass: 'phone',
      nav: { label: 'About and shortcuts', icon: 'info', order: 100, setup: 5 },
    } satisfies ShellRouteData,
    loadComponent: () =>
      import('./shell/about-page').then((feature) => feature.AboutPage),
  },
  { path: '**', component: NotFoundPage },
]);
