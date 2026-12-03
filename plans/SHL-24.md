---
id: SHL-24
status: done
---
# SHL-24 plan — CI spec failure and Roboto

Unit: `units/SHL-24-ci-spec-timeout-roboto.md`. Two commits on `unit/SHL-24` on top of `origin/main`: `test(SHL-24)` for the spec fix, and `fix(SHL-24)` for the font, the unit, this plan and the two index entries.

## Root cause
The unit-test builder runs Vitest with `isolate: false`, so spec files in one worker share Angular's module instances. `setup-page.spec.ts` overrides `StepBody` and renders `/setup`. TestBed puts `StepBody` back after each test, but `SetupPage` is not overridden, so its cached template view can keep the override's replacement definition. The next file in the worker that renders `/setup`, `preferences-step.spec.ts`, rendered the stub `PreferencesStepStub` in place of `PreferencesStep`. The Save button never appeared, and PR1 to PR7 timed out. PR8 is synchronous and passed.

## Change
- `setup-page.spec.ts`, `preferences-step.spec.ts` and `first-project-step.spec.ts` add `TestBed.overrideComponent(SetupPage, {});` in `renderSetup`, after the `StepBody` override, with a comment. Each test then gets its own `SetupPage` definition, so its view is built with that test's `StepBody` override. The import of `SetupPage` is added to each file. No assertion changes.
- `providers-step.spec.ts` is unchanged: it overrides `StepBody` but never renders `SetupPage`.
- `apps/web/package.json` and `package-lock.json`: `@fontsource/roboto` `5.3.0`, exact.
- `apps/web/src/styles.css`: latin and latin-ext imports for weights 400, 500 and 700.
- `apps/web/src/material-theme.scss`: `font-family: var(--mat-sys-body-medium-font), sans-serif;` on `body`.
- `ngsw-config.json`: unchanged, because its `assets` glob already covers the `.woff2` and `.woff` files.
- `units/README.md` (phase table row and the Ungated list) and `modules/shell.md` (an ordering paragraph and a graph line) list SHL-24.

## Rejected options
- A longer timeout: the stub never renders, so no timeout helps.
- `isolate: true`: passes, but 151 s on two CPUs against about 20 s for the non-isolated run with the failing file excluded.
- An `afterEach` that clears `SetupPage`'s cached view with `ɵgetComponentDef(...).tView = null`: it passed the order that failed, but it uses Angular's internal field, and it runs after the overriding spec, so it misses a `/setup` view cached earlier by a spec that does not override `StepBody`.

## Evidence
- Before the fix, two CPUs (`taskset -c 0,1`, `CI=true`): `Tests 7 failed | 600 passed (607)`, `Test Files 1 failed | 87 passed (88)`, the CI counts. Pair `preferences-step` with `setup-page`: 7 failed. With `settings-page`: passes.
- The failing element's class is `_PreferencesStepStub`. `SetupPage`'s cached view holds a `StepBody` definition that is not the current one.
- Reverse order: a temporary probe spec that renders `/setup` with no override, run first (verbose reporter confirms the order), then `setup-page.spec.ts`: base file 5 of 19 failed; fixed file 19 of 19 passed. The probe was deleted.
- After the fix, two CPUs: 88 of 88 files, 607 of 607 tests, in three runs, no `NG0406`. Default CPUs with `npm test -w @bbartolome/scriba-web`: 88 of 88, 607 of 607.
- Build: initial total 599.54 kB (598.12 kB before the font change). Headless Chromium on the built output: body font `Roboto, sans-serif`; Roboto 400 and 500 `loaded`; 700 `unloaded` until bold text renders.
