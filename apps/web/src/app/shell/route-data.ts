/** The device classes a route can require. */
export type DeviceClass = 'phone' | 'tablet' | 'desktop';

/**
 * A route's place in the frame: its label and Material icon, its order in the palette, and, for an
 * app-scope route, its position in the Studio setup menu.
 */
export interface ShellNav {
  label: string;
  icon: string;
  order: number;
  /** Position in the Studio setup menu. Only app-scope routes that set it are listed there. */
  setup?: number;
  /** The menu shows the assistant's readiness on this item ("Not connected yet"). */
  needsAssistant?: boolean;
}

/**
 * The `data` of a feature's route entry. An absent `minDeviceClass` means
 * `tablet`; the device-class gate that applies that default is SHL-05's.
 */
export interface ShellRouteData {
  scope: 'app' | 'project';
  minDeviceClass?: DeviceClass;
  nav?: ShellNav;
}
