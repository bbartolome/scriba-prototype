---
id: SHL-27
status: done
---
# SHL-27 plan — guided AI models screen

Unit: `units/SHL-27-guided-ai-models.md` (the capability inventory, with where each capability lives now and the test that reaches it). Module: `modules/providers.md`, section "The AI models screen (SHL-27)". Branch `unit/SHL-27`, worktree `scriba-prototype-wt/shl-27`.

## 1. Decisions

- **D1 The banner claims connected only after a check that reached the provider.** The check reads `GET /api/providers/effective-model`. A model the provider chose by listing (source `auto`) is already listed by that read. An explicit model is confirmed by `GET /api/providers/:id/models` (a listing, so no chat and nothing billed). A provider with an explicit model answers the effective-model read without a call, so the listing is what makes "connected" true.
- **D2 Five codes are "not connected"; any other failure claims nothing.** `PROVIDER_NOT_CONFIGURED`, `PROVIDER_UNREACHABLE`, `PROVIDER_UNAUTHORIZED`, `PROVIDER_MODEL_NOT_FOUND` and `PROVIDER_BAD_RESPONSE` each show their next action (D18 and D19 give the words). A network failure, a rate limit or any other reply shows "Scriba could not check the assistant just now. Nothing was changed. Press Check again." The loading state says "Checking the AI..." and claims nothing. A check past its client limit (D20) reads the same way.
- **D3 Writes re-read the banner.** The providers store publishes `written$` after each successful upsert, remove and app-default write, and the banner checks again.
- **D4 The add flow is three steps.** Step 1: radio cards, one per preset and "Another server", with a plain description; "Next step" waits for a choice. Step 2: the address (prefilled from the card) and the key where the card needs one; problems show after "Next step". Step 3: the model (blank means Automatic), the Ollama notes, the advanced settings, and the two save buttons. Its buttons are "Next step" and "Previous step", so they are not taken for the setup wizard's Next and Back (D26).
- **D5 Test connection in steps 2 and 3 tests the draft.** It sends the draft, with the model typed in step 3, and the key once in the test request, saves nothing, and carries the hint "Tries these settings without saving them. It sends one tiny message, “Hello”, which an online service may bill." Typing again clears the result.
- **D6 The save chain and its retry.** "Save and use this" runs the create (or, on a retry after a create, the update), then the key (skipped when there is none, or when the typed key is the one already saved, D22), then the app default with an empty model. "Save, keep the current default" stops after the key. Each failure names what was saved, then the server's own message (D23). "Nothing was saved." for a failed create; "The AI is saved, but its settings were not updated." for an update; "The AI is saved, but its key was not saved." for the key; "The AI is saved, but it is not the default yet." for a keyless AI's default, and the key is named only for a keyed one. A retry never creates a second provider.
- **D7 "Save, keep the current default" stays.** The brief's capability of adding without changing the default is kept as a button in step 3.
- **D8 Automatic is the provider's own first model (bug 2).** See section 3. The dropdown keeps its sort by name; its Automatic option is labelled "Automatic (the model the provider lists first)", and a note under the dropdown says the first entry in the sorted list can differ. The API is unchanged.
- **D9 The timeout hint is corrected (bug 1).** "Milliseconds Scriba waits for the provider to answer, and between parts of an answer. 0 means 300000 (5 minutes), not no limit. Any other number is used as it is."
- **D10 Plain names with the technical term in brackets.** Creativity (temperature), Longest reply (max tokens), Memory budget (context length), Patience (timeout, milliseconds), Retries. The five sit in a folded "Advanced settings" group that opens when one of them is invalid.
- **D11 Hints were checked against the API code.** Context length: the agent loop trims replayed chat to `contextSize` (an estimate, `conversation-history.ts`), and the number is not sent to the provider. Retries: the retryable error classes, and chat retries only before the first chunk of text (`client/retry.ts`, `client/errors.ts`, `agent-run.ts`). Temperature and max tokens: sent with each chat request (`chatBody`). Key: kept in the secrets file, and only the last four characters are shown.
- **D12 Insecure pages.** The key field shows "This page is not a secure connection, so a key typed here would travel unencrypted. Open Scriba over HTTPS before you type a key." next to the field, linked with `aria-describedby`. The check reads `window.isSecureContext` through the `SECURE_CONTEXT` injection token, so the specs set it.
- **D13 Ollama notes in step 3.** The pull line is shown once in the guided model step, because no model list exists before the save. The edit form keeps its list-based pull line (shown only for an empty list). This is a change from the old add form, which hid the pull line until the save (see section 2).
- **D14 Focus.** Each step's heading takes focus when the step changes, and the flow's heading takes it when the flow opens. Closing the flow or an edit form returns focus to the control that opened it, or to the add entry when that control was replaced (D25).
- **D15 Phone layout.** Every field is `subscriptSizing="dynamic"` and full width up to 40rem. With the fixed subscript, a long hint overlapped the control below it, and a field sized to its input's natural width overflowed the screen at 390 px (found in the screenshots, fixed in `5458bf6`). Buttons and the advanced summary are at least 44 px.
- **D16 Names kept for the existing surfaces.** The page heading is "AI models" and its line is "Connect the AI that helps you write."; the list keeps its `aria-label` "Providers"; the settings page keeps its own heading "Model providers"; the setup step keeps "Model providers: skipped". The menu label "AI models" is unchanged.
- **D17 The edit form saves the update, then the key.** A key failure after a good update keeps the saved settings, says the key was not saved, and clears the typed key.

Rework decisions (review of 35c3eed, items 1 to 10 of the coordinator's list):

- **D18 The banner claims what a check proved.** "Connected" needs a keyless provider whose list includes the model. A keyed provider that the list reaches is "reached": "Scriba reached the AI", and "The key was not tested, because a model list can be public", with the way to test it. A model the provider's list does not include is "could not confirm the model": neither connected nor not connected, and the words say that Ollama names may need a tag and that some services leave models out of their list. Ollama's `:latest` tag is the same model as the bare name, in either direction.
- **D19 A missing default is said only when none is set.** `PROVIDER_NOT_CONFIGURED` says "No AI is set as the app default yet" only when the store's app default is null. Otherwise it shows the server's own message and its `details.hint` (a fresh Ollama lists no models, and the hint is the pull line), then "Open the AI in the list, fix what it needs, then press Check again." A key reference with no stored secret gives the same code and the server's words, with no hint. `PROVIDER_BAD_RESPONSE` says the address did not answer like an AI service, and that it often ends in /v1.
- **D20 A check has a client limit.** The banner gives up after 15 seconds (`CHECK_LIMIT_MS`) and says "The check took too long. Press Check again." Until then Check again works, and a press starts a new check that supersedes the old one.
- **D21 A new card starts a new draft.** Choosing another card clears the key, the name, the model and the test result. The key field shows only for a card that needs a key, or for another server, and a key that is not shown is never sent. The key hint is "Only if this server asks for one" for a local or other server; the account wording is kept for an online service's key only. The server-address hint shows a localhost example only for a local preset, and never for an online one (the online hint has no example at all).
- **D22 A retry sends the key that was typed.** The flow records the key value that the key save sent. A retry sends the key again only when the typed value differs from it, so a corrected key goes out, and an unchanged one is not sent twice.
- **D23 Partial-failure messages name the server's words.** The update, key and default failures each add the server's message after the "Press Save again" line. Only a keyed AI's default message says its key is set.
- **D24 Nothing is left half done.** While a save runs in the flow, its Close and Previous step are disabled, and the panel holds the list's Edit and Delete buttons, the app default select and the bottom add entry. The edit form's Close is held too, and a second Save press is ignored. Save buttons are not disabled while a save runs (their focus would be lost), so the save guards itself.
- **D25 Focus lands on a live element after each action.** Closing a flow or form returns focus to the opener while it is on screen; otherwise to the bottom add entry, which the flow had replaced. A saved flow moves focus to its status line, and a failed save moves it to its alert. "Check again" is never disabled, so focus stays on it through a check. `aria-disabled` is not used there: the button stays operable, so the attribute would say something false. Material buttons are components, so a template reference to one gives the component, not its element; the add entry is found by `data-add-entry` instead.
- **D26 Labels and layout.** The flow's buttons are "Next step" and "Previous step". The flow is a bordered box inside the panel, so it reads as separate from the wizard's own buttons. The route page has padding (16 px, 24 px from 600 px) and a 760 px centred column (the prototype's `.narrow`). The panel adds no padding of its own, so the setup and settings pages, which pad their containers, get none twice.
- **D27 The advanced group opens for a problem and then follows its author.** A problem that appears opens the group. After that only the author's toggle changes it, so a value typed through an invalid one (clear, then type) does not close the group.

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

Rework (the review of 35c3eed):

- `advanced-settings.spec.ts` (new, 3 tests): a value typed key by key keeps the group open (D27); the author's close stands while a problem persists; a new problem reopens it.
- `assistant-status.spec.ts`: the in-flight test asserts Check again is operable and a press starts a new check (it was asserted disabled); 9 new tests for D18 to D20: a default with no listed model (the server's message and hint, not "no default"), a key reference with no secret, an unlisted model (unconfirmed), the `:latest` tag both ways, a keyed provider reached by explicit and by auto, the 15 s limit with fake timers, and the focus that stays on Check again. The bad-response row joins the setup-codes table.
- `guided-add.spec.ts`: the default-failure assertion now names the keyed message and the server's text; 9 new tests: a typed key and the test result do not follow to another card, and a card that asks for no key shows no key field and sends none (D21); name and model reset; the key and server hints by card (D21); "Next step" and "Previous step" (D26); step 3's test sends the typed model (D5); Close and Previous step are held during a save (D24); a failed save moves focus to its alert (D25); a keyless default failure does not mention a key (D23); a failed update says so with the server's message (D23); a corrected key goes out on the retry (D22).
- `providers-panel.spec.ts`: E6's alert expects the server's text (D23); a new block of 5 tests: Close on the flow the bottom Add button opened returns focus to it (D25); a saved flow moves focus to its status line (D25); while a flow save runs the other rows hold Edit and Delete (D24); while an edit save runs, its Close and the other rows' Edit hold, and a second Save sends no second update (D24); Close on the edit form returns focus to its Edit button (D25).
- `providers-test-server.ts`: an empty model list for an Ollama provider carries `details.hint` (the pull line), as the API does.
- The flow's specs use "Next step" (`connection-test.spec.ts`, `providers-host.spec.ts`, `providers-panel.spec.ts`) and `TEXTS.next` elsewhere.
- `e2e/specs/providers-phone.e2e.ts`: after Close, the bottom Add entry is focused; the page title starts at least 16 px in.

## 3. The two reported bugs

- **Bug 1, the timeout hint.** The old hint said that "0 means 300000" and that a larger value is capped at 300000 ms. The cap is wrong. The contract accepts any non-negative integer (`timeout: z.number().int().min(0)`), and the client uses an explicit value as given. Only 0 maps to 300000 (`DEFAULT_ZERO_TIMEOUT_MS`). Fixed in `c25f54e` and in the new copy; the hint is asserted in `providers-panel` E3.
- **Bug 2, the model dropdown order.** Confirmed. The model list is sorted by name for the dropdown (`modelList`), but Automatic (a blank model) takes `ids[0]` of the provider's own list, in the provider's order (`resolve`). The first entry in the dropdown is therefore not necessarily the model Automatic uses. Fixed on the UI side (D8), because changing the API's resolution would change what existing installs use. Asserted in `providers-panel` C2a.

## 4. Known gaps and cleanup

- The model picker's "unsaved" state and `TEXTS.modelUnsaved` are no longer shown. The edit form starts in "loading" and reads the list on open, and the add form is the guided step 3, which is a plain text field with its own hint. The string is unused; removing it is a cleanup for later.
- The guided model step has no explanation that the list is loaded after the save, because there is no list before it. Its hint explains Automatic instead.
- Delete in the list is not followed by a focus move (the row is removed and focus falls to the page). It was not in the review's list, so it is left as it was.
- The `TEXTS.modelUnsaved` string stays unused (see above).

## 5. Checks

From the worktree root, on the final tree:

- `npm run lint`: exit 0 (eslint for each workspace, the examples and packs checks, and `prettier --check .`).
- `npm test -w @bbartolome/scriba-web`: exit 0. 95 files, 713 tests. The providers folder: 10 files, 89 tests.
- `NG_BUILD_MAX_WORKERS=1 npm run build`: exit 0. Initial bundle 578.76 kB raw, 147.63 kB transfer. The build still warns that the 500 kB initial budget is exceeded, as it did before this unit. Two "not ESM" warnings appear, in the contracts package and in the shell's contract chunks; neither file is in this unit, and they were not checked against `main`.
- e2e, the full suite, with `env -u CI SCRIBA_E2E_PORT=18082 npm run e2e`, traces off, and Playwright's default Chromium lookup (`/opt/pw-browsers` is absent, so `SCRIBA_E2E_CHROMIUM` is unset): 46 passed, 1 skipped, of 47. The skip is the existing `test.skip` at `e2e/specs/graph-large.e2e.ts:138`, outside this unit. `providers-phone` 2 of 2.
- Screenshots of the rework, at 390 by 844 and 1280 by 800, light and dark, in `/tmp/shl27-shots-mine/`: `{phone,desk}-{light,dark}-{page,guided-step1}.png`, 8 files. They were taken with a temporary spec, which was deleted before the commit, and read by eye. The 20-file set in `/tmp/shl-27-shots/` predates the rework and is not current; steps 2 and 3, the step-2 error and the edit form were not re-shot.
- Phone measurements (no horizontal overflow; button heights; input sizes) were taken in the first pass, before the rework, and were not re-measured. The e2e checks at 390 by 844 (no sideways overflow, title at least 16 px from the edge, focus after Close) pass on the final tree.

## 6. Unverified

- Arrow-key movement among the radio cards is the browser's native behaviour and is not driven by a test. No screen reader was run; the ARIA links (`aria-describedby`, the radio group's `aria-labelledby`, `role="alert"` and `role="status"`) are asserted in the DOM only.
- I21: only the active-book read's failure is tested. The project section's provider-list and effective-model reads share routes with the panel and the banner, so the fake API cannot fail them alone.
- I25: the settings page's embed is checked end to end (`providers-phone`), but the settings page's own spec still stubs the panel.
- The banner's 15 s client limit is a client-side choice. The API's own timeouts for the listing and the test are separate and were not changed.
- Arrow keys and screen readers: as above; the focus rules (D25) are asserted in jsdom and not in a browser, except the e2e check of focus after Close.
- The banner's time in "Checking the AI..." against an unreachable Ollama host was not measured; the e2e environment's Ollama host does not answer, and the banner waits for the API's reply.
- The insecure-context note is tested through the `SECURE_CONTEXT` token. The e2e runs on `127.0.0.1`, which is a secure context, so no browser run showed the note on a plain-HTTP address.
- Contrast ratios in light and dark were not measured. The colours are the `var(--mat-sys-*)` tokens; the screenshots were read by eye.
- Retry after a failed create in the flow creates the provider again, since nothing was saved. That is the intended behaviour, but no e2e covers the retry path.
