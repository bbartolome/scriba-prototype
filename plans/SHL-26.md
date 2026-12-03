---
id: SHL-26
status: done
---
# SHL-26 plan — Home and writing view

Unit: `units/SHL-26-home-writing-view.md`. Module: `modules/shell.md` ("The Studio (SHL-26)" and the route table). Branch `unit/SHL-26`, worktree `scriba-prototype-wt/shl-26`. The unit began on SHL-25 at `ad9b84a` and was rebased onto SHL-25's reworked tip, `ce7a2e9`, which is its base now.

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
- **D19 Assistant check on Home.** The Home shows "Checking the assistant…" until the readiness read settles. With no model set, the API lists the provider's models to resolve one. In the e2e library Ollama is unreachable, so that call fails with `PROVIDER_UNREACHABLE` after about 2 s, and the step then reads "The assistant cannot answer until this works." and is the next step (D20). This is a designed state, not a hang.
- **D20 One readiness, shared.** The Home and the writing view read the shell's `AssistantReadiness` through the shell barrel. Neither classifies errors itself. Since SHL-25 the four codes `PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED` and `PROVIDER_MODEL_NOT_FOUND` are "not connected" (`NOT_CONNECTED_CODES`): step 1 is the next step and the writing view shows its warning. Any other failure is "unknown": the Home says "Could not check the assistant." with Try again, and the writing view shows no warning. `answered`, which SHL-26 added to the service, tells a settled unknown from a check in flight.
- **D21 Warning colour.** The writing view's "not connected" warning uses the secondary roles. The theme maps the tertiary palette to a saturated blue, which read as a solid block in dark mode (`writing-page.ts`).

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
- `features/studio/writing-page.spec.ts` W12: now `it.each` over the four not-connected codes (`PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED`, `PROVIDER_MODEL_NOT_FOUND`); it was one case with `PROVIDER_NOT_CONFIGURED`. The first case is the one it was.
- `features/studio/book-state.spec.ts`: the three `openGoAnywhere()` calls are awaited, since the palette loads on first use (SHL-25). No test changed.

### Unit: new
- `features/studio/studio-contract.spec.ts` (S1 to S5): each copy agrees with its contract schema on valid and invalid samples; the event helpers read the files-changed data; the routes are the contract routes.
- `features/studio/home-steps.spec.ts` (H1 to H10): completion, the next step, unknown reads, and a sweep over every fact combination.
- `features/studio/chapter-title.spec.ts` (T1 to T7): the first heading after front matter, fences, a closing `...`, a BOM, level two, closing marks and attributes, the file name fallback, an empty heading.
- `features/studio/home-page.spec.ts` (HP1 to HP11): the hero, the steps and their highlight, loading, the failed manuscript read with retry, the empty book, the failed suggestions read with retry, a failed assistant check, the links, the four not-connected codes (HP10: step 1 is next, no alert, the other steps still say what they know), and the page while the assistant check is pending (HP11: the rest of Home is usable, nothing is highlighted, and the answer then completes step 1).
- `features/studio/writing-page.spec.ts` (W1 to W19, and W12b): the outline, the reading page and its title, `?path=`, a failed chapter read with retry, the empty book, a changed file and a reconcile tick, a stale reply, Edit this page, Focus, the suggestion chips and the genre wording, the warning and the suggestions link, and on a phone the chips, the reading-only note, the sheet (dialog, focus, Escape, backdrop, Close, the focus trap) and the scroll into view. W12b: a failed check for another reason shows no warning.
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

Commands run from the worktree root on the final tree, with `NG_BUILD_MAX_WORKERS=1` for the build.

- **Rebase:** `git rebase unit/SHL-25` stopped at its first pick with "Your local changes to the following files would be overwritten by merge" for two files, although the tree was clean and `git merge-tree` found no conflict for that pick. The nine commits were then applied in order with `git cherry-pick` on a detached HEAD, and `unit/SHL-26` was reset to the result (`git checkout -B unit/SHL-26`). The history is the same as a rebase would give. The cause of the rebase stop is not established. Conflicts resolved: `shell/assistant-readiness.ts` (SHL-25's classification kept, `answered` added on top) and `modules/shell.md` (SHL-25's frame text kept, the readiness and home-link wording changed).
- **Lint:** `npm run lint` exits 0 (ESLint for every workspace, the examples and packs lint, and `prettier --check .`). The first run on the rebased tree failed only on Prettier formatting of two spec files, which were then formatted.
- **Unit:** `npm test -w @bbartolome/scriba-web` exits 0: 98 test files, 724 tests, all passing. SHL-25's tip has 91 files and 650 tests (its plan), so this unit adds 7 files and 74 tests. No test was removed. The 65 from the first pass are joined by 9 added on the rebased branch (W12 and W12b, HP10 and HP11).
- **Build:** `NG_BUILD_MAX_WORKERS=1 npm run build` exits 0. Initial bundle: 577.61 kB raw and 147.41 kB transfer at SHL-25's tip (SHL-25's unit records these), 578.99 kB and 147.69 kB after (`/tmp/shl-26-build-final.log`), so this unit adds 1.38 kB raw and 0.28 kB transfer. The figures from before the rebase (669.43 kB at `ad9b84a`) are superseded. The Studio's pages and the chat are lazy chunks: `writing-page` 15.18 kB, the Home chunk and the chat chunk are separate files that `main` does not reference. The Studio's and the chat's strings are not in `main`; "Home: what to do next" is, because it is the eager nav label of the route data. No component-style warning is reported. The initial-budget warning (500 kB) was already in SHL-25's build.
- **e2e:** the full suite on the final tree, below.
- **Screenshots:** see section 4.

## 4. Results of the checks

### e2e
The full suite on the final tree, with the API on `SCRIBA_E2E_PORT=18081` and Playwright traces off, using Playwright's cached Chromium (`SCRIBA_E2E_CHROMIUM` unset): **46 passed, 1 skipped, 0 failed**, exit 0, 1.5 min (`/tmp/shl-26-e2e-full-2.log`). The skipped test is the 150-node measurement in `graph-large`, which runs only with `SCRIBA_E2E_MEASURE=1`. SHL-25's run had 46 tests (45 passed, 1 skipped); this unit adds `studio-phone.e2e.ts`, which passes. An earlier run of the twelve touched specs before the rebase also passed (19 tests).

The axe runs in `shell-a11y` report only non-blocking moderate findings in the tool-call card (heading order and landmark uniqueness in the arguments section); they come from the tool-call card, which this unit does not change, and do not fail the spec.

### Screenshots
Taken on the final tree by a throwaway spec (deleted, not committed). It waits for the assistant check to settle before each shot. The check settles in about 1.8 s in the e2e library, with step 1 reading "The assistant cannot answer until this works." and marked Next (D19, D20). The writing view shows "The assistant is not connected yet. Set one up."

At 390 by 844, light and dark:
- `/tmp/shl-26-shots/390x844-light-home.png`, `/tmp/shl-26-shots/390x844-dark-home.png`: the hero, the five steps with step 1 next.
- `/tmp/shl-26-shots/390x844-light-write.png`, `/tmp/shl-26-shots/390x844-dark-write.png`: the chip row, the reading-only note, the chapter.
- `/tmp/shl-26-shots/390x844-light-sheet.png`, `/tmp/shl-26-shots/390x844-dark-sheet.png`: the assistant sheet over the page, with the warning.

At 1280 by 800, light and dark:
- `/tmp/shl-26-shots/1280x800-light-home.png`, `/tmp/shl-26-shots/1280x800-dark-home.png`
- `/tmp/shl-26-shots/1280x800-light-write.png`, `/tmp/shl-26-shots/1280x800-dark-write.png`

Defects the shots found and that were fixed: the phone sheet covered the top bar (D12); the sheet's composer showed as a second panel (D18); the dark-mode warning was a saturated blue block (D21). The first look at Home, in an earlier pass, was taken before the assistant check settled and showed "Checking the assistant…" (D19); that was a timing issue in the shot.

### Not verified
- Real devices: no iOS or Android device was used. The sheet's safe-area inset and the 16 px rule are checked in CSS and in a 390 by 844 viewport only.
- Real model: the embedded chat runs against the test double of the API; no model answered. The e2e library's default provider is unreachable, so the not-connected path is exercised against the real API in the screenshots. The four not-connected codes are checked in unit tests (HP10, W12), not against a real Ollama or another real provider.
- Browser: the cached Playwright Chromium was used (the default lookup). `/opt/pw-browsers/chromium` named in the brief does not exist on this machine, and `playwright install` was not run.

## 5. Rework after the review of dc3a350

A fresh review of `dc3a350` found nine problems. Each was fixed in its own commit on `unit/SHL-26`, with no history rewrite. Three follow-up items came after the first pass: the landscape composer, the chip shape, and this record. The numbers in sections 3 and 4 are from before the rework; the figures below replace them.

| Item | Fix | Commit | Check |
|---|---|---|---|
| 1 Landscape phone, 844 by 390 | Phone styles follow the `.phone` class, not a width query | `30ee3c4` | `studio-phone.e2e.ts`, landscape case |
| 2 Switch shows the previous book | The book is read only while it is the active one; `project-switched` re-reads, even for the same id, and bumps the generation | `f6d5b38` | `book-state.spec.ts` B6, B7 (both fail on the old code) |
| 3 Tablet reading 0 px | One column below 1040 px; the reading keeps at least 420 px | `8dc6e60` | `studio-tablet.e2e.ts` at 768 by 1024 and 600 by 960 |
| 4 Wide agent diff | `.chat` and turns are `minmax(0, 1fr)`; the diff scrolls in its own box | `eb5a506` | `chat-page.spec.ts` V5 |
| 5 Phone sheet focus, Escape, scroll | Escape at document level while open; `tabindex="-1"` on the aside; focus back into the sheet after Send or a tap; page scroll locked while open | `c575ace` | `writing-page.spec.ts` W20 to W22; landscape e2e |
| 6 `?path` that is not a chapter | "Chapter not found." with a link to the first chapter; a project change drops the path | `daf2ee3` | `writing-page.spec.ts` W23 to W26 |
| 7 Assistant column scroll | `max-height: calc(100dvh - 88px)`, `overflow: auto`; the latest turn kept in view | `aa2a08e` | W27; `studio-desktop.e2e.ts` (new) |
| 8 "Pick up where you left off" | The last chapter is remembered per project (`last-chapter.ts`, guarded); Continue writing opens it, else the first chapter | `9606187` | `home-page.spec.ts` HP2 to HP4; `writing-page.spec.ts` W28 |
| 9 Chapter title | One front-matter stripper (`shell/front-matter.ts`) shared with `MarkdownPreview`; the title is the first depth-1 heading from the `marked` lexer, as plain text; `marked` 18.2.0 is a web dependency | `dbe9d65` | `front-matter.spec.ts` F1 to F6; `chapter-title.spec.ts` T8 to T12 |
| Test isolation | The Home spec clears `localStorage` per test | `daf5d55` | `home-page.spec.ts` |
| A Landscape composer over the New conversation row | Under `max-height: 500px`, inside the phone sheet, the embedded composer is static through `--chat-composer-position` | `90bdd19` | `studio-phone.e2e.ts`: New conversation uncovered at its top, middle and bottom edges |
| B Chapter chips read "1One" and render near-circular | Chips are pills 44 px tall (`box-sizing: border-box`), a flex row with the number and title spaced; phone chips are border-box too | `0d259f9` | `studio-tablet.e2e.ts`: chip 44 px or less and wider than tall, gap of at least 4 px |

Decisions added by the rework:
- **D22 Short phone sheet.** Under `max-height: 500px` the sheet's composer scrolls with the chat instead of sticking (`writing-page.ts`, `chat-panel.ts`). The sheet is 88dvh and on a 390 px high landscape phone its content is taller, so the sticky composer covered the New conversation row. Send sits at the bottom edge there and is reached by scrolling the sheet. Portrait keeps the sticky composer (D18).
- **D23 Chapter chips are pills.** The chip's 44 px minimum was content-box, so with its padding and border it rendered 66 px tall and nearly square, and the `display: block` tablet rule dropped the number's gap. Border-box sizing and a flex row fix both.
- **D24 Escape at document level.** While the sheet is open, Escape closes it wherever focus is. This supersedes D11's `keydown.escape` on the aside, which a Send or a tap on text could take focus away from.

Verification on the final tree (`0d259f9` plus this record):
- `npm run lint`: exit 0, including `prettier --check .`.
- `npm test -w @bbartolome/scriba-web`: exit 0, 99 files, 751 tests pass. No unit test was added in the last items; their checks are in e2e.
- `NG_BUILD_MAX_WORKERS=1 npm run build`: exit 0. Initial bundle 579.09 kB raw and 147.67 kB transfer (`main` 254.37 and 58.31). Before items A and B it was 579.09 and 147.63; at SHL-25's tip 577.61 and 147.41.
- Full e2e before items A and B: 50 passed, 1 skipped, exit 0 (46 and 1 before the rework; the four new cases are the tablet pair, the desktop case and the landscape phone case). After A and B: `studio-phone`, `studio-tablet` and `studio-desktop` pass, 5 cases. The other specs were not re-run after A and B: A changes the composer only under the phone sheet's short-screen rule, and B changes only the Studio's chips.
- Screenshots (throwaway spec, deleted, not committed): `/tmp/shl-26-shots/landscape-sheet.png` (844 by 390, the sheet) and `/tmp/shl-26-shots/tablet-writing.png` (768 by 1024, the writing view). Both viewed. The sheet shows the New conversation row and the "Send an intent" line uncovered, with Send at the bottom edge. The chips are pills with the number spaced from the title.

Open after the rework:
- The Home heading uses `ActiveBook.title`, which updates on `project-switched`, so the old title can show briefly after a switch.
- Only Continue writing resumes the remembered chapter; the step links still open the first chapter.
- The tablet e2e was not run against the pre-fix build.
- jsdom applies `@media` rules at 1024 px, so the non-phone width checks are in e2e only.
- The unit's front matter names `unblocks: [SHL-27]`. SHL-27's unit is on the sibling branch `unit/SHL-27`, not in this worktree.
