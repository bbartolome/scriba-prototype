---
id: SHL-28
title: Guided screens for Your books, Writing tools and Settings
module: shell
phase: phase:studio
milestone: M7
blocked_by: [SHL-27]
parallel_with: []
unblocks: []
---

# SHL-28 — Guided screens for Your books, Writing tools and Settings

The project pages and the Settings page get one shared layout and plain headings: "Your books" (the book picker), "Writing tools" (the tool list), and "Settings". The AI models page and About use the same frame. Every capability of the screens these replace is still reachable, and the inventory below says where each one lives now and which test reaches it. Plan: `plans/SHL-28.md`.

## Why
- An author opens a book, starts a new one or tries a sample from one place, and the form asks only for a title.
- The writing tools say what they are, and what each one produces, before the author switches one on or off.
- Settings says what each part is for, and warns before a change that could lock the author out.

## Decisions

### One page frame
- `app-page-frame` (`apps/web/src/app/shell/page-frame.ts`) gives every guided page one h1, then one plain help line, then the content. It is a centred column of 760 px, 16 px padding on a phone and 24 px from 600 px.
- The project pages that had no padding (chat, the story map list and the manuscript) take the same 16 px and 24 px. The files editor, review and the canvas keep their own layout: the files editor and review already had 16 px, and the canvas is full-bleed by design, so it is not changed.
- The headings are "Your books", "Writing tools", "Settings", and the existing "AI models" and "About and shortcuts". Each is the page's only h1, so a list heading inside it is an h2.

### The folder name is one rule
- `slugFromTitle` moved into `packages/contracts/src/project-store/folder-name.ts`. The API (`projects.service.ts`) and the web picker import the same function, so the folder the preview shows is the folder the server makes. The API's local copy is removed.
- The preview says no folder name is known when the title has no letters or digits, and then the author names the folder under More options. It warns when a book already uses the folder, because the server would refuse the save. The list covers every non-dot folder, so that warning predicts the server's own check.

### Your books
- The list marks the open book "Open now" and offers Open for the others, and Import for a folder that is not yet a book. A failed read shows Try again.
- **Start a new book.** Title is the only required field. Kind of book is two radio cards, Fiction and Nonfiction, each with its description inside the card. A blank kind is nonfiction: the schema's default is `nonfiction`, and the picker always sends the kind it shows. Folder name and genre pack are under More options. The advanced genre pack is sent as typed; the stored `defaultGenrePack` preference is not read by the picker.
- **Or explore a sample.** Each sample opens a form with its folder name and title filled in. The sample button's accessible name starts with its visible words ("Start from this sample: <title>"), so the label matches what is read out.
- Hints are linked with `aria-describedby` and sit outside their labels, so each label names only its field.
- A refused create or sample keeps the form and the typed values and focuses its message. A book created but not made active reads the list again and shows the refusal, and the author stays on the page.

### Writing tools
- A short "What is a writing tool?" comes first. Tools are grouped Core (open), Fiction, Nonfiction and Your own (closed until opened). Each row has a plain title, its description, and "Produces:" with what it writes or reports.
- Each switch is real: a change saves with a "Saving" status, and a refused change sets the switch back and says so on the row. Focus goes to the line that names what was reverted or deleted.
- **Phone.** At 390 px the row name is text, not a button, so each row's switch is its only action. Editor, Try and Compare open from the desktop detail, which the name opens. On a phone the page is the list and its switches only (`tools-list.spec.ts` L6, L6b).

### Settings and the allowlist
- Sections in order: About you (author name, "Save name"), Using Scriba from other devices (Tailscale, then "Allowed logins"), "Locked out, or a link leaked?" (a disclosure), This browser and version (sign out, versions, the compose warning, "Re-run setup"), Preferences (default genre pack, "Save default"), and "Model providers" (the AI models panel, unchanged from SHL-27).
- Each save says "Saving…", and "Saved." only after the server answers. A refused save shows the server's message. A failed sign-out says so on the page.
- **Allowlist finding (verified).** The API seeds the owner's Tailscale login into the allowlist when it can read it. When the list is empty and the owner's login cannot be read, the guard refuses every tailnet device. The web page now asks before turning the list on with no logins ("Turn it on" or "Keep it off"). The API is unchanged.
- The theme is kept on this device. The page says so and points to the Studio setup menu under the gear, which holds the theme control.

### Setup wizard
- `/setup` keeps its five steps. Its preferences step embeds the same `PreferencesForm` with both fields and the default "Save preferences" label, so the wizard's field names and labels are unchanged. The wizard keeps its own "Start from sample" control for the first project.

### Phone and layout
- Every guided page is checked at 390 by 844 and 1280 by 800, light and dark, and at 844 by 390 and 768 by 1024 for horizontal overflow.
- A phone-width rule in `apps/web/src/styles.css` (below 600 px) sets inputs, selects and textareas to 16 px, and Material buttons and switches to at least 44 px tall. It applies to every page, because the project pages have the same fields and the browser zooms a page whose inputs are under 16 px.
- Disclosure summaries show a marker (▸ closed, ▾ open). Their `display: flex` hides the browser's own marker, so each one draws its own.
- Measured on the final build (`/tmp/shl-28-shots/checks.json`, 65 records): no horizontal overflow on any of the ten routes at 390 by 844, 844 by 390 or 768 by 1024, and no page errors. On phone, the guided pages have no text field under 16 px. Not met, and not changed in this unit: the chat intent textarea (14 px, which the phone rule does not reach), the files search (32 px high) and chips (40 px), the manuscript preflight and export buttons (21 px), and the graph recipe select and buttons (19 to 21 px). These are project pages outside the guided screens.
- The Writing tools and Settings switches measure 52 by 32 px as their track, inside a host the rule sets to at least 44 px. The tap area was not measured separately. The Your books radio cards are native radios (20 px) inside a card label, which is the tap area.
- The AI models and Settings selects and inputs measure 24 px high as elements, but they sit inside Material fields about 56 px tall, which is the tap area.
- The Your books list's heading is h2 "Books", under the page h1 "Your books", so the title is not repeated on the page.
- The Developer Core gate stays out of navigation.

## Scope
- In: the shared frame; the Your books picker; the Writing tools list; the Settings page; the About page heading; the project pages' padding; the shared folder rule; the setup wizard's preference form; the e2e specs that reach these screens.
- Out: the canvas, the files editor and the review queue's behaviour (checked for padding only); the API (no route changes); pack content; a delete-book route (the API has none, so the page offers none).

## Capability inventory

Where each capability of the earlier screen lives now, and the test that reaches it. Unit names are `describe` names in the listed spec; e2e names are the spec file.

| Capability | Before | Now | Test |
|---|---|---|---|
| See my books | Projects list | Your books list | `project-picker.spec.ts` "Your books page"; `projects-phone.e2e.ts` |
| See the open book | "Active" text | "Open now" badge | `project-picker.spec.ts` "lists each book, marks the open one" |
| Open a book | Switch row button | Open button (`Open <title>`) | `project-picker.spec.ts` "opens a book"; `nav-phone`, `history-phone`, `review-phone`, `search-phone`, `shell-phone` e2e |
| Import a folder | Import button | Import button (`Import <id>`) | `project-picker.spec.ts` "offers Import" and "shows the server message ... cannot be imported" |
| Retry a failed list | — | Try again | `project-picker.spec.ts` "offers Try again" |
| Create a book | New project form | Start a new book, Create book | `project-picker.spec.ts` "Start a new book" (9 tests); `projects-phone.e2e.ts` |
| Choose a kind | Genre pack text | Kind of book (cards) and More options | `project-picker.spec.ts` "creates a nonfiction book" and "creates a fiction book" |
| Name the folder | Folder name field | Folder name under More options, with the preview | `project-picker.spec.ts` "shows the folder the book will be saved in"; "warns when a book already uses the folder" |
| Start from a sample | Start from sample | Start from this sample, Create from sample | `project-picker.spec.ts` "Or explore a sample" (5 tests) |
| Refused create or sample | Message | Alert, focused | `project-picker.spec.ts` "shows the server refusal" (book and sample) |
| Delete a book | not offered (no API) | not offered | not a capability |
| See writing tools | Tools list | Writing tools list, grouped | `tools-list.spec.ts` L1, W3 |
| What a tool is | — | "What is a writing tool?" | `tools-list.spec.ts` W1 |
| Plain tool titles and outputs | technical names | plain title and "Produces:" | `tools-list.spec.ts` W2 |
| Turn a tool on or off | switch | switch with Saving and a reverting refusal | `tools-list.spec.ts` L2, L7, W4, W5 |
| Invalid tool | "Invalid" | "Not valid", no switch | `tools-list.spec.ts` L3, L8 |
| Refresh on catalog change | — | reads the list again | `tools-list.spec.ts` L4, L4b |
| Preview a tool | Preview tab | Preview tab | `tools-list.spec.ts` L5, L5b, L5c; `tools-preview.e2e.ts` |
| Edit the source | Source tab | Source tab (YAML editor) | `tool-editor.spec.ts`; `tools-editor.e2e.ts` |
| Try a tool | Try tab | Try tab | `tools-try.spec.ts`; `tools-try.e2e.ts` |
| Compare, customise, duplicate, revert, delete | Compare tab | Compare tab | `tools-actions.spec.ts`; `tools-editor.e2e.ts` |
| New draft | New button | New button | `tools-editor.e2e.ts` |
| Live preview | Live preview | Live preview | `tool-live-preview.spec.ts`; `tools-live-preview.e2e.ts` |
| Phone: list and switches | list | list and switches only (name is text) | `tools-list.spec.ts` L6, L6b |
| See my name, save it | Settings name field | About you, Save name | `settings-page.spec.ts` S4, S5 |
| Tailscale status | Settings panel | Using Scriba from other devices, Tailscale | `settings-page.spec.ts` S3 |
| Allowlist on or off | Settings allowlist | Allowed logins, with the confirmation | `settings-page.spec.ts` S2 |
| Recovery | — | "Locked out, or a link leaked?" disclosure | `settings-page.spec.ts` S1 |
| Sign out this browser | Settings button | This browser and version | `settings-page.spec.ts` S1, S6 |
| Versions and compose warning | Settings | This browser and version | `settings-page.spec.ts` S1; `journey.e2e.ts` |
| Re-run setup | Settings button | Re-run setup | `settings-page.spec.ts` S1 |
| Save default genre pack | Settings field | Preferences, Save default | `settings-page.spec.ts` S1 |
| AI models | Settings embed | Model providers (embed) | `providers-phone.e2e.ts` (settings test) |
| AI models page | `/providers` | page frame, h1 AI models | `providers-route.spec.ts` R2, R3; `providers-phone.e2e.ts` |
| About and shortcuts | `/about` | page frame, h1 | `page-frame.spec.ts`; `about-route.spec.ts` |
| Setup wizard | `/setup` | unchanged steps, same form | `setup-page.spec.ts` C1, X1–X4, W1–W3, P3–P8; `preferences-step.spec.ts`; `journey.e2e.ts`; `setup-phone.e2e.ts` |
| Theme | Studio setup menu | Studio setup menu (note on Settings) | `studio-menu.spec.ts`; `theme.spec.ts` |
| Developer Core gate | out of nav | out of nav | `core-gate.spec.ts`; `shell-polish.e2e.ts` |

## Acceptance criteria

- [x] One shared frame for AI models, Writing tools, Your books, Settings and About (`page-frame.spec.ts`; `providers-route.spec.ts` R2, R3; `about-route.spec.ts`; the pages' own specs).
- [x] Headings and help lines as briefed (`project-picker.spec.ts` "Your books page"; `tools-list.spec.ts` W1; `settings-page.spec.ts` S4).
- [x] Chat, review, files, story maps and manuscript checked at 390 and 1280 for edge padding; the files editor and canvas unchanged in layout.
- [x] Capability inventory above; every row has a test.
- [x] Your books: list, open marked, Open, Start a new book with the Title, Kind of book cards, folder preview from the shared rule, real create, errors; "Or explore a sample" creates a real sample.
- [x] Writing tools: the intro, the groups, plain titles, what each produces, real switches with saving and error states; editor, try and compare reachable.
- [x] Settings: About you (real save, hint), Using Scriba from other devices (Tailscale and allowlist with explanation), recovery disclosure, This browser and version (sign out, version), preferences.
- [x] Allowlist lockout verified in the API; the web page warns and needs explicit confirmation before turning the list on with no logins. The API is unchanged.
- [x] Setup wizard keeps working; its unit specs pass and its e2e specs are in the full run.
- [x] Developer Core gate stays out of navigation.
- [ ] Phone: 390 px and no horizontal scroll on every route (met); 16 px text fields on the guided pages (met); 44 px targets (met for the Material buttons and fields and the Your books rows; the switch tap areas were not measured separately; not met for the project-page controls listed under "Phone and layout", which were not changed).
- [x] Screenshots at 390 by 844 and 1280 by 800, light and dark: 40 images in `/tmp/shl-28-shots/` (ten routes at each size and theme). Looked at after the fixes: Your books (phone, light), Settings (phone, light), Writing tools (phone, light), AI models (phone, light). `checks.json` holds the overflow and target measurements. The setup wizard and the canvas are not in the pass (see Open).
- [x] `npm run lint` exit 0; `npm test -w @bbartolome/scriba-web` exit 0 (96 files, 735 tests); `NG_BUILD_MAX_WORKERS=1 npm run build` exit 0 (initial bundle 579.36 kB; the build warns that it is over its 500 kB budget, and three contracts and zod modules are not ESM, as before).
- [x] The full e2e suite run once: 47 tests, 39 passed, 1 skipped (env-gated, `graph-large`), and 7 failed. The 7 were the Writing tools specs, which the open-Your-own fix (1e16a3d) addresses; they passed on a targeted rerun (7 of 7). The full suite was not run a second time.

## Open at the end of the unit
- No delete-book route exists, so the picker offers none. A route would be a new unit.
- The canvas was not screenshotted: it needs a saved graph, and it is full-bleed by design.
- The theme control sits in the Studio setup menu, not on Settings. Settings says so and links nowhere, because the menu is one tap away from every page.
