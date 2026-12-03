---
id: SHL-25
title: One shell frame on every screen: top bar with Studio setup menu, home link and Go anywhere palette
module: shell
phase: phase:studio
milestone: M7
blocked_by: []
parallel_with: [SHL-24]
unblocks: [SHL-26]
---

# SHL-25 — One shell frame: top bar, Studio setup menu, Go anywhere

This unit replaces the navigation that SHL-05 and SHL-23 built, and the toolbar of SHL-20, with one frame on every screen. The Material toolbar, the bottom bar (phone), the rail (tablet) and the side nav (desktop) are removed. The theme toggle of SHL-04 moves into the gear menu, and the connection indicator of SHL-06 stays in the top bar. The features keep their route `data.nav` entries, which now feed the Studio setup menu and the Go anywhere palette. Plan: `plans/SHL-25.md`.

## Why
- An author finds every screen the same way on every device: a gear for setup and models, a home link that names the open book, and one place to go anywhere (Ctrl+K on a computer, the search icon on a phone).
- The app no longer shows a developer page in its navigation. The Core gate was a nav entry; it keeps its URL and loses its entry.
- The AI models place says when the assistant is not connected, so an author sees the missing setup before a run fails.

## Decisions
- **One frame.** `app-frame` sits in the root `App`, above the router outlet, on every route. The top bar is sticky on every device class. `app-nav` and its bottom, rail and side forms are deleted, with the nav content slot (`nav-project`) that the project picker used.
- **Studio setup menu.** The gear opens a CDK connected overlay with a backdrop, a focus trap and `role="menu"` titled "Studio setup". Its items are the route-table entries that carry a `setup` position: AI models (1), Writing tools (2), Your books (3), Settings (4), About and shortcuts (5). The theme toggle sits below them. Escape closes the menu and returns focus to the gear. Arrow keys, Home and End move between items; the ends do not wrap. Choosing an item navigates and closes the menu. The panel is a deferred block (`studio-panel.ts`, `@defer (when open(); prefetch on idle)`), so its code loads on the first open. A navigation or the opening of Go anywhere also closes the menu. The panel's `max-height` leaves 72 px above it, and it scrolls in a short window.
- **Warning dot.** The gear shows a dot only when the assistant is known not to be connected. The dot has text for screen readers: the gear's `aria-describedby` points at a visually hidden "AI assistant not connected yet", and the AI models item reads "Not connected yet". A dot is not the only signal.
- **Readiness claims only what it reads.** `AssistantReadiness` calls `GET /api/providers/effective-model` (no project id) when the app starts, on every navigation, on each reconcile tick and when the Studio setup menu opens. A success means connected. An `ApiError` with code `PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED` or `PROVIDER_MODEL_NOT_FOUND` means not connected: the provider cannot serve a request until the setup is fixed. Anything else (a network failure with status 0, a timeout, a rate limit, another error) means unknown. Reads run through `switchMap`, so a superseded read is cancelled. The last settled answer is kept while a read is in flight, so the dot does not flicker. Unknown shows no dot.
- **Shell-local contracts.** The shell does not import `features/providers` or `features/project-store`. `providers-copies.ts` and `project-store-copies.ts` hold the paths, the error code and the response shape the shell reads; `providers-copies.spec.ts` checks them against `@bbartolome/scriba-contracts`. Reads go through `API_CLIENT`, never `fetch`.
- **Home link.** The home button is a link to `/` (`HOME_HREF` in `app-frame.ts`, the one place the target is written). It shows the home icon and the active book's title. The title is read from the active project and the project list through the API client, and it updates on `project-switched` and on each reconcile tick. A book with no title shows its id; no book shows "Scriba". The active id is set as soon as the active-project read answers, so the link can show a book's id while the list is still loading. A failed list read clears only the title, so the link shows "Scriba" while the id is kept, and a failed active read clears the title.
- **Go anywhere.** A dialog (`MatDialog`, no auto-focus, focus restored to the opener) with an `input role="combobox"` labelled "Go anywhere" and a `role="listbox"` of places. The field filters by every word, ignoring case. Arrow keys move the highlight and wrap; Enter goes to the highlighted place; a click goes to the place; each closes the dialog. Empty results show "Nothing matches.". Ctrl+K and Cmd+K open it and call `preventDefault`; Ctrl+Shift+K does not. A Ctrl+K that a field has already handled (`defaultPrevented`, such as the CodeMirror editor's delete to line end) does not open it. The palette's code loads on the first open (`go-anywhere-opener.ts`), and a second open while it loads is ignored. The pointer moves the highlight on `mousemove`, not `mouseenter`, so a list that renders under a still pointer does not move it. The highlight goes back to the first match when the matches change, the active option scrolls into view with `block: 'nearest'`, and `aria-controls` names the list only while the list exists. The option for the open page has `aria-current="page"`. A pointer that is coarse does not focus the field, so a touch screen does not open a keyboard. On a phone the field is 16 px, so iOS does not zoom on focus.
- **Places come from the route table.** `routePlaces` reads `data.nav` of the app and project routes. A place's device class is its route's minimum class, so the palette and the menu follow the same gates. Project places appear only when a book is open, and then come first, in route-table order. The Alt shortcuts walk the same list.
- **Extension point.** `EXTRA_PLACES` is an injection token of `Signal<readonly Place[]>`, provided empty by default. A feature that wants palette entries provides its signal from the composition root. The palette follows the signal while it is open. The token is tested with fake signals (G9, G13, G14).
- **Core gate.** `/core-gate` keeps its route and its URL, because the shell e2e specs and the editor's developer page use it. It has no `nav` data, so it is in neither the menu nor the palette, and Alt+[ and Alt+] skip it. The developer page is reached by URL only.
- **About.** The About and shortcuts panel has its own route, `/about` (scope app, phone), so the menu and the palette reach it. The shortcuts list now documents Ctrl+K (Cmd+K on a Mac) and Alt+[ and Alt+] (Option on a Mac).
- **Alt+[ and Alt+].** They move to the previous and next place and wrap at both ends. From a route that is not a place, Alt+] goes to the first place and Alt+[ to the last. They match `event.code`, so Option+[ works on a Mac. They do nothing from a field or an editable area, or with any other modifier.
- **Connection indicator.** It stays in the top bar, with its label text, so the status is visible on every screen.
- **Theme.** The toggle moves into the Studio setup menu and is still `ThemeToggle`. The setup flow's preferences step embeds the same component.
- **Styling.** Colours come from `var(--mat-sys-*)` tokens, so light and dark follow the theme. The CDK overlay stylesheet is imported in `styles.css`. Component styles stay under the 4 kB `anyComponentStyle` budget.

## Scope
- `apps/web/src/app/shell/`: `app-frame.ts`, `studio-menu.ts`, `studio-panel.ts` (the deferred panel), `go-anywhere.ts`, `go-anywhere-opener.ts` (the lazy dialog open), `places.ts`, `active-book.ts` and its spec, `assistant-readiness.ts`, `providers-copies.ts`, `about-page.ts`, `route-data.ts`, `about-panel.ts`, `index.ts`; the `testing/frame-harness.ts` helper; deleted `app-nav.ts` and its spec.
- `apps/web/src/app/app.ts`, `app.html`, `app.css`, `app.routes.ts`, `styles.css`.
- Deleted: `features/project-store/active-project-nav.ts` and its spec (the nav slot is gone; the title moved to the home link).
- `apps/api/src/main.ts`: unchanged from the base. The API still listens on 8080, and the container and the deploy files are unchanged.
- `e2e/`: the origin and port come from `e2e/harness/origin.ts` (`SCRIBA_E2E_PORT`, default 8080). `e2e/harness/start-api.cjs` (new) is a small CommonJS starter that the global setup spawns on that port, so the port applies to the e2e suite only. The e2e helpers are in `e2e/harness/frame.ts`; the specs that encode the old nav are updated (see the plan).
- Not in scope: the route table's paths, the feature pages, the setup flow, the API's readiness endpoint (it already exists), any new contract.

## Acceptance criteria
- [x] One top bar is shown on every screen at phone, tablet and desktop widths; the Material toolbar, bottom bar, rail and side nav are not rendered (app-frame F1, F2; e2e phone-toolbar, nav-phone).
- [x] The gear opens a menu titled "Studio setup" with AI models, Writing tools, Your books, Settings and About and shortcuts in that order, then the theme toggle (studio-menu M1; e2e nav-phone).
- [x] Escape closes the menu and returns focus to the gear; arrow keys, Home and End move between items without wrapping; choosing an item navigates and closes (studio-menu M3, M5, M6).
- [x] The gear shows a dot only when the assistant is not connected; the dot has text for screen readers, and AI models reads "Not connected yet". Connected shows neither; unknown shows neither (studio-menu M7 to M16; M8b covers the four not-connected codes, and status 0 or another error shows no dot).
- [x] The home link goes to `/`, names the active book, falls back to the id and then "Scriba", and follows a project switch (app-frame F3 to F7). The id shows as soon as the active read answers, and a failed list read clears only the title (active-book AB1 to AB4).
- [x] Go anywhere opens by its button and by Ctrl+K or Cmd+K (preventDefault), and not by Ctrl+Shift+K; a Ctrl+K that a field has already handled does not open it (app-frame F13); Escape, backdrop and choosing close it and return focus (go-anywhere G1 to G4, G12).
- [x] The palette and the Studio setup panel load on first use, not in the first bundle. The initial total is 577.61 kB raw (147.41 kB transfer), below the 599.54 kB before this unit. The palette is its own chunk (`go-anywhere-opener`, 30.76 kB). The studio panel's chunk is not separately confirmed in the build report (see the plan).
- [x] The palette filters by every word, goes to a place with the arrow keys and Enter, and says "Nothing matches." when empty (go-anywhere G8, G10, G11). The active option scrolls into view on each arrow key; a mouse move, not a mouse enter, moves the highlight; the highlight resets on a match change; `aria-controls` names only a list that exists; the open page is marked `aria-current="page"` (go-anywhere G15 to G18).
- [x] On a touch screen the palette does not focus its field (go-anywhere G5).
- [x] The places are the route table's: app places without a book, and book places first with a book open; a place follows its device class; the Core gate is never listed (go-anywhere G6, G7, G9).
- [x] A feature's place, provided through `EXTRA_PLACES`, is listed, filtered and reachable, and follows the signal while open (go-anywhere G9, G13, G14).
- [x] `/core-gate` still opens by URL, and it is in neither the menu nor the palette (core-gate C2).
- [x] Alt+[ and Alt+] move between the places and wrap; they do nothing in a field or with another modifier (app-frame F8 to F11; e2e shell-polish).
- [x] The About panel documents Ctrl+K and Alt+[ and Alt+] (shell-polish e2e).
- [x] No horizontal scroll at 390 by 844 with a long book title; the title is cut with an ellipsis and no button overlaps it (e2e nav-phone N1, N2; phone-toolbar).
- [x] The Studio setup menu and the palette fit 390 by 844 (e2e nav-phone N3; phone-toolbar menu step).
- [x] The shell reads the assistant's readiness through `API_CLIENT`, and its contract copies agree with `@bbartolome/scriba-contracts` (providers-copies.spec; the shell imports no feature). The not-connected set is the four codes `PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED` and `PROVIDER_MODEL_NOT_FOUND`; the copies spec checks that `TIMEOUT`, `RATE_LIMITED` and `BAD_RESPONSE` are not in it.
- [x] With the server down, the cached shell loads, shows "Server unreachable", and the Studio setup menu still opens (e2e pwa, offline test).
- [x] Axe reports no serious or critical violation in the frame, the menu and the palette, in light and dark (e2e shell-a11y A1).
- [x] Focus order in the top bar runs gear, home link, Go anywhere (e2e shell-a11y focus order).
- [x] The component styles pass the `anyComponentStyle` budget, and the production build exits 0 (`NG_BUILD_MAX_WORKERS=1 npm run build`). The initial bundle warning (500 kB budget in `angular.json`, 577.61 kB now) is not new: the base bundle was 599.54 kB and already exceeded it. This unit does not clear it.
- [x] `npm run lint` passes, `npm test -w @bbartolome/scriba-web` passes (91 files, 650 tests), and the full e2e suite on port 18080 passes: 45 passed, 1 skipped (the 150-node measurement in graph-large, which runs only with `SCRIBA_E2E_MEASURE=1`).
