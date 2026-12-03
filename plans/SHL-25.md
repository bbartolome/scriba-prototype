---
id: SHL-25
status: done
---
# SHL-25 plan — one shell frame: top bar, Studio setup menu, Go anywhere

Unit: `units/SHL-25-shell-frame.md`. Module: `modules/shell.md` ("The frame (SHL-25)" and the route table's Nav column). Branch `unit/SHL-25`, worktree `scriba-prototype-wt/shl-25`.

## 1. Decisions

The unit's Decisions section holds the settled design. This plan records what was decided while building it, and where.

- **D1 One frame, in the root App.** `app-frame` is rendered by `App` above `<main>` and the router outlet, so every route, device class and setup state shows the same top bar. `app-nav` (bottom, rail and side forms), its spec, and `features/project-store/active-project-nav.ts` with its spec are deleted. The nav content slot went with them; the book title moved to the home link.
- **D2 The menu is an overlay, not a sidebar.** The Studio setup menu is a CDK connected overlay (`studio-menu.ts`) with a backdrop, `cdkTrapFocus` and `role="menu"`. The gear is the trigger. Escape and a backdrop click close it, and focus returns to the gear. Arrow keys, Home and End move between items and do not wrap. The theme toggle is in the menu (`app-theme-toggle`, unchanged); the preferences step of setup still embeds the same component.
- **D3 Menu items come from route data.** A new `setup` position on `ShellNav` (`route-data.ts`) orders the items: AI models 1, Writing tools 2, Your books 3, Settings 4, About and shortcuts 5. A `needsAssistant` flag marks AI models, which is the only item whose text changes with readiness.
- **D4 Readiness claims only what it reads.** `assistant-readiness.ts` reads `GET /api/providers/effective-model` with no project id: at start, on each `NavigationEnd`, and on each reconcile tick. `PROVIDER_NOT_CONFIGURED` is not connected; a success is connected; any other error, or no answer yet, is unknown and shows no dot. While a read is in flight the last settled answer is kept, so the dot does not flicker. Reads go through `API_CLIENT`.
- **D5 Shell-local copies, checked against the contract.** The shell does not import `features/providers` or `features/project-store`, as the boundaries lint requires. `providers-copies.ts` and `project-store-copies.ts` hold the paths, the error code and the response shapes. `providers-copies.spec.ts` checks them against `@bbartolome/scriba-contracts/providers` (the route, the schema and the error code), so a contract change fails a test, not a user. The project-store copies have no such spec yet; the frame's title tests (F3 to F6) read them through the fake API client.
- **D6 Title from the project list.** `active-book.ts` reads the active project, then the project list, through `API_CLIENT`. It re-reads on `project-switched` and on each reconcile tick. A book with no title shows its id; a failed read shows the fallback "Scriba" and does not keep a stale title (F6).
- **D7 Home link target in one place.** `HOME_HREF` in `app-frame.ts` is `/`. Nothing else writes the target.
- **D8 Places from the route table, shared three ways.** `places.ts` derives `routePlaces` from the app and project route data, with `projectId` taken from the open book (`openProject ?? activeBook.activeId`). The palette, the Alt+[ / Alt+] shortcuts and the menu all read `PlacesService`, so a route's device gate applies to all three.
- **D9 Extension point.** `EXTRA_PLACES` is `InjectionToken<Signal<readonly Place[]>>`, provided empty in root. A feature provides its signal from the composition root; the palette follows it while open. Tested with fake signals (G9, G13, G14). No feature provides one yet.
- **D10 Core gate.** `/core-gate` keeps its route, because the editor's developer page and three e2e specs use its URL. It has no nav data, so it is in neither the menu nor the palette, and Alt+[ and Alt+] skip it (from the Core gate page, Alt+[ goes to the last place and Alt+] to the first). The developer page is reached by URL only, and the unit says so. Several e2e specs open the editor on this URL (shell-polish, shell-a11y, shell-phone, touch-editor, phone-toolbar), so the URL has to stay.
- **D11 About has its own route.** `/about` (scope app, phone) renders `AboutPage`, which wraps the existing `AboutPanel`. It is the About and shortcuts item in the menu and in the palette. The panel documents Ctrl+K (Cmd+K on a Mac) and Alt+[ and Alt+].
- **D12 Palette details.** A `MatDialog` (`autoFocus: false`, `restoreFocus: true`, label "Go anywhere", width capped at `calc(100vw - 24px)`). The field is a combobox with `aria-activedescendant`; the list is a listbox. Ctrl+K and Cmd+K open it and call `preventDefault`; a second press while it is open does nothing; Ctrl+Shift+K does not open it. A coarse pointer does not focus the field. The field is 16 px so iOS does not zoom.
- **D13 Alt shortcuts.** They match `event.code`, so Option+[ works on a Mac. They do nothing with another modifier, and do nothing from an input, textarea, select or contenteditable area. A route that is not in the list steps to the first place (Alt+]) or the last (Alt+[).
- **D14 Connection indicator stays.** It stays in the top bar with its text label, so the state is visible on every screen; the banner and its tests are unchanged.
- **D15 Test seam.** Unit behaviour is tested through rendered routes with the shell doubles (`renderFrame` in `testing/frame-harness.ts`), as the module's testing principles say. Layout, focus-after-animation and axe are tested in Playwright.
- **D16 e2e port.** `SCRIBA_E2E_PORT` moves the port the e2e API listens on, and the harness passes it on as `SCRIBA_PORT`, which sets the accepted origins and the setup URL. `apps/api/src/main.ts` reads it (validated; a bad value is a `BootError`). The deploy files still map 8080, so the container is unchanged. The origin constants in the specs come from `e2e/harness/origin.ts`, and the frame helpers from `e2e/harness/frame.ts`.
- **D17 Styling.** Colours are `var(--mat-sys-*)`. The CDK overlay stylesheet is imported in `styles.css`, which the menu and palette need for their backdrop and positioning.

## 2. Spec changes

Every unit or e2e spec that encoded the old navigation, what changed, and why. Tests that were not listed here are unchanged.

### Removed
- `apps/web/src/app/shell/app-nav.spec.ts` (N1 to N11). Its intent moved to `app-frame.spec.ts` (F1, F2), `studio-menu.spec.ts` (M1 to M12) and `go-anywhere.spec.ts`. Removed with `app-nav.ts`.
- `apps/web/src/app/features/project-store/active-project-nav.spec.ts` (K2a to K2g). The nav slot it tested is gone; the title it checked is now the home link (F3 to F6 in `app-frame.spec.ts`).
- Also removed with `active-project-nav.ts`: the `activeLabel` computed in `projects-state.ts`, which only the nav read, and the `ActiveProjectNav` re-export in `project-store.routes.ts`. No spec referred to either.

### New
- `apps/web/src/app/shell/app-frame.spec.ts` (F1 to F12, F4b): the top bar on each device class, the home link and its title, Alt+[ and Alt+] (including the input guard and the modifier guard), and one top bar across a device change.
- `apps/web/src/app/shell/studio-menu.spec.ts` (M1 to M12, M9 as `it.each`): the menu's contents and order, no Core gate, Escape and focus return, outside click, arrow keys, choosing an item, and the dot states (connected, not connected, unknown, read again on navigation, a failed read after not-connected, dot without a book).
- `apps/web/src/app/shell/go-anywhere.spec.ts` (G1 to G14): opening and closing, the places (without and with a book, device gates, Core gate absent), filtering and "Nothing matches.", keyboard use, and the extension point with fake providers.
- `apps/web/src/app/shell/providers-copies.spec.ts`: the shell's copies agree with the contract and the providers feature's constants.
- `apps/web/src/app/shell/testing/frame-harness.ts`: the frame helpers (`renderFrame`, `respondBook`, `respondNoBook`, `respondConnected`, `respondNotConnected`, `openGoAnywhere`, `paletteLabels`).
- `e2e/harness/origin.ts` and `e2e/harness/frame.ts`.

### Changed unit specs
- `apps/web/src/app/app.spec.ts`: the test now asserts the home link reads "Scriba" when no book is open and that there is no `h1`. It provides the router, which the frame's links need.
- `apps/web/src/app/shell/connection-status.spec.ts`: the indicator is found in the top bar, not by its `h1`; it provides the API client and the router the frame needs.
- `apps/web/src/app/shell/notices.spec.ts`: provides the API client and the router the frame needs.
- `apps/web/src/app/shell/polish-states.spec.ts`: the "No features registered" block is removed with `AppNav`; the table comment is updated.
- `apps/web/src/app/shell/theme.spec.ts`: the three theme tests open the Studio setup menu and read the radios from the document, because the toggle is in the overlay.
- `apps/web/src/app/core-gate.spec.ts`: C2 now checks that the page is not in the navigation on a phone and still opens by URL (it used to check a bottom nav link). M1 is unchanged.
- `apps/web/src/app/features/providers/providers-route.spec.ts`: R1 checks the AI models item's data (label, icon, order, setup position, needs-assistant). R2 opens the page through the menu and checks the link target and icon there, and reopens the menu after a resize to 1280 by 800.
- `apps/web/src/app/features/compile-export/manuscript-page.spec.ts`: T1 checks that the palette lists "Arrange and export the book" at 390 by 844 (it used to check a nav link).
- `apps/web/src/app/features/graph-runner/graph-list-page.spec.ts`: C2.1 checks that the palette lists "Story maps" (it used to check a bottom nav link). Its button assertions are unchanged.
- `apps/web/src/app/features/project-store/files-page.spec.ts`: T11 opens "Edit pages and notes" from the palette and checks the Files URL (it used to click a nav link). The `PROJECT_ROUTES` import, which became unused, is removed.
- `apps/web/src/app/shell/route-data.spec.ts` and `apps/web/src/app/features/setup-auth/preferences-step.spec.ts`: unchanged. The first only checks the route-data shape; the second renders the theme toggle inside its own step, which the frame does not affect.

### Changed e2e specs
- `e2e/specs/nav-phone.e2e.ts` (was the bottom nav's ten items and overlap test): N1 checks the top bar at 390 by 844 with no sideways scroll; N2 checks that the long title is cut with an ellipsis and that no button overlaps the home link; N3 checks the Studio setup menu's items, and that the menu and the Go anywhere palette fit (the palette's box is read after its opening animation). Same intent as SHL-23's N1 and N2 (no sideways scroll; nothing overlaps).
- `e2e/specs/phone-toolbar.e2e.ts`: the home link, the connection label and the gear fit at 390 by 844 in both states; a menu step checks the menu and its theme toggle fit. The toggle is no longer in the top bar, but it still has to fit on a phone.
- `e2e/specs/shell-polish.e2e.ts`: the About panel documents Ctrl+K as well; Ctrl+K opens and Escape closes the palette; Alt+[ and Alt+] walk the open book's places (About from the Core gate page, then Ask the assistant, then Review suggestions).
- `e2e/specs/shell-a11y.e2e.ts`: step A1 scans the top bar at three widths, the open menu and the open palette (desktop and phone) in both themes. The palette scan waits for the dialog's opening animation (`.mdc-dialog--opening`) to end, because axe reads the dialog while it scales in. The side-nav focus test is now the top-bar focus order (gear, home link, Go anywhere). `scan` loses its `exclude` argument, which only the old nav used.
- `e2e/specs/review-phone.e2e.ts`, `e2e/specs/shell-phone.e2e.ts`: they reach Review suggestions through the palette, not the bottom bar. Their assertions are unchanged.
- `e2e/specs/providers-phone.e2e.ts`: the AI models item of the menu opens the page (it used to be a bottom bar link). Its fit and app-default checks are unchanged.
- `e2e/specs/touch-editor.e2e.ts` (X2) and `e2e/specs/graph-theme.e2e.ts` (`setTheme`): the Theme toggle is opened from the gear first.
- `e2e/specs/setup-phone.e2e.ts` (`expectPhoneLayout`), `e2e/specs/journey.e2e.ts`, `e2e/specs/pwa.e2e.ts`: the "Scriba" heading check becomes a check of the top bar's home link, found by its place (`app-frame a[href="/"]`). Its name is the book's title when a book is open, and the specs run against a shared server, so the name is not fixed.
- `e2e/specs/graph-recipe`, `graph-theme`, `journey`, `providers-phone`, `shell-a11y`, `tools-try`, `verdicts-sample`: the hard-coded `http://127.0.0.1:8080` origin is `e2eOrigin`; `pwa.e2e.ts` uses `e2ePort` for its proxy.
- `e2e/harness/global-setup.ts` and `e2e/playwright.config.ts`: the port and the base URL come from `SCRIBA_E2E_PORT`; the API child gets `SCRIBA_E2E_PORT` and `SCRIBA_PORT` set to that port.

## 3. Verification

Unit tests (`npm test -w @bbartolome/scriba-web`, `/tmp/shl-25-web-test-final.log`): 90 files and 632 tests, all passing (607 before this unit). The frame, menu and palette specs named in the unit's acceptance criteria (F1 to F12 with F4b, M1 to M12, G1 to G14, C2 of core-gate, providers-copies) are all among them.

E2e, against port 18080 (`SCRIBA_E2E_PORT=18080`):
- The 15 specs whose tests changed (26 tests): run 2 passed 26 of 26 (`/tmp/shl-25-e2e-final2.log`, exit 0). Run 1 (`/tmp/shl-25-e2e-final.log`) passed 25 of 26; the one failure was the `pwa` offline test, described below.
- The 10 layout specs that did not change (19 tests): passed in one run (`/tmp/shl-25-e2e-rest.log`).
- `graph-large` was not run: it needs `SCRIBA_E2E_MEASURE=1`.
- Acceptance checks by e2e: nav-phone N1 to N3 (no sideways scroll; long title cut, nothing overlaps; menu items and both the menu and the palette fit at 390 by 844), phone-toolbar (both connection states, and the menu fits), shell-a11y A1 (axe in light and dark: frame, menu, palette) and the focus order, shell-polish (About lists the shortcuts; Ctrl+K opens and Escape closes; Alt+[ and Alt+] walk the places).
- Screenshots of the frame, menu, palette and readiness dot, at 390 and 1280 in both themes, are in `/tmp/shl-25-shots/`.

`pwa` offline (intermittent, not resolved). It failed in run 1, in both repeats of a pwa-only run, and in the first of two runs of criterion 1 followed by the offline test. It passed in batches 1 and 2, in run 2, in the second criterion-1 pair run, and when run alone (2 of 2). In the captured trace of a failing run, the app root was empty and the service worker answered the reload of `/` with 504 (Gateway Timeout). No app, API or harness source changed between batch 2, which passed, and the failing runs (checked by file timestamps). Another session was also loading the machine, so timing under load is the likely cause. This is not confirmed, and a pass in run 2 does not show the test is fixed.

## 4. Build and checks

- `npm run lint`: exit 0 (`/tmp/shl-25-lint-final.log`). Workspace lints, the examples and packs checks, and `prettier --check .` all pass.
- `npm test -w @bbartolome/scriba-web`: 90 files, 632 tests, exit 0.
- `NG_BUILD_MAX_WORKERS=1 npm run build`: exit 0 (`/tmp/shl-25-build-final.log`). Initial total 668.00 kB raw, 162.62 kB transfer. No `anyComponentStyle` warning. The build reports the initial bundle over the 500 kB budget by 168 kB; that warning was already there, since the brief's baseline (about 598 kB) is over the same budget. The increase of about 70 kB is not attributed to a module. Two "not ESM" warnings for the contracts chunk and zod are pre-existing.

## 5. Open points

- Initial bundle size: see section 4. The brief's baseline was about 598 kB; the build now reports 668.00 kB raw (162.62 kB transfer). The increase has not been attributed to a module in this unit.
- The dot is checked in unit tests and in a screenshot captured with an intercepted readiness read; the e2e suite does not exercise the not-connected state against the real API.
- The palette's pointer behaviour on a real touch device is checked only by the unit test G5 (a faked coarse pointer).
- The `pwa` offline e2e test is intermittent on this machine (section 3). Its cause is not established; it is the one unresolved item in the e2e results.
