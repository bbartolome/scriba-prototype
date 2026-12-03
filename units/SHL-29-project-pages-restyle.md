---
id: SHL-29
title: The project pages match the new design, phone first: Files, Manuscript, Review and Story maps share one set of controls, and an empty book says what to do next
module: shell
phase: phase:studio
milestone: M7
blocked_by: [SHL-28]
parallel_with: []
unblocks: []
---

# SHL-29 — The project pages match the new design, phone first

The pages that SHL-25 to SHL-28 did not restyle (Files, Manuscript, Review and Story maps) get the same controls as the guided screens: Material buttons, fields in Material's tokens, visible focus and selected states, and phone targets of 44 px with 16 px field text, on a phone and on a landscape phone. A reader can open a file on a phone and see it. A suggestion's prose wraps. The review list has a readable heading. A new book with no chapters gives a working next step instead of a dead end. Plan: `plans/SHL-29.md`.

## Why
- A phone author taps a file in the tree and sees nothing change, because the preview starts below the list. The file should appear, with a clear way back to the list.
- The manuscript's buttons and selects are about 21 px tall and touch each other. The review's diff scrolls sideways through prose, so a suggestion is hard to read on a phone.
- A new book has no chapters, and the pages point at the files page, which cannot create a file. The next step has to be something the app can do today.

## Decisions

### One set of controls
- `PROJECT_CONTROL_STYLES` (`shell/project-controls.ts`) is a string of component styles that every project page includes in its own `styles` array. It sizes the fields (native `select`, `textarea` and text inputs) and gives every link, button, field and `tabindex` element a visible focus ring in `--mat-sys-primary`. On a phone it sets fields and button toggles to 44 px tall. A field's text is Material's body size (14 px) on a computer and 16 px on a phone, which the string sets itself, so a phone does not zoom on focus. The 44 px Material buttons and switches on a phone are the app-wide phone rules in `styles.css` (SHL-28), so the string does not repeat them. Light and dark follow `--mat-sys-*`. Each component keeps its own layout.
- The buttons are Material buttons (`matButton`). The primary action of a section is `filled` (Run preflight, Save, Snapshot, Create, Run, Start, Accept), and the others are `outlined`. The version history's selected version is `filled`, so the selected state is visible.
- Fields stay native elements, not `mat-form-field`. Their labels, keyboard behaviour and the specs that query them do not change.
- The shared string is under the 4 kB component budget in each page that uses it. The canvas and the diff view are the largest users.

### The phone class is the CDK handset
- `PHONE_QUERY` is CDK's `Breakpoints.Handset`: a portrait phone under 600 px, or a landscape phone under 960 px. A width query alone would miss a landscape phone (844 by 390). The unit test `P1` ties the constant to CDK.
- The device class (`DeviceClassService`) decides the behaviour (the editor and the reading note). The CSS query decides the sizes, and the two agree on every phone size.

### Files on a phone
- The phone rule of the files page stays: no editor is mounted on a phone, and the open file is read only. The page says "Reading only on a phone. Edit on a tablet or computer." above the file.
- A tap on a file in the tree opens it above the list. On a phone the preview takes `order: -2`, the file's version history `order: -1`, and the list stays last, so a draft's history reads with the file. The preview takes focus, so the file is on screen, and "All files" closes it and returns the focus to the list.
- The focus moves only when the open file changes, on a phone. A tablet or a computer keeps its focus, and their layout is unchanged.
- The tree rows, the search results and the version history are 44 px tall on a phone.
- The open file's Save is a filled Material button, in the shared markdown editor (`shell/markdown-editor.ts`), so it is 44 px on a phone.

### The diff wraps
- The shared diff view (`shell/diff-view.ts`) turns on CodeMirror's line wrapping for every side and both layouts, the editable proposed side included. Prose reads as a paragraph on a phone and on a desktop. The merge view still edits, and accept and reject still send the text the author sees (`W1` and `W2`).

### The review list's heading
- Each group is titled by its origin: "Assistant suggestions" for an agent run, "Story map suggestions" for a recipe run. The heading carries the local date of the group's earliest proposal (`Nov 14, 2026`, the medium date, with the ISO time in the `datetime` attribute). It is formatted with `Intl`, not Angular's date pipe, which pulls its locale code into the shell's initial bundle. The run id, and the output node of a story map run, are the secondary line in small text, so they can be copied.
- The review's buttons are Material buttons: Accept and the confirmation are `filled`.

### The manuscript and the story maps
- The manuscript's Run preflight, Save and Snapshot are filled. The export fields, the status and part selects, Reload, and the export formats take the shared look. Each export field is a row of its label and its input (the input wraps under the label on a phone). A body row is one line: its name, its status and part, and its words. The drag grip is hidden on a phone, where the rows are read only.
- The story maps list keeps its Create button filled. Its create form is a row of labels and fields, and each story map is one row, with its name in the primary colour (a 44 px target on a phone). The canvas is a tablet-and-larger page (`deviceClassGuard('tablet')`), so on a phone its URL shows the larger-screen page. The canvas's Kind and Type selects, the label and path fields, and its buttons take the shared look, which is 40 px on a tablet and 44 px where the phone class applies.
- The larger-screen page's link is a Material button, so the one control it shows is a 44 px target on a phone.

### An empty book has a working next step
- There is no file-creation feature, and this unit adds none. The next step is the assistant: it writes the first chapter as a proposal in `drafts/`, which the author accepts in Review.
- The agent's `write_file` already does this. It proposes a `create` change with no captured base for a new file, nothing is written until it is accepted, and accept writes it. The API test `agent-loop-pending-writes-gate.test.ts` (C1) checks this path. The e2e spec `project-pages.e2e.ts` runs it end to end on a new empty book, with the mock scenario `write-first-chapter`.
- Home's empty-book text says to ask the assistant for the first one, to accept its suggestion in Review, and links "Ask for the first chapter" to `/projects/:id/write?ask=first-chapter`. The writing view reads the `ask` query when it opens: the request is already in the message box (and the assistant sheet opens on a phone), and the query is removed from the URL, so a reload does not add the request again. The writing view's empty state has the same action, which puts the request in the message box the same way. The request names the book and the drafts folder, and nothing is sent until the author presses Send.
- The assistant needs a connected AI model. When none is connected, both pages say "The assistant needs an AI model first" and link to AI models (`/providers`).
- Home's "Write your chapters" step (step 2) still says "0 words so far" and links to the writing view, where the action is.
- On a phone the writing view's empty outline wraps its note, and its Review link is a 44 px link (the page's `.link` class).

### Compact controls, with 8 px between them (rework)
- The canvas's tool palette is a row of tool buttons that wrap. Each tool's description is the button's `title`, not visible text: with the description on the row, each tool took a half-width row, and the canvas started below the fold. The canvas's validation issues, its controls, the run dialog's fields and actions, the version history's confirmation, the manuscript's export buttons and snapshot row, the preflight findings, the review's grounding line and the "All files" and "Check grounding" links wrap with 8 px between their items. A row of controls touching at 0 px is not used.
- The canvas starts on the screen: its top edge is at y 312 at 1280 by 800 and y 408 at 768 by 1024 (`graph-canvas.e2e.ts`, "the canvas starts on the screen"). The handles of the two gesture checks are reached without a scroll, so `graph-canvas.e2e.ts` no longer scrolls them into view.

## Scope
- In: the shared controls; the files page's phone layout and its focus; the diff view's wrapping; the review heading and buttons; the manuscript, the story maps list and the canvas's controls; the larger-screen page's link; the empty-book copy and the first-chapter request on Home and the writing view; their specs; the e2e spec and the mock scenario.
- Out: the Shell frame, the navigation and the toolbar (SHL-25 to SHL-27); the project picker and the tool registry (their own units); the setup and settings screens (SHL-28); the global phone rules in `styles.css`, which are not changed; any file-creation feature; the canvas's own phone layout (the canvas is not a phone page).

## Acceptance criteria

- [x] Buttons, fields and selects on Files, Manuscript, Review and Story maps share one look: Material buttons, Material tokens in light and dark, a visible focus ring, and a visible selected state for the version and the diff's layout toggles (`project-pages.e2e.ts`, each page; `files-page.spec.ts` T13 and T14; `review-page.spec.ts` R1).
- [x] On a phone, 390 by 844 and 844 by 390, every control of the four pages is at least 44 px tall and every field is 16 px (`project-pages.e2e.ts`, the three pages, at both sizes; `project-controls.spec.ts` P1 for the class).
- [x] A tap on a file on a phone shows it first and focused, with "Reading only on a phone" and an All files link that returns to the list; no editor mounts on a phone (`project-pages.e2e.ts` Files, both sizes; `files-page.spec.ts` T9, T13).
- [x] Suggestions wrap on a phone and on a desktop; the editable side still edits (`diff-view.spec.ts` W1, W2; `project-pages.e2e.ts` Review, both sizes).
- [x] The review group heading is a title with a local date and the run id as secondary text (`review-page.spec.ts` R1; `project-pages.e2e.ts` Review).
- [x] An empty book's Home and writing view say what to do and where it is accepted, and name the AI model requirement with a link (`home-page.spec.ts` HP6, HP6b; `writing-page.spec.ts` W5, W5b, W5c; `project-pages.e2e.ts` empty book).
- [x] The assistant writes the first chapter of a new empty book in the e2e run, and the proposal is accepted in Review and written to disk (`project-pages.e2e.ts` empty book, with the mock scenario `write-first-chapter`).
- [x] The canvas starts on the screen at 1280 by 800 and 768 by 1024 (`graph-canvas.e2e.ts`, the two sizes), with its palette and controls wrapped above it.
- [x] On a phone an open draft's version history reads above the list, and the file above both (`project-pages.e2e.ts` Files, both sizes).
- [x] Screenshots of the five screens, and the canvas at 1280 by 800, in light and dark at 390 by 844 and 1280 by 800 (see the plan).
