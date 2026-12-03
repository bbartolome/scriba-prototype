---
id: SHL-24
title: Stop the preferences-step spec failing on CI, and load the Roboto font the theme names
module: shell
phase: none
milestone: M7
blocked_by: []
parallel_with: []
unblocks: []
---

# SHL-24 — CI spec failure and self-hosted Roboto

This unit is ungated (`phase: none`). It has two parts that share a branch: a test-only fix that makes the web suite pass on the CI runner, and a font load for the typeface the theme already names. Nothing blocks it and nothing waits for it.

## Why
- The `ci` workflow on `main` failed in its Test step. In `apps/web/src/app/features/setup-auth/preferences-step.spec.ts`, tests PR1 to PR7 each timed out at 5000 ms, and stderr logged `ApplicationRef has already been destroyed`. PR8 passed. The failure recurs on recent `main` commits (run 44746855241). The web suite passes on a developer machine, so the failure depends on how the runner groups the files.
- The Material theme names Roboto (`typography: Roboto` in `apps/web/src/material-theme.scss`), but nothing loads it. The body text fell back to the browser's serif.

## Decisions

### The CI failure (test-only, no timeout change)
- **Reproduced.** `CI=true taskset -c 0,1 npx ng test --watch=false` in `apps/web`, which gives the runner's two CPUs, prints `Test Files 1 failed | 87 passed (88)` and `Tests 7 failed | 600 passed (607)`, the same counts as the CI log. The default CPU count passes.
- **Mechanism.** The Angular unit-test builder runs Vitest with `isolate: false` by default, so all spec files in one worker share the same Angular module instances. Four specs override `StepBody`, the wizard's step body, with `TestBed.overrideComponent`. `setup-page.spec.ts` replaces the preferences step with a stub. TestBed puts the original `StepBody` back after each test, but `SetupPage` is not overridden, so its cached template view can keep the replacement definition. The next file in the worker that renders `/setup` (here, `preferences-step.spec.ts`) then renders the stub: `<app-preferences-step>` stays empty, no "Save preferences" button appears, and each test that waits for it times out. PR8 is synchronous, so it passed.
- **Evidence.** Bisecting the folder on two CPUs: `preferences-step` with `settings-page` passes; with `setup-page` it fails; `setup-page`'s C1c test alone fails; its X3 test alone, which renders nothing, passes. In the failing run the element's component class is `_PreferencesStepStub`, the class from `setup-page.spec.ts`. `SetupPage`'s cached view holds a `StepBody` definition that is not the current one.
- **Fix.** `setup-page.spec.ts`, `preferences-step.spec.ts` and `first-project-step.spec.ts` (the three specs that override `StepBody` and render `/setup`) each add `TestBed.overrideComponent(SetupPage, {});` in `renderSetup`, right after the `StepBody` override, with a comment. The override gives each test its own `SetupPage` definition, so the view is built with that test's `StepBody` override, and TestBed restores `SetupPage` afterwards. `providers-step.spec.ts` overrides `StepBody` too but never renders `SetupPage`, so it needs no change. No assertion changes.
- **Reverse order.** A plain `/setup` render that runs first caches the real `StepBody` definition in `SetupPage`'s view, and a later `StepBody` override is then silently ignored. Checked with a temporary probe spec (a plain `/setup` render, larger than the other specs so that it runs first, verified with the verbose reporter): the base `setup-page.spec.ts` fails 5 of 19 tests after it, and the fixed one passes 19 of 19. The base `preferences-step.spec.ts` still passes after it, because its own tests use the real `PreferencesStep`. The probe was deleted and is not committed.
- **Rejected: a longer timeout.** The waits are not slow. The stub never renders, so no timeout would let the Save button appear.
- **Rejected: `isolate: true`.** It also makes the suite pass, but it runs for 151 s on two CPUs. The non-isolated run takes about 20 s on the same CPUs (measured with the failing file excluded). A runner-wide change for one stale view is too costly.
- **Rejected: an `afterEach` that clears `SetupPage`'s cached view.** It passed the order that failed, but it sets Angular's internal `tView` field, and it runs only after the overriding spec's tests. It cannot clear a view made before them, so it misses the reverse order above. The override does not depend on Angular internals and covers both orders.

### Roboto (`fix(SHL-24)`)
- `@fontsource/roboto` is pinned at `5.3.0` with `--save-exact`. That matches `@fontsource/material-icons` at `5.3.0`.
- `apps/web/src/styles.css` imports the `latin` and `latin-ext` files for weights 400, 500 and 700 (six files). Material's typography tokens use 400 and 500 only. 700 covers the app's own `font-weight: 600` headings and the browser's bold. Each file declares a `unicode-range`, so a page downloads only the subsets it uses.
- The body keeps the theme's family and gains a sans-serif fallback: `font-family: var(--mat-sys-body-medium-font), sans-serif;` after the `font` shorthand in `material-theme.scss`. Material's own component tokens still name Roboto with no fallback. Those tokens are outside this unit and are unchanged.
- `apps/web/ngsw-config.json` is unchanged. Its `assets` group already matches `**/*.(…|woff|woff2)`, and that glob covers the emitted `/media/roboto-*.woff2` and `.woff` files just as it covers the Material Icons files. `ngsw.json` lists 12 Roboto files and 2 Material Icons files in that group.
- No test is added. Vitest does not load the global stylesheet, so there is no unit seam, and the e2e suite needs the full stack. The font is checked from the build output and in headless Chromium.

## Acceptance criteria (test seam: `ng test` for the web suite; build output and headless Chromium for the font)
- [x] `CI=true taskset -c 0,1 npx ng test --watch=false` in `apps/web` passes 88 of 88 files and 607 of 607 tests, in three runs. Before the fix the same command gave 7 failed.
- [x] `npm test -w @bbartolome/scriba-web` exits 0: 88 of 88 files, 607 of 607 tests.
- [x] The reverse order passes: the probe followed by `setup-page.spec.ts` gives 19 of 19 with the fix (5 of 19 fail without it).
- [x] No assertion is removed, skipped or weakened. Each spec diff adds one import and one `TestBed.overrideComponent(SetupPage, {})` call with its comment.
- [x] `npm run lint` exits 0, including `prettier --check`.
- [x] `npm run build -w @bbartolome/scriba-web` exits 0. The initial total is 599.54 kB, up from 598.12 kB before the font change. The 500 kB budget warning is unchanged in kind.
- [x] The built `styles-*.css` has `@font-face` rules for Roboto at 400, 500 and 700, and its `body` rule ends with `font-family:var(--mat-sys-body-medium-font),sans-serif`.
- [x] `ngsw.json` lists the Roboto files in the `assets` group.
- [x] Headless Chromium on the built `browser/` folder: the body's computed font is `Roboto, sans-serif`; `document.fonts.check` is true for `400 14px Roboto` and `500 14px Roboto`; the latin and latin-ext 400 and 500 files load. The 700 face loads only when bold text renders.

Not verified: a GitHub Actions run, and the 700 face on a page that shows bold text. The `SetupPage` override relies on TestBed's documented override behaviour; the reverse-order result is from the probe run above, not from a permanent test.
