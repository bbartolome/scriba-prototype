---
id: SHL-28
status: done
---
# SHL-28 plan — guided Your books, Writing tools and Settings

Unit: `units/SHL-28-guided-books-tools-settings.md` (the decisions, the capability inventory with where each capability lives now and the test that reaches it, and the acceptance criteria). Modules touched: `modules/project-store.md` ("The Your books screen (SHL-28)"), `modules/tool-registry.md` ("The Writing tools screen (SHL-28)"), `modules/setup-auth.md` ("The Settings screen (SHL-28)"), `modules/providers.md` ("The page frame (SHL-28)"). Branch `unit/SHL-28`, worktree `scriba-prototype-wt/shl-28`.

## 1. Decisions

- **D1 One page frame.** `app-page-frame` (`shell/page-frame.ts`) gives each guided page one h1, its help line, then content, in a 760 px column with 16 px padding on a phone and 24 px from 600 px. Chat, the story map list and the manuscript take the same padding. The files editor, review and the canvas keep their own layout.
- **D2 One folder rule.** `slugFromTitle` is in `packages/contracts/src/project-store/folder-name.ts`. The API and the web picker import it, so the preview shows the folder the server will use. The API's local copy is removed. When a title gives no name, the preview says so and the author names the folder under More options. The preview warns when a book already uses the folder, because the server would refuse the save.
- **D3 Kind of book.** Fiction and Nonfiction are radio cards, each with its description inside the card. A blank kind is nonfiction: the schema default is `nonfiction`, and the picker always sends the kind it shows. The picker sends `genrePack` as the kind; the stored `defaultGenrePack` preference is not read by the picker. The preference stays on Settings, where it is the kind the setup wizard suggests.
- **D4 Name of the sample button.** Its accessible name begins with its visible text: "Start from this sample: <title>". Before, the label was "Start from the sample <title>", which did not contain "Start from this sample" (WCAG 2.5.3).
- **D5 Hints outside labels.** The title, folder and genre hints sit outside their `<label>` and are linked with `aria-describedby`, so each label names only its field.
- **D6 Refusals keep the work.** A refused create or sample keeps the form and the typed values and focuses its message. A book created but not made active reads the list again and shows the refusal, without moving the author.
- **D7 Writing tools groups.** Core is open; Fiction, Nonfiction and Your own are closed until opened. Only Core is open by default, as the brief says. A tool the author made sits in Your own, so the author opens it first; see D14.
- **D8 Phone Writing tools.** At 390 px the row name is text, so each row's switch is its only action. Editor, Try and Compare open from the desktop detail. This is a choice made for the phone, not a removal: the desktop keeps every action.
- **D9 A refused switch reverts.** The switch returns to its saved state, the row says so, and focus moves to the line naming what was reverted or deleted.
- **D10 Settings sections and the AI models embed.** About you, Using Scriba from other devices (Tailscale, then Allowed logins), "Locked out, or a link leaked?" (a disclosure), This browser and version, Preferences, and "Model providers" (the AI models panel). The "Model providers" heading is kept, as SHL-27 decided (D16). The theme is kept on this device and is changed from the Studio setup menu.
- **D11 Saved only after the answer.** A save shows "Saving…", then "Saved." only after the server answers. A refused save shows the server's message as an alert. A failed sign-out says so on the page.
- **D12 Allowlist lockout, verified.** The API seeds the owner's Tailscale login when it can read it. With the list empty and that login unreadable, the guard refuses every tailnet device. The page now asks before turning the list on with no logins ("Turn it on" or "Keep it off"). The API is unchanged.
- **D13 Phone rule.** Below 600 px, inputs, selects and textareas are 16 px, and Material buttons and switches are at least 44 px tall. It is global because the project pages share the fields. Before, the fields were the browser's 13.3 px default on every page.
- **D14 The Writing tools e2e specs open Your own.** The closed group hides a tool the author made, which the full e2e run caught in seven specs. The product keeps the group closed (D7). Each spec opens the group, as an author does, through `e2e/harness/tools-list.ts`.
- **D15 Disclosure markers.** Each disclosure summary draws ▸ or ▾. The summary's `display: flex` had hidden the browser's own marker, so the Settings recovery section and the "More options" and group summaries looked like plain headings.
- **D16 The list heading is "Books".** The picker's h1 is "Your books", so the list's h2 is "Books". The title is not repeated.
- **D17 No delete.** The API has no delete-book route, so the picker offers none. Not a capability of this unit.
- **D18 The canvas is not screenshotted.** It needs a saved graph, and it is full-bleed by design, so its layout is unchanged.

## 2. Commits (in order)

Shell and frame: `fc276b8` (page frame). Folder rule: `755506d`. Your books: `c5ddf5b`. Writing tools: `d4f305b`. Settings and allowlist: `a157530`. Project pages padding: `78ed644`. Picker spec: `f6cba36`. Picker sample label and hints: `63597bf`. Phone e2e for Your books: `5741989`. Phone rule and disclosure markers: `7dcaba2`. Writing tools e2e open Your own: `1e16a3d`. Page frame spec format: `1989a28`. Docs: see the last commit on the branch.

## 3. Checks

- **Web unit tests.** `npm test -w @bbartolome/scriba-web` on the final tree: 96 files, 735 tests, all pass (exit 0).
- **Build.** `NG_BUILD_MAX_WORKERS=1 npm run build` on the final tree exits 0. Initial bundle 579.36 kB (the brief's baseline is about 579 kB). The build prints a 500 kB budget warning for that total, and three "is not ESM" optimization warnings for the contracts subpaths (`project-store` and `setup-auth`) and `zod`. The picker already imported the `project-store` subpath at the base commit. No component-style budget warning.
- **Lint.** `npm run lint` on the final tree exits 0 (prettier check and the workspace type checks).
- **E2E, full suite, once** (`SCRIBA_E2E_PORT=18085`, traces off, `SCRIBA_E2E_CHROMIUM` unset, `NG_BUILD_MAX_WORKERS=1`): 47 tests, 39 passed, 7 failed, 1 skipped. The seven failures were the Writing tools specs (tools-editor E1 and E2, tools-live-preview E1 and E2, tools-preview C1 and C2, tools-try E1), each waiting on a row inside the closed Your own group (D14). After the spec change, those seven specs were rerun: 7 passed. The skipped test is `graph-large` "a 150-node recipe", which runs only with `SCRIBA_E2E_MEASURE=1`, as before.
- **Screenshots.** 40 images in `/tmp/shl-28-shots/` (ten routes at 390 by 844 and 1280 by 800, light and dark, from the final build). Layout checks in `/tmp/shl-28-shots/checks.json` (65 records): no horizontal overflow on any route at 390 by 844, 844 by 390, 768 by 1024 or 1280; no page errors at either size or theme. Looked at after the fixes: Your books, Settings, Writing tools and AI models at phone size, light.

## 4. Known gaps and unverified

- **Small targets outside the guided screens.** Measured on phone in `checks.json`: the chat intent textarea is 14 px (the phone rule's 16 px does not reach it); the files search is 32 px high and its chips 40 px; the manuscript preflight and export buttons are 21 px; the graph recipe select and buttons are 19 to 21 px. These are project pages, which the brief checked for padding, not for target size. Not changed in this unit.
- **Small targets on the guided screens, as measured.** The AI models and Settings selects and inputs measure 24 px as elements, inside Material fields about 56 px tall (the visible tap area). The Writing tools and Settings switch tracks measure 52 by 32 px inside a host the phone rule sets to at least 44 px; the tap area was not measured separately. Native radios on Your books are 20 px inside a card label. Not separately confirmed.
- **Setup wizard screenshots.** `/setup` was not in the screenshot pass. Its behaviour is covered by `setup-page.spec.ts`, `preferences-step.spec.ts` and the `journey` and `setup-phone` e2e specs, which pass.
- **Canvas.** Not screenshotted (D18).
- **Theme control.** Lives in the Studio setup menu; `studio-menu.spec.ts` and `theme.spec.ts` cover it. Not re-tested here.
