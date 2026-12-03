---
id: SHL-26
status: done
---
# SHL-26 plan — Home and writing view

Unit: `units/SHL-26-home-writing-view.md`. Module: `modules/shell.md` ("The Studio (SHL-26)" and the route table). Branch `unit/SHL-26`, worktree `scriba-prototype-wt/shl-26`, base SHL-25 (`ad9b84a`).

## 1. Decisions

The unit's Decisions section holds the settled design. This plan records what was decided while building it, and where.

- **D1 Two project routes, lazy.** `home` and `write` are children of `projects/:projectId` in `app.routes.ts`. Each loads from `features/studio/studio.routes.ts`, the Studio's entry file, so the page code is a lazy chunk. The project's empty path redirects to `home`.
- **D2 Entry points.** The landing (`landing.ts`), the project picker's Switch and New (`project-picker.ts`) and a project switch on another tab all go to `/projects/<id>/home`. The frame's home link goes there too when a book is open (`homeHrefOf` in `app-frame.ts`; `HOME_HREF` is gone). Explicit `to` targets are unchanged.
- **D3 The step rule is a pure function.** `nextStepIndex` and `homeSteps` in `home-steps.ts` take the facts (`assistant`, `words`, `conversations`, `pending`) and nothing else. A count is `undefined` while unknown. The walk over steps 1 to 3 stops at the first unknown fact, so an unknown fact highlights nothing that depends on it. Steps 4 and 5 are never done (`home-steps.spec.ts`, H1 to H10, including a sweep of every combination of facts).
- **D4 One state for the book.** `BookState` (`book-state.ts`, root-provided) reads the manuscript, the suggestions, the conversations and the genre pack for the open project. Each read has a generation and a request counter, so a reply for an earlier project or request is dropped. It re-reads when the open project changes (a project switch moves the URL, and the state follows it), on `files-changed`, `pending-*` and `run-started`/`run-ended` events of the book, and on each reconcile tick. A failed read keeps its error state; `refresh()` is the retry.
- **D5 Chapter titles are read per file.** The manuscript view has no title, so `BookState` reads each chapter's file, keeps the first heading (`chapter-title.ts`; front matter and fences are skipped), and falls back to the name. Titles are cached and dropped for a changed file or a reconcile tick. At most four reads run at once.
- **D6 Reading text is the page's own read.** `writing-page.ts` reads the chapter through the file API. The previous read is unsubscribed when the chapter changes, and `takeText` drops any reply whose path is no longer on screen. A refresh keeps the current text until the new text arrives, so the page does not blank on each event. The page does not show the heading twice: when the text has its own `# ` heading, the page shows that heading and no separate title.
- **D7 Suggestion chips.** `writing-prompts.ts` picks the wording from the genre pack: `fiction`, `nonfiction`, or the general wording for any other pack or none. A chip sets the `ChatDraft` text; the chat panel puts it in the message box (`draft` input), and nothing is sent until Send.
- **D8 One chat.** `chat-panel.ts` holds all the chat logic; `chat-page.ts` is a thin wrapper around `<app-chat-panel />`. `embedded` removes the settings sheet and the conversation list and adds New conversation and a link to the full chat. `agent-loop.routes.ts` is the only export the Studio imports (ESLint boundaries). `chat-page.spec.ts` is unchanged and passes.
- **D9 One aside for both device classes.** The assistant is one `<aside>`, shown or hidden. On a phone it is a dialog sheet (`role="dialog"`, `aria-modal`, `CdkTrapFocus` while open). One element means the chat keeps its state when the device class changes.
- **D10 Focus and panels.** Focus is a `signal` with `aria-pressed`. On a tablet and a computer it hides the outline and the assistant (`[hidden]`, with a rule so `display` cannot override it). On a phone the button is not rendered.
- **D11 Phone sheet focus.** `openSheet` and `closeSheet` move focus with `afterNextRender({ injector })`: to Close on open, back to Ask on close. The `.scrim` closes on click; `keydown.escape` on the aside closes.
- **D12 Phone sheet sizing.** Found in e2e: the base `.assistant` rule's `top: 72px` stayed on the fixed sheet, so it was pinned top and bottom and covered the top bar; its `max-height` also excluded the padding. The phone rule now sets `top: auto` and `box-sizing: border-box` (`writing-page.ts` styles).
- **D13 Embedded message box at 16 px.** The chat's textarea inherits its font, which can be below 16 px on a phone and makes iOS zoom. `chat-panel.ts` sets `1rem` on the embedded textarea only; the full chat page keeps its style.
- **D14 Palette chapters without a bundle cost.** `PublishedPlaces` (`shell/places.ts`) is the shell's holder; the composition root provides `EXTRA_PLACES` from it (`app.config.ts`). `BookState` publishes `Chapter: <title>` entries (icon `menu_book`, minimum class phone) that open `writingPath(project, path)`. The app initializer starts the Studio from a dynamic import (`studio-boot.ts`), so its code is a lazy chunk. The initial bundle grew by the shell's additions only.
- **D15 Shared test fakes.** `testing/book-fakes.ts` answers file reads by their `path` parameter (the shell's fake cannot tell them apart), can hold any route or file until a test releases it (the stale-reply tests), and seeds a book's reads with the chat panel's load reads.
- **D16 Test seam.** Behaviour is tested through rendered routes (`RouterTestingHarness` on `APP_ROUTES`, or `renderFrame` for the palette and the events), with the shell's fakes. The contract copies are checked against the contract schemas (`studio-contract.spec.ts`).
- **D17 Styles.** Colours come from `var(--mat-sys-*)`, so light and dark follow the theme. Phone sizes use `dvh` and `env(safe-area-inset-bottom)`.
- **D18 Composer colour.** Found in the screenshots: the embedded chat's composer was `surface` on a `surface-container-high` sheet, so it read as a second panel. The composer now takes `--chat-composer-surface` when a host sets it, and the phone sheet sets it to its own colour (`chat-panel.ts`, `writing-page.ts`). The desktop column keeps `surface`.
- **D19 Assistant check on Home.** The Home shows "Checking the assistant…" until the readiness read settles. With no model set, the API lists the provider's models to resolve one, and in the e2e library that call fails after 3 to 5 s, so the step then reads "Could not check the assistant." with Try again. This is the designed unknown state, not a hang; the screenshots wait for it.

## 2. Spec changes

Every existing unit or e2e spec this unit changed, what changed, and why. Tests not listed here are unchanged, and `chat-page.spec.ts` is unchanged.

### Unit: changed
- `shell/app-frame.spec.ts`: `homeOf` selects `app-frame a.home` (the link's target now varies). F7 is renamed "with no book open, the home link goes to the landing path" (`/`). New F7b: with book `b1` open, the link goes to `/projects/b1/home`.
- `shell/go-anywhere.spec.ts` G7: the expected place labels include "Home: what to do next" and "Read my chapters" (the two new project routes).
- `shell/landing.spec.ts` C1: the landing for an active project goes to `/projects/a/home`.
- `shell/project-switch-follow.spec.ts`: the title reads "…to the project Home"; the expected URL is `/projects/c/home`.
- `shell/project-route.spec.ts`: the `it.each` for an invalid `to` reads "Go goes to the active project's Home"; Go and Switch expect `/projects/a/home` and `/projects/b/home`. The other route tests (Go to `/projects/a/chat`, `to=/review`) are unchanged.
- `shell/markdown-preview.spec.ts` "renders from the string alone": the shell's boot reads (the active-project read, which the Studio's state shares) are the only requests allowed; the preview itself makes none. The SSE stub gains `stream` and `reconcile$`, which the boot's subscribers call (the fix that followed the first run, where the boot threw and vitest reported unhandled errors).
- `features/project-store/project-picker.spec.ts`: the stub at `projects/:projectId/home` is `HomeStub` (was the chat stub). P2 (New) and P5 (Switch) expect the Home URL.
- `features/setup-auth/setup-page.spec.ts` C1b and W1: the landing for an active project expects `/projects/a/home`.

### Unit: new
- `features/studio/studio-contract.spec.ts` (S1 to S5): each copy agrees with its contract schema on valid and invalid samples; the event helpers read the files-changed data; the routes are the contract routes.
- `features/studio/home-steps.spec.ts` (H1 to H10): completion, the next step, unknown reads, and a sweep over every fact combination.
- `features/studio/chapter-title.spec.ts` (T1 to T7): the first heading after front matter, fences, a closing `...`, a BOM, level two, closing marks and attributes, the file name fallback, an empty heading.
- `features/studio/home-page.spec.ts` (HP1 to HP9): the hero, the steps and their highlight, loading, the failed manuscript read with retry, the empty book, the failed suggestions read with retry, a failed assistant check, and the links.
- `features/studio/writing-page.spec.ts` (W1 to W19): the outline, the reading page and its title, `?path=`, a failed chapter read with retry, the empty book, a changed file and a reconcile tick, a stale reply, Edit this page, Focus, the suggestion chips and the genre wording, the warning and the suggestions link, and on a phone the chips, the reading-only note, the sheet (dialog, focus, Escape, backdrop, Close, the focus trap) and the scroll into view.
- `features/studio/writing-chat.spec.ts` (C1 to C7): the embedded panel's controls, a send, streamed tokens, a tool card, Stop, a refused start, New conversation, and a chip that is sent only on Send.
- `features/studio/book-state.spec.ts` (B1 to B5): the palette's chapters and their target, a project switch, a changed heading, a suggestion event, and a finished run.

### e2e: changed
- `specs/shell-polish.e2e.ts`: the Alt+] sequence from About goes Home, Read my chapters, Ask the assistant, Review suggestions; Alt+[ returns to the chat.
- `specs/shell-a11y.e2e.ts`, `specs/shell-phone.e2e.ts`, `specs/review-phone.e2e.ts`, `specs/nav-phone.e2e.ts`, `specs/history-phone.e2e.ts`, `specs/search-phone.e2e.ts`: a switch from the picker lands on `/home`. Pages that open `/chat` by URL are unchanged.
- `specs/journey.e2e.ts`: a new project from a sample lands on `/home`.
- `specs/nav-phone.e2e.ts`, `specs/shell-a11y.e2e.ts` (focus order), `specs/phone-toolbar.e2e.ts`, `specs/setup-phone.e2e.ts`, `specs/pwa.e2e.ts`, `specs/journey.e2e.ts`: the home link is found by its class `a.home`, because its target is the open book's Home (was `a[href="/"]`, which is right only with no book open).

### e2e: new
- `specs/studio-phone.e2e.ts`: at 390 by 844, a switch opens Home; Home shows the book and the steps with no sideways scroll; Continue writing opens the writing view, reading only; a chip opens the second chapter; Ask opens the sheet (dialog, focus on Close), Escape closes it and focus returns to Ask; Close and the backdrop each close it.

## 3. Verification

Commands run from the worktree root, with `NG_BUILD_MAX_WORKERS=1` for the build.

- **Lint:** `npm run lint` exits 0 (ESLint for every workspace, the examples and packs lint, and `prettier --check .`).
- **Unit:** `npm test -w @bbartolome/scriba-web` exits 0: 97 test files, 697 tests. At the SHL-25 base the suite had 632 tests, so this unit adds 65 (64 new, F7b added). No test was removed.
- **Build:** `NG_BUILD_MAX_WORKERS=1 npm run build` exits 0. Initial bundle: 669.43 kB raw and 162.79 kB transfer before this unit (`/tmp/shl-26-build-before.log`, at the base), 670.43 kB and 163.11 kB after (`/tmp/shl-26-build-4.log`). The Studio's pages and the chat are lazy chunks: `writing-page` 15.18 kB, the Home chunk 8.68 kB and the chat chunk 28.86 kB, each a separate file that `main` does not reference. The strings of the Studio and the chat are not in the main chunk. The budget warnings (initial over 500 kB, and the two ESM notices for zod and the setup-auth contract chunk) appear in the base build too. No `anyComponentStyle` warning is reported.
- **e2e:** see the table in section 4.
- **Screenshots:** see section 4.

## 4. Results of the checks

### e2e
The touched specs, run with the API on `SCRIBA_E2E_PORT=18081`, Playwright traces off. The first run of the touched specs (before the selector and sheet fixes) had three failures in nav-phone and shell-a11y; they were the home-link selector and are fixed. The run recorded below is the final one.

| Spec | Passed |
|---|---|
| `shell-polish.e2e.ts` | 1 |
| `shell-a11y.e2e.ts` | 2 |
| `shell-phone.e2e.ts` | 1 |
| `review-phone.e2e.ts` | 1 |
| `nav-phone.e2e.ts` | 3 |
| `history-phone.e2e.ts` | 1 |
| `search-phone.e2e.ts` | 1 |
| `journey.e2e.ts` | 1 |
| `phone-toolbar.e2e.ts` | 1 |
| `setup-phone.e2e.ts` | 2 |
| `pwa.e2e.ts` | 4 |
| `studio-phone.e2e.ts` (new) | 1 |
| **Total** | **19 passed, 0 failed** (exit 0, 1.0 min; `/tmp/shl-26-e2e-final.log`) |

The axe runs in `shell-a11y` report only non-blocking moderate findings in the tool-call card (heading order and landmark uniqueness in the arguments section); they come from the tool-call card, which this unit does not change, and do not fail the spec.

### Screenshots
Taken by a throwaway spec (deleted, not committed) that waits for the assistant check to settle before each shot. The check takes 3 to 5 s in the e2e library, and the step then reads "Could not check the assistant." with Try again (D19).

At 390 by 844, light and dark:
- `/tmp/shl-26-shots/390x844-light-home.png`, `/tmp/shl-26-shots/390x844-dark-home.png`: the hero, the five steps, Try again for the failed check.
- `/tmp/shl-26-shots/390x844-light-write.png`, `/tmp/shl-26-shots/390x844-dark-write.png`: the chip row, the reading-only note, the chapter.
- `/tmp/shl-26-shots/390x844-light-sheet.png`, `/tmp/shl-26-shots/390x844-dark-sheet.png`: the assistant sheet over the page.

At 1280 by 800, light and dark:
- `/tmp/shl-26-shots/1280x800-light-home.png`, `/tmp/shl-26-shots/1280x800-dark-home.png`
- `/tmp/shl-26-shots/1280x800-light-write.png`, `/tmp/shl-26-shots/1280x800-dark-write.png`

Defects the shots found and that were fixed: the phone sheet covered the top bar (D12); the sheet's composer showed as a second panel (D18). The first look at Home was taken before the assistant check settled and showed "Checking the assistant…" (D19); it was a timing issue in the shot, not a stuck state.

### Not verified
- Real devices: no iOS or Android device was used. The sheet's safe-area inset and the 16 px rule are checked in CSS and in a 390 by 844 viewport only.
- Real model: the embedded chat runs against the test double of the API; no model answered.
- Browser: the cached Playwright Chromium was used (the default lookup). `/opt/pw-browsers/chromium` named in the brief does not exist on this machine, and `playwright install` was not run.
