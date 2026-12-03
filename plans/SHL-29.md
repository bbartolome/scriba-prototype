---
id: SHL-29
status: done
---
# SHL-29 plan — the project pages match the new design, phone first

Unit: `units/SHL-29-project-pages-restyle.md` (the decisions, the scope, and the acceptance criteria with the tests that check them). Module: shell (the shared project controls in `shell/project-controls.ts`). Milestone M7, phase `phase:studio`, blocked by SHL-28. Branch `unit/SHL-29`, worktree `scriba-prototype-wt/shl-29`, rebased onto `unit/SHL-28` (`fc0ff87`), which SHL-28 reworked after review.

## 1. Decisions

- **D1 One set of controls.** `PROJECT_CONTROL_STYLES` (`shell/project-controls.ts`) is included in every project page's component styles. It sets the native fields to Material tokens, gives every link, button, field and `tabindex` element a focus ring in `--mat-sys-primary`, and on a phone sets the field height and the button-toggle height to 44 px. The field text is 14 px on a computer and 16 px on a phone, set by the same string (D13). The 44 px Material buttons and switches on a phone come from the app-wide phone rules in `styles.css` (SHL-28). Plain links use `--mat-sys-primary`, but not Material button links, which keep their own colour. Buttons are Material buttons: the section's main action is `filled`, the rest `outlined`.
- **D2 The phone class is CDK's handset query.** `PHONE_QUERY` is `Breakpoints.Handset`, so a landscape phone (844 by 390) takes the phone sizes, which a width query alone would miss. Unit test `P1` ties the constant to CDK. Behaviour still comes from `DeviceClassService`. SHL-28's `styles.css` uses the same query.
- **D3 Files on a phone.** The open file is read only and sits above the list (`order: -2` on a phone, with the file's version history at `order: -1`, D13), under "Reading only on a phone. Edit on a tablet or computer." The preview takes focus when the open file changes, and "All files" returns focus to the list. Tablet and desktop keep their layout and focus.
- **D4 The diff wraps for everyone.** `shell/diff-view.ts` turns on CodeMirror's line wrapping for every side and both layouts. The editable proposed side still edits, and accept and reject still send the text the author sees.
- **D5 The review heading.** Each group is titled by its origin ("Assistant suggestions" or "Story map suggestions") with the local medium date. The date is formatted with `Intl`, not Angular's date pipe, because the pipe pulled the locale code into the initial bundle (D9). The run id and the story map output node are the secondary line.
- **D6 An empty book has a working next step, with no new feature.** The agent's `write_file` proposes a `create` change for a new file. Nothing is written until the author accepts it in Review. Home says "Ask the assistant to write the first one, then accept its suggestion in Review" and links "Ask for the first chapter" to the writing view, which puts the request in the message box (and opens the sheet on a phone). Without a connected model, both pages say so and link to AI models (`/providers`).
- **D7 Manuscript and story maps.** Each export field is a row of its label and its input, which wraps below the label on a phone. A body row is one line on tablet and desktop (name, status and part, words). On a phone the name takes its own line, and the selects and words sit under it. The drag grip is hidden on a phone, where the rows are read only. The story maps list's create form is a row of labels and fields. A story map is a row, and its name is a 44 px target on a phone. The larger-screen page's link is a Material button.
- **D8 The file editor's Save is a Material button.** It is in the shared `shell/markdown-editor.ts`, so the files page gets it, and it is 44 px on a phone.
- **D9 Initial bundle.** The review's `DatePipe` import pulled `@angular/common`'s date and locale code into the shell's initial chunk (about 10 kB). Replacing it with `Intl` removed that. What remains is the shared controls and the larger-screen page.
- **D10 Changed tests, all deliberate.** The new spec `e2e/specs/project-pages.e2e.ts` covers the four pages at 390 by 844 and 844 by 390, the empty book, and the screenshots. Updated: `review-page.spec.ts` R1 (titles, sources, date), `home-page.spec.ts` HP6, `writing-page.spec.ts` W5, `e2e/specs/graph-recipe.e2e.ts` (the heading is the title plus a secondary line, as R1 already expects). `e2e/specs/graph-canvas.e2e.ts` scrolled a handle into view before measuring it, because the canvas controls were 40 px Material buttons below a long palette. The rework (D13) made the canvas start on the screen, so that scroll is gone. New: `project-controls.spec.ts` P1, `files-page.spec.ts` T13 and T14, `diff-view.spec.ts` W1 and W2, `home-page.spec.ts` HP6b, `writing-page.spec.ts` W5b and W5c, the mock scenario `e2e/fixtures/mock-openai/scenarios/write-first-chapter.json`.
- **D11 Screenshots after the fixes.** The first screenshots showed: a cramped manuscript form (labels run into fields), a body row with a stray `::` grip on a phone, unstyled story map rows, and an empty-book note cut off at the right edge on a phone. All four are fixed (D7, D8, D1 and the writing-page note). The story maps and the empty-book home are checked after the assistant's readiness settles.
- **D12 Reconciled with SHL-28's phone rules.** After the rebase, `styles.css` (SHL-28) holds the app-wide phone rules: 16 px for inputs, selects and textareas, and 44 px for Material buttons and switches, on the handset query. `PROJECT_CONTROL_STYLES` no longer repeats them. It keeps the two things they do not cover, the 44 px phone height of native fields and of button toggles. Its field rule sets the font family and not a `font` shorthand, because a shorthand there reset the size and beat the global 16 px (the project-pages field checks caught it). The rework sets the sizes in the string itself (D13).
- **D13 Rework after the final review (`875a305`).** The reviewer's screenshots showed the canvas below the fold (the palette was one row per tool, and the canvas started at y 750 at 1280 by 800), touching controls with no gap, version history under the whole list on a phone, field text at the browser's 13.33 px on a computer, the run-together text of the issues, findings and grounding line, and a second tap for Home's first-chapter request. The fixes:
  - The palette, the canvas issues and the controls wrap with 8 px between them. A tool's description is its button's `title`. The canvas starts at y 312 at 1280 by 800 and at y 408 at 768 by 1024, and `graph-canvas.e2e.ts` asserts both. The scroll into view is gone from `centreOf`, and criteria 2 and 3 pass without it.
  - On a phone the open file is first (`order: -2`), its version history second (`order: -1`), and the list last. `project-pages.e2e.ts` checks the order in portrait and in landscape, where the three share a row, so the check is that none is below the list's top.
  - The rows that touched at 0 px have a flex layout with 8 px between items: the manuscript's export buttons and snapshot input and button, the snapshot rows, the preflight findings, the run dialog's fields and Start and Cancel, the version history's confirmation, the writing view's empty note and its "Ask for the first chapter" button, and the review's grounding line.
  - The shared field rule sets the family and the size, 14 px (`--mat-sys-body-medium-size`) on a computer and 16 px on a phone.
  - Home's "Ask for the first chapter" links to `/projects/:id/write?ask=first-chapter`. The writing view puts the request in the message box when it opens, then removes the query. The writing view's own button is unchanged. `writing-page.spec.ts` W5d and `home-page.spec.ts` HP6 check this.

## 2. Commits (oldest first, on top of `unit/SHL-28` at `fc0ff87`)

- `1a412f1` files page on a phone: the open file first, Reading only on a phone, a way back
- `2e04821` the diff view wraps long lines, so a suggestion's prose reads on a phone
- `cfb225a` the review list has a readable heading, a local date and the run id as secondary text
- `8834bef` the manuscript and its panels use the shared controls
- `97bcc12` the story maps list, canvas and run dialog use the shared controls
- `8f8c10b` an empty book says what to do: ask the assistant, then accept in Review
- `76847f7` the larger-screen page's link is a Material button
- `484a7a6` the shared controls set the 44 px toggles, and the diff view uses them
- `fef1944` the export and snapshot buttons are Material buttons
- `4b7c473` a story map row is a 44 px touch target on a phone
- `ef49a90` the writing page's duplicate rules fit the 4 kB budget
- `26d366c` the project pages e2e checks phone controls, the file preview, the diff wrap and the empty book
- `9cd707e` the review's heading date is formatted with Intl, which keeps the date pipe out of the initial bundle
- `a360365` the manuscript's export fields and body rows lay out as rows
- `e15011c` the story maps list and its create form lay out as rows, with the theme's link colour
- `580ff6e` the file editor's Save is a Material button, and plain links use the primary token
- `7fdf5ef` the empty book's note wraps on a phone, and its links use the primary colour
- `2f7e0d8` format the diff view spec
- `f0a2a61` the screenshots wait for the readiness check, and the empty-book test runs last
- `feb646f` the canvas scrolls a handle into view, and the recipe specs expect the review's new heading
- `bddc683` docs: the unit records the project pages' decisions and their tests
- `d535dbe` the shared phone rules leave the 16 px text and 44 px buttons to `styles.css`
- `bef9186` the shared field rule sets no font size, so `styles.css`'s 16 px reaches a phone
- `cda4e5e` on a phone a body row's name takes its own line
- `875a305` the last commit of the first pass: this plan and the unit (`docs(SHL-29)`)

The rework after the final review (`875a305`), oldest first:

- `d3972fb` the canvas's palette and controls wrap, so the canvas starts on the screen
- `38b0b75` on a phone an open draft's version history reads above the list
- `c9652bd` the controls and rows that touched keep 8 px apart
- `b2db801` project fields are 14 px on a computer and 16 px on a phone
- `9624757` Home's first-chapter link puts the request in the message box
- `34af1f2` the project pages e2e checks the history order, the ask link and the canvas shot
- the docs commit of the rework: this plan and the unit (`docs(SHL-29)`)

Before the rebase the branch sat on `34b2a18`, with the same content under other hashes (`cc662da` through `3bf9a43`). The rebase was done with `git rebase --onto unit/SHL-28 34b2a18 unit/SHL-29`. The conflicts were in `writing-page.ts`, where SHL-28 had already merged the same phone outline and chapter rules. The SHL-28 side was kept, and the empty-book note rule was added to it. A backup of the pre-rebase branch is `backup/SHL-29-pre-rebase`.

## 3. Checks (final code, the rework on `875a305`)

- **Web unit tests.** `npm test -w @bbartolome/scriba-web`: 105 files, **848 tests**, all pass (exit 0). The rework adds `writing-page.spec.ts` W5d (Home's query puts the request in the message box and leaves the URL).
- **Lint.** `npm run lint -w @bbartolome/scriba-web`: exit 0. Prettier is clean on the changed files.
- **Build.** `NG_BUILD_MAX_WORKERS=1 npm run build`: exit 0. Initial total **581.83 kB** (was 581.77 kB before the rework; the canvas's lazy chunk is 224.23 kB). No component-style budget warning. The remaining warnings are the initial 500 kB budget and the three "is not ESM" warnings from the contracts package, which the base also prints.
- **E2E, full suite** (`SCRIBA_E2E_PORT=18087`, one worker): 73 tests, **68 passed, 0 failed, 5 skipped**. The skips are `graph-large` (runs only with `SCRIBA_E2E_MEASURE=1`) and the four screenshot tests (run only with `SHL_29_SHOTS`), which the run with `SHL_29_SHOTS` set passed (13 of 13 in `project-pages.e2e.ts`). The two new canvas tests (1280 by 800 and 768 by 1024) pass; the canvas's top edge is at y 312 and y 408.
- **Screenshots.** 26 images in `/tmp/shl29-shots2/` from the final tree, named `<screen>-<width>x<height>-<scheme>.png`. Looked at after the rework: the canvas at 1280 by 800 light (the palette is two rows, the controls one row, the canvas starts at y 312), files at 390 by 844 light (the open file, then Version history, then the list; "All files" and "Check grounding" apart), manuscript at 390 by 844 light (export buttons and the snapshot row spaced), and the empty writing view at 390 by 844 light (the button apart from the note).

## 4. Known gaps and unverified

- **Tablet canvas controls.** Not measured at 44 px. The canvas is not a phone page, so its controls take the shared look (40 px on a tablet), and only the phone class was measured.
- **No real AI model.** The empty-book path runs against the mock scenario `write-first-chapter`. The API's `write_file` and accept path are covered by `agent-loop-pending-writes-gate.test.ts` (C1).
- **Manuscript front and back matter.** The headings "Front matter" and "Back matter" have no rows in the test book. This is how the page already worked, and it is not changed.
- **Empty writing view on a desktop.** The Review link is a 44 px link box, so on a desktop it wraps onto its own line after "accept it in". Cosmetic.
- **Files preview focus.** On a phone the preview takes focus when a file opens, so it shows a focus frame. That is the visible focus the brief asks for. It may look like a frame to some readers.
- **Sticky review actions.** In a full-page screenshot the Accept and Reject row sits over the diff, because it is sticky. This is the designed behaviour, not a clipping bug.
- **Field size on desktop.** Resolved in the rework (D13): fields are 14 px on a computer and 16 px on a phone, set by the shared string.
- **Stale comment in graph-touch.** `e2e/specs/graph-touch.e2e.ts` (`revealVflow`, and the `centreOf` scroll it uses at 1024 by 768) says the canvas starts low because the palette is long. The palette is compact now (D13). Those scrolls are not changed here: that spec is outside this rework's scope, and its comment needs a follow-up.
- **Initial bundle budget.** The 500 kB initial budget is exceeded at the base too. Not changed by this unit.
- **Sign-in and readiness timing.** The assistant's readiness check can take several seconds before "The assistant needs an AI model first." appears. The screenshot test waits up to 20 seconds for it.
