---
id: SHL-27
status: done
---
# SHL-27 plan — guided AI models screen

Unit: `units/SHL-27-guided-ai-models.md` (the capability inventory, with where each capability lives now and the test that reaches it). Module: `modules/providers.md`, section "The AI models screen (SHL-27)". Branch `unit/SHL-27`, worktree `scriba-prototype-wt/shl-27`.

## 1. Decisions

- **D1 The banner claims connected only after a check that reached the provider.** The check reads `GET /api/providers/effective-model`. A model the provider chose by listing (source `auto`) is already listed by that read. An explicit model is confirmed by `GET /api/providers/:id/models` (a listing, so no chat and nothing billed). A provider with an explicit model answers the effective-model read without a call, so the listing is what makes "connected" true.
- **D2 Four codes are "not connected"; any other failure claims nothing.** `PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED` and `PROVIDER_MODEL_NOT_FOUND` each show their next action. A network failure, a timeout, a rate limit or a bad reply shows "Scriba could not check the assistant just now. Nothing was changed. Press Check again." The loading state says "Checking the AI..." and claims nothing.
- **D3 Writes re-read the banner.** The providers store publishes `written$` after each successful upsert, remove and app-default write, and the banner checks again.
- **D4 The add flow is three steps.** Step 1: radio cards, one per preset and "Another server", with a plain description; Next waits for a choice. Step 2: the address (prefilled from the card) and the key where the preset needs one; problems show after Next. Step 3: the model (blank means Automatic), the Ollama notes, the advanced settings, and the two save buttons.
- **D5 Test connection in step 2 tests the draft.** It sends the draft and the key once in the test request, saves nothing, and carries the hint "Tries these settings without saving them. It sends one tiny message, “Hello”, which an online service may bill." Typing again clears the result.
- **D6 The save chain and its retry.** "Save and use this" runs the create (or, on a retry after a create, the update), then the key (skipped when there is none, or when it is already saved), then the app default with an empty model. "Save, keep the current default" stops after the key. Each failure names what was saved: "Nothing was saved." for a failed create; "The AI is saved, but its settings were not updated." for an update; "The AI is saved, but its key was not saved." for the key; "The AI is saved and its key is set, but it is not the default yet." for the default. A retry never creates a second provider.
- **D7 "Save, keep the current default" stays.** The brief's capability of adding without changing the default is kept as a button in step 3.
- **D8 Automatic is the provider's own first model (bug 2).** See section 3. The dropdown keeps its sort by name; its Automatic option is labelled "Automatic (the model the provider lists first)", and a note under the dropdown says the first entry in the sorted list can differ. The API is unchanged.
- **D9 The timeout hint is corrected (bug 1).** "Milliseconds Scriba waits for the provider to answer, and between parts of an answer. 0 means 300000 (5 minutes), not no limit. Any other number is used as it is."
- **D10 Plain names with the technical term in brackets.** Creativity (temperature), Longest reply (max tokens), Memory budget (context length), Patience (timeout, milliseconds), Retries. The five sit in a folded "Advanced settings" group that opens when one of them is invalid.
- **D11 Hints were checked against the API code.** Context length: the agent loop trims replayed chat to `contextSize` (an estimate, `conversation-history.ts`), and the number is not sent to the provider. Retries: the retryable error classes, and chat retries only before the first chunk of text (`client/retry.ts`, `client/errors.ts`, `agent-run.ts`). Temperature and max tokens: sent with each chat request (`chatBody`). Key: kept in the secrets file, and only the last four characters are shown.
- **D12 Insecure pages.** The key field shows "This page is not a secure connection, so a key typed here would travel unencrypted. Open Scriba over HTTPS before you type a key." next to the field, linked with `aria-describedby`. The check reads `window.isSecureContext` through the `SECURE_CONTEXT` injection token, so the specs set it.
- **D13 Ollama notes in step 3.** The pull line is shown once in the guided model step, because no model list exists before the save. The edit form keeps its list-based pull line (shown only for an empty list). This is a change from the old add form, which hid the pull line until the save (see section 2).
- **D14 Focus.** Each step's heading takes focus when the step changes, and the flow's heading takes it when the flow opens. Closing the flow or an edit form returns focus to the control that opened it.
- **D15 Phone layout.** Every field is `subscriptSizing="dynamic"` and full width up to 40rem. With the fixed subscript, a long hint overlapped the control below it, and a field sized to its input's natural width overflowed the screen at 390 px (found in the screenshots, fixed in `5458bf6`). Buttons and the advanced summary are at least 44 px.
- **D16 Names kept for the existing surfaces.** The page heading is "AI models" and its line is "Connect the AI that helps you write."; the list keeps its `aria-label` "Providers"; the settings page keeps its own heading "Model providers"; the setup step keeps "Model providers: skipped". The menu label "AI models" is unchanged.
- **D17 The edit form saves the update, then the key.** A key failure after a good update keeps the saved settings, says the key was not saved, and clears the typed key.

## 2. Spec changes (what changed and why)

No test was dropped. Each change keeps the test's intent and names the new path.

- `providers-panel.spec.ts`: the add-mode flows now use the guided flow.
  - C1 adds OpenRouter through "Add an AI", the card, steps 2 and 3, and "Save and use this"; the requests are checked as the writes in order. The Replace, reload and no-key-in-page checks are unchanged in intent.
  - C2a asserts that the form reads the model list again after the update. It no longer counts the model reads, because the banner reads the list too.
  - E1 adds "Another server" through the flow with "Save, keep the current default", and asserts the default did not change.
  - E3's context hint is the new text. Its add-mode key check moved to the flow's step 2.
  - E4 slices the requests from the Save click on, and counts the openrouter requests only, so the banner's reads are not counted.
  - E6 is now the guided partial failure: a failed key after the create, then the retry, which sends the update, the key and the default, and no second create.
  - E7(b) asserts the guided model step makes no list request (the old add form showed the unsaved note; see section 4).
- `connection-test.spec.ts`:
  - C2(d) moves from the add-mode Ollama preset to the guided model step. The context sentence appears once. The pull line appears once, as guidance (the old add form hid it). The assertion changed from "absent" to "once", and the change is D13.
  - E1(b) tests the draft from the guided step 2, with the same key and the same request body as before.
- `providers-host.spec.ts` C4b: "Custom URL" becomes "Add an AI", the "Another server" card, and "Save, keep the current default". The unused import of `serveModels` is removed.
- `providers-route.spec.ts` R2 and R3: the heading is "AI models" (was "Model providers"). R3 also asserts the page line.
- `providers-test-server.ts`: `installEffectiveModel` answers the effective-model read the way the API resolves it (no default, a default that names no provider, the app default's model, the provider's model, the first listed model). The banner needs it in every render of the panel.
- `e2e/specs/providers-phone.e2e.ts`: the heading and the select label change. Added: the guided flow opens and its first card is reachable at 390 px, and a second test checks the settings page embeds the same panel (banner and default select).
- New specs: `assistant-status.spec.ts` (10 tests), `guided-add.spec.ts` (14), `providers-capabilities.spec.ts` (11). Together they cover the banner states, the flow, the partial failures, the insecure note, focus, and the inventory rows that had no test (I3, I5, I6, I7, I11, I13 edit form, I16, I18, I21 active read).

## 3. The two reported bugs

- **Bug 1, the timeout hint.** The old hint said that "0 means 300000" and that a larger value is capped at 300000 ms. The cap is wrong. The contract accepts any non-negative integer (`timeout: z.number().int().min(0)`), and the client uses an explicit value as given. Only 0 maps to 300000 (`DEFAULT_ZERO_TIMEOUT_MS`). Fixed in `c25f54e` and in the new copy; the hint is asserted in `providers-panel` E3.
- **Bug 2, the model dropdown order.** Confirmed. The model list is sorted by name for the dropdown (`modelList`), but Automatic (a blank model) takes `ids[0]` of the provider's own list, in the provider's order (`resolve`). The first entry in the dropdown is therefore not necessarily the model Automatic uses. Fixed on the UI side (D8), because changing the API's resolution would change what existing installs use. Asserted in `providers-panel` C2a.

## 4. Known gaps and cleanup

- The model picker's "unsaved" state and `TEXTS.modelUnsaved` are no longer shown. The edit form starts in "loading" and reads the list on open, and the add form is the guided step 3, which is a plain text field with its own hint. The string is unused; removing it is a cleanup for later.
- The guided model step has no explanation that the list is loaded after the save, because there is no list before it. Its hint explains Automatic instead.

## 5. Checks

From the worktree root, on the final tree:

- `npm run lint`: exit 0 (eslint for each workspace, the examples and packs checks, and `prettier --check .`).
- `npm test -w @bbartolome/scriba-web`: exit 0. 94 files, 685 tests. The providers folder: 9 files, 61 tests.
- `NG_BUILD_MAX_WORKERS=1 npm run build`: exit 0. Initial bundle 577.61 kB raw, 147.57 kB transfer (about 578 kB before the change). The build still warns that the 500 kB initial budget is exceeded, as it did before this unit. No component-style budget warning (the 4 kB `anyComponentStyle` limit is met).
- e2e, with `SCRIBA_E2E_PORT=18082`, traces off, and Playwright's default Chromium lookup (`/opt/pw-browsers` is absent, so `SCRIBA_E2E_CHROMIUM` is unset): `providers-phone` 2 of 2, `setup-phone` 2 of 2, `journey` 1 of 1, `nav-phone` 3 of 3. Eight of eight.
- Screenshots, 390 by 844 and 1280 by 800, light and dark, in `/tmp/shl-27-shots/`: `{phone,desktop}-{light,dark}-{1-list,2-step1,3-step2,4-step2-error,5-edit}.png`, 20 files. They were taken with a temporary spec, which was deleted before the commit. The first pass showed the overlap and the overflow in D15; the second pass, after the fix, is the one in the folder.
- Phone measurements at 390 by 844, light and dark, from the same runs (`measures-*.json`): no horizontal overflow on any state; every visible button 44 px or taller on the list, step 1, step 2 and the edit form; every text input 16 px. Step 1's only sub-16 controls are the radio buttons, which are not text entry. Desktop: the shell's own search button is 42 px, and it is outside this screen.

## 6. Unverified

- Arrow-key movement among the radio cards is the browser's native behaviour and is not driven by a test. No screen reader was run; the ARIA links (`aria-describedby`, the radio group's `aria-labelledby`, `role="alert"` and `role="status"`) are asserted in the DOM only.
- I21: only the active-book read's failure is tested. The project section's provider-list and effective-model reads share routes with the panel and the banner, so the fake API cannot fail them alone.
- I25: the settings page's embed is checked end to end (`providers-phone`), but the settings page's own spec still stubs the panel.
- The guided flow's "the update failed on retry" message (`guidedNotUpdated`) has no test; the create, key and default failures do.
- The banner's time in "Checking the AI..." against an unreachable Ollama host was not measured; the e2e environment's Ollama host does not answer, and the banner waits for the API's reply.
- The insecure-context note is tested through the `SECURE_CONTEXT` token. The e2e runs on `127.0.0.1`, which is a secure context, so no browser run showed the note on a plain-HTTP address.
- Contrast ratios in light and dark were not measured. The colours are the `var(--mat-sys-*)` tokens; the screenshots were read by eye.
- Retry after a failed create in the flow creates the provider again, since nothing was saved. That is the intended behaviour, but no e2e covers the retry path.
