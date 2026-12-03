## Frontend shell

The Shell is the Angular 22 + Angular Material web app's composition root and shared UI kit. It owns `apps/web`'s root (app configuration, lazy route table, dev proxy — handed over from Platform's PLT-03) and gives every feature: a typed API client, one multiplexed SSE client per tab with reconnect and reconcile ticks, theming, one frame on every screen (a top bar with the Studio setup menu, the home link and the Go anywhere palette; see "The frame" below), a breakpoint gate, a notices service, shared components (tool-call card, diff view, Markdown preview, lossless CodeMirror 6 editor, editable merge view) and test doubles. At M7 it adds PWA install and polish.

The Shell publishes **no contract slice** (`/shell` stays empty): its shared pieces are Angular APIs, versioned with the app.

### Ordering

Consumers may adopt an individual component as soon as its unit merges (e.g. the Agent loop uses the tool-call card from SHL-10; the Tool registry's Compare uses the read-only diff from SHL-12; the Project store review queue adopts the merge view from SHL-16).

The spec made phases serial. Gates are unchanged, but units wait only on what they use: the editor wrapper (SHL-13) and the merge view (SHL-16) need the core gate plus the relevant shared component, not each other; PWA and polish work (SHL-17, SHL-18) may start after the core gate, but the polish gate (SHL-19) waits for the editor phase because its accessibility pass covers the editor.

SHL-21 is ungated; it fixes the Shell's contract loader (`shell/contract-chunks.ts` reads the CommonJS default export) and unblocks Setup & auth's gate SAU-08.

SHL-22 is ungated and test-only; it gives the `vi.waitFor` calls that wait on a lazy load or an async settle an explicit timeout (the fix of 1f1e234 for `shell/landing.spec.ts`, applied to the specs that still use the 1000 ms default). It blocks nothing.

SHL-24 is ungated. It fixes the CI failure in `setup-auth/preferences-step.spec.ts`, which came from a `SetupPage` view cached across spec files: the three specs that override `StepBody` and render `/setup` now also override `SetupPage`, so each test gets its own view. It also loads the self-hosted Roboto font the theme names. It blocks nothing.

SHL-25 (M7, `phase:studio`, no blockers, parallel with SHL-24, unblocks SHL-26) replaces the navigation that SHL-05 and SHL-23 built (the bottom bar, rail and side nav), and the toolbar of SHL-20, with one frame on every screen. The theme toggle of SHL-04 moves into the gear menu; the connection indicator of SHL-06 stays in the top bar. The nav content slot of SHL-05 (`nav-project`) is removed with the nav.

### Dependency graph

```
SHL-01 composition root, route table + registration pattern, dev proxy, not-found
 ├─ SHL-02 typed API client
 ├─ SHL-03 SSE client (demux, connection state, reconnect, reconcile tick)
 ├─ SHL-04 theming + theme toggle + notices service
 │    ├─ SHL-05 device class, breakpoint gate, nav (bottom/rail/side; the nav is replaced by SHL-25)
 │    └─ SHL-06 connection indicator + server-unreachable banner (needs 03)
 └─ SHL-07 test doubles: fake API client + fake event source (needs 02, 03)
       └─ SHL-08 active project, landing redirect, project-route reconciliation (needs 02, 03; SAU-01, PST-01)
 SHL-09 core gate (dummy lazy feature, e2e, demo)  ══> phase:core
 SHL-10 tool-call card │ SHL-11 Markdown preview │ SHL-12 read-only diff   ══> phase:shared-components
 SHL-13 editor wrapper, lossless round trip (needs 09, PST-01)
  ├─ SHL-14 saving, save state, conflict, unsaved guards
  └─ SHL-15 split view / phone toggle + touch checks (needs 11)
 SHL-16 editable merge view (needs 12)                                  ══> phase:editor (13–16)
 SHL-17 PWA manifest, service worker, reload prompt (needs 09)
 SHL-18 about panel, shortcuts, skeletons, empty states (needs 09)
 SHL-19 polish gate: a11y pass, e2e phone check, M7 demo (needs editor phase, 17, 18, PST-22)  ══> phase:polish
 SHL-20 phone toolbar: fits 390 px with the connection label showing (needs 09)  ══> phase:phone-toolbar
 SHL-24 CI spec fix (test-only) and self-hosted Roboto (ungated; needs nothing)
 SHL-23 phone bottom nav: fits ten items at 390 px (needs 05; superseded by SHL-25)
 SHL-25 one frame: top bar, Studio setup menu, Go anywhere palette, readiness and title (no blockers)  ══> phase:studio
 SHL-26 project Home and writing view with the assistant (needs 25)
 SHL-27 guided AI models screen (needs 25)
 SHL-28 guided Your books, Writing tools and Settings; one page frame (needs 27)
 SHL-29 project pages on a phone (needs 28)  ══> phase:studio gate
```

### Parallelism
- After SHL-01: SHL-02, SHL-03, SHL-04 in parallel; then SHL-05, SHL-06, SHL-07 in parallel.
- After SHL-09: SHL-10, SHL-11, SHL-12, SHL-13, SHL-17, SHL-18 all in parallel.
- After SHL-13: SHL-14 and SHL-15 in parallel; SHL-16 runs alongside them.

### Cross-cutting decisions
- Angular 22, standalone components, signals-first and zoneless. Angular Material + CDK (layout, `BreakpointObserver`).
- Feature UIs live in `apps/web/src/app/features/<m>/`, each owned by its module. The Shell's own code lives outside `features/`. Platform's boundaries lint rule (PLT-09) applies.
- The Shell consumes only `/platform`, the setup-status route + schema from `/setup-auth`, and the active-project/activate/`project-switched` and file-API read/write shapes from `/project-store`, and the project list (the switch page's title). It never consumes `/agent-loop`, `/graph-runner` or `/compile-export`; shared components take Shell-local inputs. The Studio (SHL-26) is a feature, not the Shell: it reads those routes through its own copies, and the frame only reads the readiness route.
- Reads are `GET`, commands `POST` (Platform's method convention); no other verbs.
- In production NestJS serves the built bundle on the same origin (`@nestjs/serve-static`), so cookies and `EventSource` need no CORS.
- The frame is the only navigation. A feature adds its entry through its route's `data.nav` (or `EXTRA_PLACES` for palette-only entries); it never adds its own nav, bar or toolbar.

### Route table (paths are fixed here; each owner registers its own entry)

The Nav column says where a route is listed (SHL-25): `menu` is the Studio setup menu under the gear, `palette` is the Go anywhere palette (Ctrl+K, or the search icon on a phone), and `no` means the route has no entry in either.

| Path | Owner | Scope | Min. class | Nav |
|---|---|---|---|---|
| `/setup` | Setup & auth | app | phone | no |
| `/settings` | Setup & auth | app | phone | menu: Settings |
| `/providers` | Model providers | app | phone | menu: AI models (dot when the assistant is not connected) |
| `/tools` | Tool registry | app | phone | menu: Writing tools |
| `/projects` | Project store (picker) | app | phone | menu: Your books |
| `/projects/:projectId/home` (the project's empty path redirects here) | Studio (SHL-26) | project | phone | palette: Home: what to do next (with a book open) |
| `/projects/:projectId/write` (`?path=<chapter>`) | Studio (SHL-26) | project | phone | palette: Read my chapters (with a book open) |
| `/projects/:projectId/chat` | Agent loop | project | phone | palette: Ask the assistant (with a book open) |
| `/projects/:projectId/review` (`?run=<runId>`) | Project store | project | phone | palette: Review suggestions (with a book open) |
| `/projects/:projectId/files` (`?path=<path>`) | Project store | project | phone | palette: Edit pages and notes (with a book open) |
| `/projects/:projectId/graphs` | Graph runner (graph list, latest run status) | project | phone | palette: Story maps (with a book open) |
| `/projects/:projectId/graphs/:graphId` | Graph runner (canvas; child route of the same entry) | project | tablet (child-level gate) | no |
| `/projects/:projectId/manuscript` | Compile & export | project | phone | palette: Arrange and export the book (with a book open) |
| `/projects/:projectId/switch` (`switch` is a reserved child name under `projects/:projectId/`) | Shell (SHL-08) | project | phone | no |
| `/core-gate` | Shell (SHL-09 dummy, kept as a developer page) | app | phone | no (URL only; see "The frame") |
| `/about` | Shell (SHL-25) | app | phone | menu: About and shortcuts |

Pages with richer layouts on larger screens (files editing, the Tools editor) declare `phone` and switch layout on the device-class signal. The canvas child route is gated with the exported `deviceClassGuard('tablet')` (`canMatch`).

### Angular APIs provided to features

| API | Consumers | Unit |
|---|---|---|
| Route-table entry pattern + route `data` (nav label, icon, order, minimum device class, scope; SHL-25 adds `setup` position for the Studio setup menu and `needsAssistant` for its dot) | every feature UI | SHL-01, SHL-05, SHL-25, SHL-26 |
| Typed API client (Zod-parsed responses, typed error, 401 → `/setup`) | every feature UI | SHL-02 |
| SSE client: per-module stream, connection-state signal, reconcile tick | Agent loop, Graph runner, Project store | SHL-03 |
| Device-class signal, breakpoint gate, `deviceClassGuard` | every feature UI | SHL-05 |
| Active-project signal | project-scoped features | SHL-08 |
| Go anywhere places: `EXTRA_PLACES`, an injection token of `Signal<readonly Place[]>`, provided empty by default; a feature provides its signal from the composition root to list its own entries in the palette. The composition root gives it `PublishedPlaces` (`shell/places.ts`), which the Studio's book state writes to | any feature that adds palette entries (the Studio's "Chapter: <title>" entries, SHL-26) | SHL-25, SHL-26 |
| Notices service; theme toggle component | Setup & auth (compose warning, preferences step), any feature | SHL-04 |
| Fake API client + fake event source | every feature's route tests | SHL-07 |
| Tool-call card | Agent loop chat (M1); optionally Graph runner node results | SHL-10 |
| Markdown preview | Compile & export, Project store, Agent loop | SHL-11 |
| Read-only diff view | Tool registry Compare (M2), Project store review (M3), Agent loop write previews (M3) | SHL-12 |
| Markdown editor (lossless, saves through file API) | Project store drafts, Compile & export manuscript editing | SHL-13–15 |
| Editable merge view | Project store review queue | SHL-16 |

### The frame (SHL-25)
- **Top bar.** `app-frame` is rendered by the root `App` above the router outlet, on every route and at every device class. It is sticky. It holds the gear (Studio setup menu), the home link, the Go anywhere button (labelled on tablet and desktop, an icon with the label "Go anywhere" on a phone) and the connection indicator.
- **Studio setup menu.** The gear opens a CDK overlay with `role="menu"`, titled "Studio setup". The overlay's panel (`studio-panel.ts`) loads as a deferred block on the first open, so its code stays out of the first bundle. Its items come from route data with a `setup` position, in that order: AI models, Writing tools, Your books, Settings, About and shortcuts; the current page's item carries `aria-current="page"`. The theme toggle sits below them. The menu closes on Escape, a click outside, a chosen item, a navigation, and the opening of the Go anywhere palette. Opening it reads the assistant's readiness again. The gear shows a dot when the assistant is known to be not connected, with a text equivalent for screen readers.
- **Assistant readiness.** `AssistantReadiness` reads `GET /api/providers/effective-model` (no project id) at start, on each navigation, on each reconcile tick and when the menu opens. A new read cancels the one in flight. A success is connected. The provider codes `PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED` and `PROVIDER_MODEL_NOT_FOUND` are not connected (`NOT_CONNECTED_CODES`). Any other error, including a network failure with no HTTP answer, is unknown: it shows no dot, and the last settled answer is kept while a read is in flight. `answered` is true once a read has settled, with any answer. The Studio's Home (SHL-26) uses it to tell "still checking" from "could not check", and offers Try again through `refresh()`. The shell keeps its own copy of the path, the codes and the response shape (`providers-copies.ts`), checked against the contract; it never imports `features/providers`.
- **Home link and title.** The home link goes to the open book's Home (`/projects/<id>/home`) when a book is open, and to `/` otherwise (`homeHrefOf` in `app-frame.ts`). It names the active book from the active project and the project list, read through `API_CLIENT` (`active-book.ts`, with `project-store-copies.ts`). The active id is set as soon as the active-project read answers; the title follows the project list, and a failed list clears only the title. It follows `project-switched` and the reconcile tick. Its fallback is "Scriba".
- **Go anywhere.** A dialog with a combobox and a listbox of places. Its code (`go-anywhere.ts`, `go-anywhere-opener.ts`) loads on the first open, and the frame ignores a second press while it loads. The places are derived from the route table's `data.nav` (`places.ts`): the open book's places first when a book is open, then the app's, each gated by its minimum device class; `EXTRA_PLACES` adds a feature's places. Ctrl+K and Cmd+K open it, unless a field or an editor already handled the key (`defaultPrevented`); Escape, the backdrop or a choice close it; focus is trapped and restored. The highlight goes back to the first place when the matches change, moves with the arrow keys (the highlighted option is scrolled into view), and follows the pointer only on a real move. The open page's place carries `aria-current="page"`.
- **Alt+[ and Alt+].** They step through the same place list, wrap at both ends, and are ignored from a field, an editable area or with another modifier. A route that is not a place steps to the first place (Alt+]) or the last (Alt+[).
- **Core gate.** `/core-gate` keeps its route and URL as a developer page. It has no nav data, so it is in neither the menu nor the palette.
- **About.** `/about` is the About and shortcuts panel on its own route, so the menu and the palette reach it.

### The Studio (SHL-26)
The Studio is the feature in `apps/web/src/app/features/studio/`. It owns the project Home (`home`: "Home: what to do next", order 5) and the writing view (`write`: "Read my chapters", order 6, `?path=<chapter>`). The landing, a project switch and the project picker's Switch and New go to the Home.
- **What it reads.** The manuscript view (`GET /api/compile-export/manuscript`), the pending list (`GET /api/project-store/projects/:id/pending`), a chapter's file through the project-store file read, the conversations (`GET /api/agent-loop/conversations`), and the assistant's readiness from the shell's `AssistantReadiness` (through the shell barrel, so the classification is the frame's own). Its copies of these shapes are in `studio-contract.ts`, checked against the contracts by `studio-contract.spec.ts`. Its events: project-store `files-changed`, `pending-created`/`updated`/`resolved` and `project-switched`; agent-loop `run-started`/`run-ended`; and the reconcile tick.
- **The embedded assistant.** The writing view embeds the agent-loop's `ChatPanel` (`embedded` and `draft` inputs). The Studio imports it only through `agent-loop.routes.ts`. The full chat at `/projects/:id/chat` is the same panel.
- **Palette chapters.** `BookState` publishes one "Chapter: <title>" entry per chapter of the open book (icon `menu_book`, minimum class phone) through `PublishedPlaces`. `studio-boot.ts` starts that state from a dynamic import in the app initializer, so the Studio's code is a lazy chunk.
- **Bundle.** The Home, the writing view and the chat are separate lazy chunks; none of their strings is in `main`. The initial bundle grows by the shell's additions only: 577.61 kB raw and 147.41 kB transfer at SHL-25's tip, 578.99 kB and 147.69 kB after.
- **Phone.** The chapters are a row of chips. The assistant is a dialog sheet (focus trap, Escape, backdrop and Close), and the writing page is reading only: no editor is mounted, and the note replaces "Edit this page".

### Testing principles
- External behaviour only: what the author sees and does in a rendered route, and what goes over the wire (HTTP requests, `EventSource` messages). Never private services, signal wiring or component internals.
- Seam: rendered routes with Angular's Vitest runner against the fake API client and fake event source (SHL-07), which every feature module uses too.
- SSE client tested through a stubbed global `EventSource`; breakpoints by driving `matchMedia` / `BreakpointObserver`.
- System: Platform's Playwright e2e runs against the build the API serves on port 8080. `SCRIBA_E2E_PORT` moves that port for a run: `e2e/harness/global-setup.ts` starts the API with `e2e/harness/start-api.cjs` on that port (the same boot as `apps/api/src/main.ts`, which keeps 8080), and passes it on as `SCRIBA_PORT`, which sets the origins the API accepts. The origin constants of the specs come from `e2e/harness/origin.ts`.
- Prior art: the canvas library evaluation's headless-Chromium touch synthesis (reference for tablet touch checks); the Markdown round-trip probe (model for the editor fixture suite).

### Out of scope
- Feature pages (chat, review queue, canvas, manuscript, settings, `/setup`, tool-spec pages) belong to their modules.
- The canvas (`ngx-vflow`, Graph runner); the Shell only gates it to `tablet`+.
- "Current run state" endpoints (Agent loop, Graph runner); the Shell only emits the reconcile tick.
- Pending-change semantics (Project store); the diff view renders strings.
- WYSIWYG editing (TipTap, Milkdown ruled out); offline editing or write queues; a native app; server-side per-user preferences; an "update available" notice against published images; read-only reviewer access; i18n.
- Superseded: React + Vite (now Angular 22 + Material); CodeMirror-or-TipTap (CodeMirror 6 only); React Flow (`ngx-vflow` in the Graph runner). Agent/recipe writes to `drafts/` still go through pending changes; the author's own typing saves straight to the file.

### Further notes
- The remix comparison view (M7) belongs to the module that ships Remix (a Genre packs tool). It can reuse the side-by-side diff layout; extending the diff view to more than two variants would be an additive Shell change requested by that module.
- **iOS Safari** drops `EventSource` when backgrounded; the reconcile tick on `visibilitychange` and `pageshow` keeps phone and iPad correct. No replay (`Last-Event-ID`) is relied on; Platform may add it later without Shell changes.
- **Breakpoints** follow the CDK's `Handset`/`Tablet`/`Web` sets. Canvas touch checks were synthesised in headless Chromium and didn't cover real tablets or Safari. If real devices show a misclassification, adjust the mapping in the Shell. Features declare only a class, never pixel widths.
