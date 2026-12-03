---
id: SHL-27
title: Guided AI models screen: a truthful status banner, a three-step add flow and plain settings names
module: shell
phase: phase:studio
milestone: M7
blocked_by: [SHL-25]
parallel_with: [SHL-26]
unblocks: [SHL-28]
---

# SHL-27 — Guided AI models screen

The AI models page (`/providers`) becomes the guided screen of the prototype's providers case: a status banner with a next action, a three-step add flow, and plain names for the settings. The real screen is restructured, not replaced: every capability of today's screen stays reachable, and the capability inventory below says where each one lives now. Plan: `plans/SHL-27.md`.

## Why
- An author who has not set up an AI can see at once whether the assistant works, and what to do next.
- Adding an AI asks three plain questions in order: where it runs, how to reach it, which model to use.
- The settings have names an author can read, with the technical term in brackets.

## Decisions

### Inventory first
Before any change, every capability of today's `/providers` screen (and of the panel where the setup wizard and the settings page embed it) was listed in the inventory below, with the spec that covers it. The rebuilt screen keeps each row, and the "Where now" column names the new home. A row with no spec before this unit gets a test in `providers-capabilities.spec.ts`.

### The status banner
- It sits at the top of the panel, so the setup wizard and the settings page show it too.
- The check reads `GET /api/providers/effective-model` (no project id). When the answer is `source: auto`, the server listed the provider's models to choose one, so that call reached the provider. For any other source (an explicit model), the server answers 200 without a network call. The banner then lists the models of the chosen provider with `GET /api/providers/:id/models`, a read that calls the provider and bills nothing. The banner claims "connected" only after one of those two calls succeeded.
- A check runs when the panel opens, on Check again, and after each write the panel makes (a provider saved, deleted or made the default, a key set or removed).
- The not-connected codes are the four of the Shell's readiness (`PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED`, `PROVIDER_MODEL_NOT_FOUND`). Each has its own next action. Any other failure (a network error with no answer, a timeout, a rate limit, a bad response) is "could not check": it claims nothing and says to check again. The loading state claims nothing either.

### The guided add flow
- Step 1, "Where does your AI run?", is a radio group of cards: the four presets and "Another server". Each card has a plain description. Native radio inputs give the arrow keys and the radio semantics.
- Step 2 holds the name (for "Another server" only), the server address (prefilled from the preset), and the API key when the preset needs one or the server is custom. Each field has a hint linked with `aria-describedby`. "Test connection" tests the draft without saving it. Its hint says it sends one tiny "Hello", which an online service may bill.
- Step 3 holds the model name (blank means Automatic), the advanced settings under a details disclosure, and the save. Save offers two choices: "Save and use this" (the provider, its key and the app default) and "Save, keep the current default".
- Save runs in order: create (or update, on a retry), key, app default. A failure stops the chain and says exactly what was saved. A retry after a created provider never creates a second one: it updates the provider, sets the key if one is typed, and sets the default if that step is still open.

### Plain names and hints
Labels read as "Creativity (temperature)", "Longest reply (max tokens)", "Memory budget (context length)", "Patience (timeout, milliseconds)" and "Retries". The advanced settings are folded into a details disclosure, which opens itself when one of its fields is invalid. Each hint was checked against the API code (see the module note in `modules/providers.md`):
- Creativity: sent with each chat request as `temperature`.
- Longest reply: sent as `max_tokens` with each chat request.
- Memory budget: the agent loop trims older chat to fit this many tokens (an estimate). It is not sent to the provider.
- Patience: the timeout applies to each wait for the provider, and between parts of a reply. `0` means 300000 ms. Any other number is used as given; there is no 300000 cap on it.
- Retries: how many times Scriba tries again after a timeout, rate limit, 408, 409, 5xx or lost connection. A retry happens only before any text has arrived.

### Model order
Automatic (a blank model) takes the first id the provider lists, in the provider's own order. The model list the API returns is sorted by name. The dropdown therefore shows a different first entry from what Automatic picks. The screen says so under the dropdown rather than changing the API.

### Insecure context
When `window.isSecureContext` is false, the key field shows a note that the connection is not encrypted, so a key typed there would travel in the clear. The check reads the browser value through an injection token that tests can override.

### Focus
Each step change moves focus to the new step's heading. Opening the edit form moves focus to its heading. Closing a flow returns focus to the button that opened it.

## Scope
- `apps/web/src/app/features/providers/`: the page heading and line, the panel's sections and banner, the guided add flow, the edit form's advanced group and hints, the key field's note, the model picker's note, the store's write signal, and the texts.
- New files in that folder: the status banner, the guided add flow, the shared advanced settings, the secure-context token, and the capability spec.
- The specs and `e2e/specs/providers-phone.e2e.ts` for the changed flows.
- Not in scope: the API, the contracts, the Shell's readiness (`shell/assistant-readiness.ts`), the setup wizard's own steps, and the project model section's behaviour.

## Capability inventory

Today's screen, before this unit. "Test today" is the spec that covered the capability before this unit; "(new)" marks a capability no spec reached. The "Where now" and "Test now" columns are filled in when the unit is done.

| # | Capability | Where today | Test today |
|---|---|---|---|
| I1 | Provider rows: id, model, key state with the masked last four, Edit, Delete | `providers-panel.ts` rows | providers-panel C1, E4, E8 |
| I2 | The default is marked "Default" | `providers-panel.ts` rows | providers-panel E5; providers-route R3; e2e providers-phone |
| I3 | Provider list loading state ("Loading providers...") and failed read with Try again | `providers-panel.ts` | (new) |
| I4 | App default select: providers listed, "No default" for none or a dangling default, a choice posts it with an empty model, a refused change reverts | `providers-panel.ts` `chooseDefault` | providers-panel E5, C3 |
| I5 | App default read failure with Try again | `providers-panel.ts` | (new) |
| I6 | Presets read failure with Try again | `providers-panel.ts` | (new) |
| I7 | Add from each preset (Ollama, LM Studio, OpenAI, OpenRouter): prefilled address and defaults, key field when the preset needs a key | `providers-panel.ts`, `provider-form.ts` | providers-panel C1 (OpenRouter); (new) for the others |
| I8 | Add another server: a name is required and must hold a letter or digit | `provider-form.ts` | providers-panel E1; (new) for the name message |
| I9 | Add a keyless provider | `provider-form.ts` | (new) |
| I10 | Edit: base URL, model, temperature, context length, max tokens, timeout, retries saved as numbers; the reply replaces the row | `provider-form.ts` `save` | providers-panel E2 |
| I11 | Validation: base URL, each number, each whole-number minimum, the name, the required key; Save disabled while invalid | `provider-form.ts` `problems` | providers-panel E3; (new) for each message |
| I12 | Key: set state, masked hint, Replace (a second press hides the input and clears it), Remove (the model list is read again) | `key-field.ts`, `provider-form.ts` | providers-panel E4, C1 |
| I13 | Key save failure after a create: message, the form in edit mode, retry | `provider-form.ts` `afterSave` | providers-panel E6 |
| I14 | Model picker: dropdown with Automatic and the models; a stored model the list does not name is kept as "(not listed)"; loading; unsaved note; empty-list note; failed list with message and Try again; Ollama pull note | `model-picker.ts`, `provider-form.ts` | providers-panel C2a, C2b, E7; connection-test C2 |
| I15 | Ollama context note under the context field | `provider-form.ts` | connection-test C2 |
| I16 | Connection test: saved id (stored key) or draft before save, the typed key only in that request; staged rows; failure message and hint; latency; model count; testing state; saved-settings note | `provider-form.ts` `test`, `connection-test-result.ts` | connection-test C1, E1; (new) for the passed text and the latency line |
| I17 | Save and Close buttons; "Saved." status after a save that went through | `provider-form.ts` | providers-panel C1, E2 |
| I18 | Delete: confirmation with the key note, Cancel, 409 "Pick another default first.", 404 message and a reload, other failure message | `providers-panel.ts` `confirmDelete`, `deleteFailed` | providers-panel C3, E8; (new) for Cancel and the generic failure |
| I19 | No key shown anywhere: text, input values, storage, URL | all | providers-panel C1 (`expectNoKeyInPage`) |
| I20 | "This project" section: hidden with no active book; "Model in use" with its source; the warning; save and clear of the project's model; refresh on project switch and reconcile tick | `project-model-panel.ts` | project-model-panel M1, M2 |
| I21 | "This project" read failures (active book, provider list, effective model) | `project-model-panel.ts` | (new) |
| I22 | The panel in a bare host with no settings or providers route, with no settings link | `providers-panel.ts` | providers-host C4a, C4b |
| I23 | The /providers route: menu item, page title, app default at 390 by 844 | `providers.routes.ts`, `providers-page.ts` | providers-route R1, R2, R3; e2e providers-phone |
| I24 | The panel in the setup wizard's providers step, with Skip and Continue | `setup-auth/step-body.ts` | setup-page and providers-step specs stub the panel; e2e setup-phone and journey run the real panel |
| I25 | The panel in the settings page | `setup-auth/settings-page.ts` | settings-page spec stubs the panel (new: a real-panel check) |
| I26 | Connection test result hints shown, the server's hint left out while the pull note is on screen | `connection-test-result.ts` | connection-test C1, C2 |

## Acceptance criteria
- [ ] The page heading reads "AI models" with the line "Connect the AI that helps you write." (the shell's menu label is unchanged)
- [ ] The status banner shows "The assistant is connected" only after a check that reached the provider; "The assistant is not connected yet" with the next action for each of the four codes; "could not check" for any other failure; nothing for the loading state (`assistant-status.spec.ts`)
- [ ] Check again re-reads the banner; each write re-reads it
- [ ] The guided add flow is three steps with radio cards, native keyboard use, a hint under each field linked by `aria-describedby`, and focus moved to each step's heading
- [ ] Test connection in step 2 tests the draft without saving, says it sends one "Hello" that may be billed, and shows the next action for its result
- [ ] Save and use this saves the provider, its key and the app default; a failure after the provider exists says what was saved and retries without a duplicate (`guided-add.spec.ts`)
- [ ] Save, keep the current default saves without changing the default
- [ ] Each setting has its plain name with the technical term in brackets, the advanced group is folded in a details disclosure that opens for an invalid field, and each hint matches the API code
- [ ] The model list notes that Automatic takes the provider's own first model, which may differ from the sorted first entry
- [ ] The timeout hint no longer claims that a wait is capped at 300000 ms when a larger timeout is set
- [ ] A non-secure page shows the "not encrypted" note next to the key field, in the guided flow and in the edit form
- [ ] Every row of the capability inventory has a test that reaches it (`providers-capabilities.spec.ts` and the specs named in the table)
- [ ] The panel works in the setup wizard and the settings page
- [ ] Phone (390 by 844) has no horizontal scroll, 16 px inputs and touch targets of at least 44 px; light and dark use `var(--mat-sys-*)`
- [ ] Component styles stay under the 4 kB budget
- [ ] `npm run lint`, `npm test -w @bbartolome/scriba-web` and `NG_BUILD_MAX_WORKERS=1 npm run build` exit 0; `providers-phone` and the specs that reach the providers UI pass in e2e
