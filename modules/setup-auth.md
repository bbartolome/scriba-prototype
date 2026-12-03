## Setup & auth

Setup & auth gives Scriba one way in and one guard: a reusable setup token and handshake that sets a stateless session cookie on loopback; Tailscale Serve identity on the tailnet; one default-deny global guard (Host allowlist, credential, full-Origin check on mutations, no CORS, `frame-ancestors 'none'`); the `/setup` wizard and settings page; the owner allowlist; the compose-version warning; and the cross-module GET/HEAD-never-mutate and mutation-guard invariant tests.

### Ordering

API work for `phase:token-guard` starts before Frontend shell `phase:core`; only the minimal `/setup` page (SAU-06) needs it. In `phase:tailnet`, the LocalAPI client, the tailnet guard path and the allowlist are built and tested against a fake LocalAPI socket, so they may start once `phase:token-guard` closes; only the gate (SAU-21) waits on Platform `phase:image-compose` and `phase:smoke` (ST-1 outcome) for real-tailnet verification.

### Dependency graph

```
SAU-01 contract slice  ══> phase:contract
 └─ SAU-02 module skeleton, token store, setup-url, cookie signing, setupAuth section
     └─ SAU-03 handshake, cookie issue, sign-out, identity endpoint, Secure-flag matrix
         ├─ SAU-04 global guard (default-deny, Host, cookie credential, Origin, no CORS, CSP, accessor)
         │    └─ SAU-07 cross-module invariant tests
         ├─ SAU-05 status endpoint + Continue (access-only)
         └─ SAU-06 minimal /setup page + sign-in notice   (needs 05 + Shell phase:core + SHL-20)
 SAU-08 token-guard gate (e2e setup step, demo)  ══> phase:token-guard
 SAU-09 setup-flow API (steps, preferences, preferences reader) ─┐
 SAU-10 compose-version status ──────────────────────────────────┤
 SAU-11 wizard shell + Access step + routing (needs 09, 06) ──┬─ SAU-12 providers step (Model providers phase:settings-ui to embed)
                                                              ├─ SAU-13 preferences step
                                                              └─ SAU-14 first-project step (Project store phase:contract; PST-12 to run)
 SAU-15 settings page + recovery docs (needs 09, 10, 06)
 SAU-16 setup-flow gate (e2e leg via /setup first-project, demo)  ══> phase:setup-flow
 SAU-17 LocalAPI client + normalised status (fake socket; needs 08)
  ├─ SAU-18 tailnet guard path (Host from DNSName, identity header, https Origin)
  │    └─ SAU-19 owner allowlist
  └─ SAU-20 Tailscale UI in /setup and settings (needs 11, 15)
 SAU-21 tailnet gate (socket smoke, Serve verification, docs, late login; Platform phase:image-compose + phase:smoke)  ══> phase:tailnet
 SAU-22 guard dev mode (SCRIBA_DEV_AUTH skips cookie + Origin for local runs; ungated, no blockers)
```

### Parallelism
- After SAU-02: SAU-03. After SAU-03: SAU-04 and SAU-05 in parallel; SAU-06 once Shell `phase:core` and SHL-20 land; SAU-07 after SAU-04.
- After SAU-08: SAU-09, SAU-10 and SAU-17 in parallel. After SAU-11: SAU-12, SAU-13, SAU-14 in parallel; SAU-15 in parallel with SAU-11.
- After SAU-17: SAU-18 and SAU-20 in parallel.
- SAU-22 has no blockers and can run at any time.

### Cross-cutting decisions
- One vertical module: `apps/api/src/modules/setup-auth/` (NestJS `@Module`, one import in the composition root) and `apps/web/src/app/features/setup-auth/` (lazy `Routes`) with two app-level routes, `/setup` and `/settings` (both minimum device class `phone`; `/settings` has a nav entry, `/setup` doesn't). API routes under `/api/setup-auth/…`.
- **In-process exports** (NestJS providers, not contract members): the global guard with its public marker, the request-identity accessor, and a read-only preferences reader (`authorName`, `defaultGenrePack`; Compile & export's fallback author name).
- Errors use Platform's base error shape and code convention. The Shell's API client sends 401s to the sign-in notice on `/setup`.
- This module publishes **no SSE events** in v1; UIs poll.
- The identity is for display and logs only: no user table, no per-user data, never used to partition data.

### Settled decisions (do not reopen)
The token is reusable; loopback requires a cookie; the tailnet is trusted. `frame-ancestors 'none'`, port-suffixed cookie names, the stateless cookie keyed from the token (replacing the token revokes all cookies), and the peer-address check on the identity header (with a dedicated Serve listener as the fallback if ST-1 disproves it) are adopted. Where a manual check (the `Secure` matrix, the socket-permission smoke test, Serve Host preservation) could disprove an assumption, apply the named fallback and record the result instead of stopping.

### Secure-flag matrix
The check is whether each browser keeps a cookie that the server sets over plain `http` on each loopback Host. The matrix was not run, so the outcome is unknown:

| Browser | `127.0.0.1` | `localhost` | Status |
|---|---|---|---|
| Safari, macOS | not run | not run | Not run: this environment is a Linux container with Chromium only. |
| Chrome, macOS | not run | not run | Not run: the same reason. |
| Firefox, macOS | not run | not run | Not run: the same reason. |
| Firefox (Playwright build) | not run | not run | Not run: no run was made. |
| WebKit (Playwright build) | not run | not run | Not run: no run was made. |

Cookies are issued only on loopback, and they are issued without the `Secure` attribute (the handshake test for criterion 1 asserts this).

The no-`Secure` fallback is applied (module line 47). A Chromium probe, if run, is optional evidence, not a pass. No Chromium probe was run.

### Real-tailnet and socket checks (SAU-21)

The steps and commands are in `deploy/RUNBOOK.md`, section `## SAU-21: socket and real-tailnet checks`. Every result below is `not run` until the record is filled in.

| Check | Host and date | Result |
|---|---|---|
| S1 `id -u` (Mac) | Mac, Docker Desktop daemon, 2026-11-17 | `1001` |
| S2 status (Mac) | Mac, Docker Desktop daemon, 2026-11-17 | `200 NeedsLogin` (repeated after S3: unchanged) |
| S3 write probe (Mac) | Mac, Docker Desktop daemon, 2026-11-17 | `403 prefs write access denied` (writes refused for UID 1001) |
| S1 to S3 (Linux) | not run | not run: no Linux Docker Engine host reachable |
| R1 before login | Mac, `sau21-check` stack, 2026-11-17 | `200 NeedsLogin authURL=true`; `StartedAt0` 2026-11-17T11:52:54.50840918Z |
| R4(a) Host forwarding | not run | not run |
| R4(b) identity injection and stripping, with the reader | not run | not run |
| R5 published-path peer | not run | not run |
| R5 Serve-path peer | not run | not run |
| R6 `t1 - t0` and `StartedAt` | not run | not run |
| Image revision (T0) | Mac, 2026-11-17 | `20f6eac` (built as `bbartolome/scriba:sau21-check`) |
| Socket fallback applied | 2026-11-17 | no: S2 passed on variant B, so step 13 did not run |
| Teardown (plan step 17) | Mac, 2026-11-17 | not run: pending. The stack `sau21-check`, `/tmp/sau21-install` and `/tmp/sau21-fresh` are still up for the login. Teardown, and the note that the machine stays in the tailnet's machine list, are pending |

### The Settings screen (SHL-28)
- `/settings` is headed "Settings" with the line "Your name, other devices and recovery.". Its sections, in order: About you (author name, saved with "Save name"; the hint says it is the author of an exported book that names none); Using Scriba from other devices (Tailscale, then "Allowed logins"); "Locked out, or a link leaked?" (a disclosure with the four ways back); This browser and version (identity, "Sign out this browser", the versions, the compose warning, "Re-run setup"); Preferences (the default genre pack, saved with "Save default"; the theme note says the theme is kept on this device only); and "Model providers" (the AI models panel, unchanged; see the SHL-27 section).
- Each save says "Saving…", then "Saved." only after the server answers. A refused save shows the server's message as an alert and never says "Saved.". A failed sign-out says so on the page and keeps the author there.
- **Allowlist confirmation.** Turning "Allow only listed Tailscale logins" on while no login is listed does not send anything at first. It asks "Turn this on with no logins listed?", and "Keep it off" sends nothing. The reason: the server adds the owner's login only when it can read it. If it cannot, and the list is empty, every device that reaches Scriba over Tailscale is refused until the switch is turned off from the computer that runs Scriba. "Turn it on" sends the change; a refused change keeps the saved list and sets the switch back to it.
- **API unchanged.** The allowlist routes and their lockout check are not changed. The lockout check (`ALLOWLIST_LOCKOUT`) is verified in the API: the owner login is seeded when readable, and the guard refuses a request from a login the list does not name. The web page warns before the one case that locks everyone out.
- **Preferences.** The page sends only the fields that changed. The stored default genre pack is the kind the setup wizard suggests for the first book. The Your books picker does not read it: a new book's kind is chosen on the picker (see the Your books section in the project store module).

### Testing principles
- External behaviour only: HTTP status codes, headers, cookies, redirects, files on disk, rendered UI — never internal services, the token store or the signing helper.
- Primary seam: the composed NestJS app (Platform's `create-test-app`) against a temp library folder.
- LocalAPI seam: a small fake Unix-socket server serving recorded `status` payloads is the only test double for tailscaled.
- UI seam: lazy routes with Angular's Vitest runner against a fake API client built from `/setup-auth` contract types.
- Vitest everywhere (NestJS via `unplugin-swc`). Tride's guard is reference only; **its `http://`-only origin assumption must not be copied**.

### Out of scope
- A CLI reset-token command and in-app token rotation (deferred).
- Accounts, a user table, per-user data, read-only reviewer access (reviewers may be added later as long as no per-user identity is built in).
- LAN mode, `0.0.0.0` publishing and a plain `http://scriba` short name.
- A separate installer UI container; host bootstrap, `.env`/compose writing and the update one-liner (Platform). This module only writes `setup-url` and reads `SCRIBA_COMPOSE_VERSION`.
- Provider forms, key storage, model listing, connection test (Model providers). Project creation, import and sample templates (Project store; this module only calls them).
- An "update available" notice and auto-update.
- Tailscale userspace mode (ST-4, deferred) and auth-key management beyond what the installer writes.
- SSE events from this module.
- Replaced designs: an unauthenticated localhost-only design; React and Fastify.
