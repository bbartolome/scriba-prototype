import {
  computed,
  inject,
  Injectable,
  InjectionToken,
  signal,
  type Signal,
} from '@angular/core';
import { type Route, Router, type Routes } from '@angular/router';
import { ActiveBook } from './active-book';
import { DeviceClassService, isAtLeast } from './device-class';
import { ActiveProjectSignal } from './project-scope';
import type { DeviceClass, ShellRouteData } from './route-data';

/** The path of the project-scoped entries. Their children are the project places. */
const PROJECT_PATH = 'projects/:projectId';

/** A place the user can go to: a label, a Material icon, a URL and the class a device needs to show it. */
export interface Place {
  readonly label: string;
  readonly href: string;
  readonly icon: string;
  readonly min: DeviceClass;
}

/** A place in the Studio setup menu, with its position in that menu and whether it shows the assistant. */
export interface SetupItem extends Place {
  readonly position: number;
  readonly needsAssistant: boolean;
}

/**
 * The places a feature publishes for the palette. The composition root provides EXTRA_PLACES from this
 * holder, so the Shell reads a feature's places without importing the feature. A feature that loads
 * later (lazily, from the composition root) publishes its places here, and the palette follows them.
 */
@Injectable({ providedIn: 'root' })
export class PublishedPlaces {
  private readonly published = signal<readonly Place[]>([]);

  /** The places published now. */
  readonly places = this.published.asReadonly();

  /** Replaces the published places. */
  publish(places: readonly Place[]): void {
    this.published.set(places);
  }
}

/**
 * Extra places a later unit adds to the palette, as a signal. A feature that has entries of its own
 * (for example, one per chapter) provides a signal of them here, from the composition root, so the
 * Shell never imports the feature. The default is no extra places.
 */
export const EXTRA_PLACES = new InjectionToken<Signal<readonly Place[]>>(
  'EXTRA_PLACES',
  {
    providedIn: 'root',
    factory: () => signal<readonly Place[]>([]).asReadonly(),
  },
);

function dataOf(route: Route): Partial<ShellRouteData> | undefined {
  return route.data as Partial<ShellRouteData> | undefined;
}

function placeOf(route: Route, href: string): Place | undefined {
  const data = dataOf(route);
  if (!data?.nav) return undefined;
  return {
    label: data.nav.label,
    href,
    icon: data.nav.icon,
    min: data.minDeviceClass ?? 'tablet',
  };
}

/**
 * The route places of the route table, in palette order. App-scope entries always count. The
 * children of the project entry count only when a project id is known.
 */
export function routePlaces(
  routes: Routes,
  projectId: string | undefined,
): Array<Place & { order: number }> {
  const places: Array<Place & { order: number }> = [];
  for (const route of routes) {
    if (route.path === PROJECT_PATH) {
      if (projectId === undefined) continue;
      for (const child of route.children ?? []) {
        const place = placeOf(
          child,
          `/projects/${projectId}/${child.path ?? ''}`,
        );
        const order = dataOf(child)?.nav?.order;
        if (place && order !== undefined) places.push({ ...place, order });
      }
      continue;
    }
    if (dataOf(route)?.scope === 'app' && route.path !== undefined) {
      const place = placeOf(route, `/${route.path}`);
      const order = dataOf(route)?.nav?.order;
      if (place && order !== undefined) places.push({ ...place, order });
    }
  }
  return places.sort((a, b) => a.order - b.order);
}

/** The app-scope routes that the Studio setup menu lists, in menu order. */
export function setupItems(routes: Routes): SetupItem[] {
  const items: SetupItem[] = [];
  for (const route of routes) {
    const data = dataOf(route);
    const position = data?.nav?.setup;
    if (
      data?.scope !== 'app' ||
      position === undefined ||
      route.path === undefined
    ) {
      continue;
    }
    const place = placeOf(route, `/${route.path}`);
    if (place) {
      items.push({
        ...place,
        position,
        needsAssistant: data.nav?.needsAssistant === true,
      });
    }
  }
  return items.sort((a, b) => a.position - b.position);
}

/**
 * The places whose label holds every word of the query, ignoring case. An empty query, or one with
 * only spaces, matches every place.
 */
export function filterPlaces<T extends Place>(
  places: readonly T[],
  query: string,
): T[] {
  const words = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');
  if (words.length === 0) return [...places];
  return places.filter((place) => {
    const label = place.label.toLowerCase();
    return words.every((word) => label.includes(word));
  });
}

/**
 * The places of this device, computed from the route table. The project the places belong to is the
 * open project, or the server's active one when the URL names none. Read by the Go anywhere palette,
 * the Alt+[ and Alt+] shortcuts and the Studio setup menu, so they agree.
 */
@Injectable({ providedIn: 'root' })
export class PlacesService {
  private readonly router = inject(Router);
  private readonly devices = inject(DeviceClassService);
  private readonly openProject = inject(ActiveProjectSignal).projectId;
  private readonly activeBook = inject(ActiveBook);
  private readonly extra = inject(EXTRA_PLACES);
  // The route table does not change while the app runs, so it is read once.
  private readonly routes = this.router.config;

  /** The project id the project places use: the open one, else the server's active one. */
  readonly projectId = computed<string | undefined>(
    () => this.openProject() ?? this.activeBook.activeId() ?? undefined,
  );

  /** The route places this device can show, in order. The Alt+[ and Alt+] shortcuts move through these. */
  readonly routed = computed<Place[]>(() => {
    const device = this.devices.deviceClass();
    return routePlaces(this.routes, this.projectId()).filter((place) =>
      isAtLeast(device, place.min),
    );
  });

  /** Every place the palette offers on this device: the route places, then the extra places. */
  readonly all = computed<Place[]>(() => {
    const device = this.devices.deviceClass();
    return [...this.routed(), ...this.extra()].filter((place) =>
      isAtLeast(device, place.min),
    );
  });

  /** The Studio setup menu's items on this device. */
  readonly setup = computed<SetupItem[]>(() => {
    const device = this.devices.deviceClass();
    return setupItems(this.routes).filter((item) =>
      isAtLeast(device, item.min),
    );
  });
}
