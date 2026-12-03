import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  VERSION_ROUTE,
  type VersionInfo,
} from '@bbartolome/scriba-contracts/platform';
import {
  ALLOWLIST_ROUTE,
  IDENTITY_ROUTE,
  PREFERENCES_ROUTE,
  SETUP_AUTH_EXAMPLES,
  SETUP_STATUS_ROUTE,
  SIGN_OUT_ROUTE,
  TAILSCALE_STATUS_ROUTE,
  type SetupStatus,
  type TailscaleStatus,
} from '@bbartolome/scriba-contracts/setup-auth';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { from, switchMap } from 'rxjs';
import { APP_ROUTES } from '../../app.routes';
import { ApiError } from '../../shell/api-error';
import {
  restoreMatchMedia,
  stubMatchMedia,
} from '../../shell/testing/match-media';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from '../../shell/testing/test-doubles';
import { ProvidersPanel } from '../providers/providers.routes';
import { SettingsPage } from './settings-page';
import { TAILSCALE_POLL_MS } from './tailscale-panel';

/** Stands in for the Model providers panel, which makes its own reads. */
@Component({ selector: 'app-providers-panel', template: '' })
class ProvidersStub {}

const version = {
  version: '1.2.3',
  revision: 'abc1234',
  builtAt: '2026-11-14T00:00:00Z',
  composeVersion: 3,
} satisfies VersionInfo;

// The one-liner of units/SAU-10-compose-version-status.md line 21, written out here, so that a typo
// in COMPOSE_UPDATE_COMMAND fails this test.
const COMPOSE_ONE_LINER =
  'docker run --rm -e SETUP=true bbartolome/scriba | bash';
const LOOPBACK_TEXT = 'Signed in from this computer (loopback).';
const TAILNET_TEXT = 'Signed in over the tailnet as ada@example.com.';
const VERSION_TEXT = 'Scriba 1.2.3 (revision abc1234)';
const COMPOSE_TEXT = 'Compose version 3';
const RECOVERY_COMMANDS = [
  'cat ~/Books/.scriba/setup-url',
  'docker compose logs scriba',
  '~/Books/.scriba/setup-token',
  'docker compose restart',
  'docker compose stop',
  '~/Books/.scriba/',
];

beforeEach(() => {
  stubMatchMedia(390, 844);
});

afterEach(() => {
  restoreMatchMedia();
});

/** The status with the given compose check and the example steps. */
function statusWith(compose: SetupStatus['compose']): SetupStatus {
  return { ...SETUP_AUTH_EXAMPLES.setupStatus, compose };
}

/** Renders `/settings` with the doubles, and the providers panel replaced by a stub. */
async function renderSettings(
  doubles: ShellTestDoubles,
): Promise<RouterTestingHarness> {
  TestBed.overrideComponent(SettingsPage, {
    remove: { imports: [ProvidersPanel] },
    add: { imports: [ProvidersStub] },
  });
  TestBed.configureTestingModule({
    providers: [provideRouter(APP_ROUTES), ...doubles.providers],
  });
  return RouterTestingHarness.create('/settings');
}

/** A new render of `/settings`: away to the not-found page, then back, so the page reads again. */
async function rerender(harness: RouterTestingHarness): Promise<void> {
  await harness.navigateByUrl('/no-such-page');
  await harness.navigateByUrl('/settings');
}

function rootOf(harness: RouterTestingHarness): HTMLElement {
  const root = harness.routeNativeElement;
  if (!root) {
    throw new Error('The settings page is not rendered.');
  }
  return root;
}

function paragraphs(root: ParentNode): string[] {
  return [...root.querySelectorAll('p')].map((p) =>
    (p.textContent ?? '').trim(),
  );
}

function buttonTexts(root: ParentNode): string[] {
  return [...root.querySelectorAll('button')].map((b) =>
    (b.textContent ?? '').trim(),
  );
}

function buttonNamed(root: ParentNode, text: string): HTMLButtonElement | null {
  const found = [...root.querySelectorAll('button')].find(
    (b) => (b.textContent ?? '').trim() === text,
  );
  return found ?? null;
}

function codeTexts(root: ParentNode): string[] {
  return [...root.querySelectorAll('code')].map((c) =>
    (c.textContent ?? '').trim(),
  );
}

/** The section that has a heading (an h2 or an h3) with the given text. */
function sectionNamed(root: ParentNode, heading: string): HTMLElement {
  const section = [...root.querySelectorAll('section')].find((s) =>
    [...s.querySelectorAll('h2, h3')].some(
      (h) => (h.textContent ?? '').trim() === heading,
    ),
  );
  if (!section) {
    throw new Error(`No section named ${heading}.`);
  }
  return section;
}

/** The POSTs of one path that reached the fake client, in order. */
function postsTo(doubles: ShellTestDoubles, path: string) {
  return doubles.api.requests.filter(
    (r) => r.method === 'POST' && r.path === path,
  );
}

/** Runs a check until it passes, with change detection before each try. */
async function settle(
  harness: RouterTestingHarness,
  check: (root: HTMLElement) => void,
): Promise<void> {
  await vi.waitFor(
    () => {
      harness.detectChanges();
      check(rootOf(harness));
    },
    { timeout: 5000 },
  );
}

/**
 * Canned answers for the settings page's reads, as S1 step 1: the identity, the status, the
 * versions, the Tailscale status, the allowlist (off and empty) and the preferences.
 */
function respondSettingsReads(
  doubles: ShellTestDoubles,
  tailscale: TailscaleStatus,
): void {
  doubles.api.respond(
    'GET',
    IDENTITY_ROUTE,
    SETUP_AUTH_EXAMPLES.identityLoopback,
  );
  doubles.api.respond(
    'GET',
    SETUP_STATUS_ROUTE,
    statusWith(SETUP_AUTH_EXAMPLES.composeOk),
  );
  doubles.api.respond('GET', VERSION_ROUTE, version);
  doubles.api.respond('GET', TAILSCALE_STATUS_ROUTE, tailscale);
  doubles.api.respond(
    'GET',
    ALLOWLIST_ROUTE,
    SETUP_AUTH_EXAMPLES.setupAuthSection.allowlist,
  );
  doubles.api.respond(
    'GET',
    PREFERENCES_ROUTE,
    SETUP_AUTH_EXAMPLES.preferences,
  );
}

describe('S1 settings page with the fake API', () => {
  it('S1 the settings page shows the identity variants, the versions, the compose warning for mismatch and unknown and not for ok, posts the sign-out, and navigates to /setup on re-run', async () => {
    const doubles = createShellTestDoubles();
    // Step 1: canned answers for every read and command the page makes.
    doubles.api.respond(
      'GET',
      IDENTITY_ROUTE,
      SETUP_AUTH_EXAMPLES.identityLoopback,
    );
    doubles.api.respond(
      'GET',
      SETUP_STATUS_ROUTE,
      statusWith(SETUP_AUTH_EXAMPLES.composeOk),
    );
    doubles.api.respond('GET', VERSION_ROUTE, version);
    doubles.api.respond(
      'GET',
      TAILSCALE_STATUS_ROUTE,
      SETUP_AUTH_EXAMPLES.tailscaleUnavailable,
    );
    doubles.api.respond(
      'GET',
      ALLOWLIST_ROUTE,
      SETUP_AUTH_EXAMPLES.setupAuthSection.allowlist,
    );
    doubles.api.respond(
      'GET',
      PREFERENCES_ROUTE,
      SETUP_AUTH_EXAMPLES.preferences,
    );
    doubles.api.respond('POST', PREFERENCES_ROUTE, {
      authorName: 'Ada',
      defaultGenrePack: 'fiction',
    });
    doubles.api.respond('POST', SIGN_OUT_ROUTE, null);

    // Step 2: the sections, the loopback identity, the versions, no warning text for ok, and the
    // four recovery steps with their commands.
    const harness = await renderSettings(doubles);
    const router = TestBed.inject(Router);
    await settle(harness, (root) => {
      expect(paragraphs(root)).toContain(LOOPBACK_TEXT);
      expect(paragraphs(root)).toContain(VERSION_TEXT);
      expect(paragraphs(root)).toContain(COMPOSE_TEXT);
      expect(buttonTexts(root)).toEqual(
        expect.arrayContaining(['Sign out this browser', 'Re-run setup']),
      );
      expect(root.querySelector('app-providers-panel')).not.toBeNull();
      // The warning element exists once the status has loaded; for ok it shows no code.
      expect(root.querySelectorAll('app-compose-warning')).toHaveLength(1);
      expect(root.querySelectorAll('app-compose-warning code')).toHaveLength(0);
      expect(root.textContent).not.toContain(COMPOSE_ONE_LINER);
      const recovery = root.querySelector<HTMLElement>('details');
      if (!recovery) throw new Error('no recovery disclosure');
      expect(recovery.querySelector('summary')?.textContent?.trim()).toBe(
        'Locked out, or a link leaked?',
      );
      expect(recovery.querySelectorAll('li')).toHaveLength(4);
      expect(codeTexts(recovery)).toEqual(
        expect.arrayContaining(RECOVERY_COMMANDS),
      );
    });

    // Step 3: the tailnet identity, on a new render.
    doubles.api.respond(
      'GET',
      IDENTITY_ROUTE,
      SETUP_AUTH_EXAMPLES.identityTailnet,
    );
    await rerender(harness);
    await settle(harness, (root) =>
      expect(paragraphs(root)).toContain(TAILNET_TEXT),
    );

    // Step 4: the warning for mismatch and for unknown, each with the one-liner only.
    for (const compose of [
      SETUP_AUTH_EXAMPLES.composeMismatch,
      SETUP_AUTH_EXAMPLES.composeUnknown,
    ]) {
      doubles.api.respond('GET', SETUP_STATUS_ROUTE, statusWith(compose));
      await rerender(harness);
      await settle(harness, (root) => {
        const warnings = root.querySelectorAll('app-compose-warning');
        expect(warnings).toHaveLength(1);
        const warning = root.querySelector('app-compose-warning');
        expect(warning && codeTexts(warning)).toEqual([COMPOSE_ONE_LINER]);
      });
    }

    // Step 5: changing one field posts only that field, and the Save button sends it.
    await settle(harness, (root) =>
      expect(
        root.querySelector('input[name="defaultGenrePack"]'),
      ).not.toBeNull(),
    );
    const field = rootOf(harness).querySelector<HTMLInputElement>(
      'input[name="defaultGenrePack"]',
    );
    if (!field) {
      throw new Error('The genre pack field is not rendered.');
    }
    field.value = 'fiction';
    field.dispatchEvent(new Event('input'));
    harness.detectChanges();
    buttonNamed(rootOf(harness), 'Save default')?.click();
    await vi.waitFor(
      () => expect(postsTo(doubles, PREFERENCES_ROUTE)).toHaveLength(1),
      { timeout: 5000 },
    );
    expect(postsTo(doubles, PREFERENCES_ROUTE)).toEqual([
      {
        method: 'POST',
        path: PREFERENCES_ROUTE,
        body: { defaultGenrePack: 'fiction' },
      },
    ]);

    // Step 6: Sign out this browser posts an empty body and goes to /setup.
    harness.detectChanges();
    buttonNamed(rootOf(harness), 'Sign out this browser')?.click();
    await vi.waitFor(() => expect(router.url).toBe('/setup'), {
      timeout: 5000,
    });
    expect(postsTo(doubles, SIGN_OUT_ROUTE)).toEqual([
      { method: 'POST', path: SIGN_OUT_ROUTE, body: {} },
    ]);

    // Step 7: Re-run setup goes to /setup and sends no request.
    await harness.navigateByUrl('/settings');
    await settle(harness, (root) =>
      expect(buttonTexts(root)).toContain('Re-run setup'),
    );
    const postsBefore = doubles.api.requests.filter(
      (r) => r.method === 'POST',
    ).length;
    expect(router.url).toBe('/settings');
    buttonNamed(rootOf(harness), 'Re-run setup')?.click();
    await vi.waitFor(() => expect(router.url).toBe('/setup'), {
      timeout: 5000,
    });
    expect(
      doubles.api.requests.filter((r) => r.method === 'POST'),
    ).toHaveLength(postsBefore);
  });
});

/** The number of status reads that reached the fake client. */
function statusReads(doubles: ShellTestDoubles): number {
  return doubles.api.requests.filter(
    (r) => r.method === 'GET' && r.path === TAILSCALE_STATUS_ROUTE,
  ).length;
}

/** The links of a section: the text and the href of each `<a>`. */
function linksIn(
  section: HTMLElement,
): { text: string; href: string | null }[] {
  return [...section.querySelectorAll('a')].map((a) => ({
    text: (a.textContent ?? '').trim(),
    href: a.getAttribute('href'),
  }));
}

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
}

/**
 * Lets the pending promises run on real timers, with change detection after each turn, for at most
 * 100 turns, until the check passes. Fake timers do not advance here: `vi.waitFor` would advance
 * them, so the S3 test does not use it.
 */
async function waitForTurns(
  harness: RouterTestingHarness,
  check: (root: HTMLElement) => void,
): Promise<void> {
  let lastError: unknown;
  for (let turn = 0; turn < 100; turn++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();
    try {
      check(rootOf(harness));
      return;
    } catch (error: unknown) {
      lastError = error;
    }
  }
  throw lastError;
}

/** Lets the pending promises run on real timers, then runs change detection. */
async function flushTurns(harness: RouterTestingHarness): Promise<void> {
  for (let turn = 0; turn < 3; turn++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  harness.detectChanges();
}

describe('S3 settings page polling', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('S3 the Tailscale status is read every 5 s while the page is visible, and not while it is hidden or after the page is left; the settings section shows the login link and then the tailnet URL', async () => {
    // Only the poll's interval is fake. Angular, the dynamic import and setTimeout stay real.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    setVisibility('visible');
    const doubles = createShellTestDoubles();
    // Canned answers as S1 step 1, with the status read answering NeedsLogin with a login link.
    respondSettingsReads(doubles, SETUP_AUTH_EXAMPLES.tailscaleNeedsLogin);
    const harness = await renderSettings(doubles);

    // (a) The Tailscale section shows the login link to its authURL.
    await waitForTurns(harness, (root) =>
      expect(linksIn(sectionNamed(root, 'Tailscale'))).toEqual([
        {
          text: 'Log in to Tailscale',
          href: SETUP_AUTH_EXAMPLES.tailscaleNeedsLogin.authURL,
        },
      ]),
    );
    const readsAtStart = statusReads(doubles);

    // (b) The next poll reads Running: the section shows the tailnet URL and no login link.
    doubles.api.respond(
      'GET',
      TAILSCALE_STATUS_ROUTE,
      SETUP_AUTH_EXAMPLES.tailscaleRunning,
    );
    vi.advanceTimersByTime(TAILSCALE_POLL_MS);
    await flushTurns(harness);
    expect(statusReads(doubles)).toBe(readsAtStart + 1);
    expect(linksIn(sectionNamed(rootOf(harness), 'Tailscale'))).toEqual([
      {
        text: 'Open Scriba over the tailnet',
        href: SETUP_AUTH_EXAMPLES.tailscaleRunning.tailnetURL,
      },
    ]);

    // (c) Hidden: no read while the document is hidden, however long the wait.
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(3 * TAILSCALE_POLL_MS);
    await flushTurns(harness);
    expect(statusReads(doubles)).toBe(readsAtStart + 1);

    // (d) Visible again: one read at once, then one per poll interval.
    setVisibility('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await flushTurns(harness);
    expect(statusReads(doubles)).toBe(readsAtStart + 2);
    vi.advanceTimersByTime(TAILSCALE_POLL_MS);
    await flushTurns(harness);
    expect(statusReads(doubles)).toBe(readsAtStart + 3);

    // (e) Left: the page is destroyed, so no read follows however long the wait.
    await harness.navigateByUrl('/no-such-page');
    const readsWhenLeft = statusReads(doubles);
    vi.advanceTimersByTime(3 * TAILSCALE_POLL_MS);
    await flushTurns(harness);
    expect(statusReads(doubles)).toBe(readsWhenLeft);
  });
});

/** The text the allowlist panel shows for a refused change (C7). */
const LOCKOUT_TEXT =
  'This change would leave this Tailscale login out of the allowlist, so it was refused. Make the change from the computer that runs Scriba.';

describe('S2 settings page allowlist', () => {
  it('S2 turning the allowlist on with no logins asks first; Keep it off sends nothing; a refused confirmed change shows the lockout text and sets the switch back; an accepted one shows the saved state and logins', async () => {
    const doubles = createShellTestDoubles();
    respondSettingsReads(doubles, SETUP_AUTH_EXAMPLES.tailscaleUnavailable);
    const harness = await renderSettings(doubles);

    /** The switch of the allowlist section, as the browser reports it. */
    const switchState = (root: HTMLElement): string | null =>
      sectionNamed(root, 'Allowed logins')
        .querySelector('button[role="switch"]')
        ?.getAttribute('aria-checked') ?? null;
    const confirmation = (root: HTMLElement): HTMLElement | null =>
      root.querySelector<HTMLElement>(
        '[role="group"][aria-labelledby="confirm-heading"]',
      );
    const clickSwitch = (): void =>
      sectionNamed(rootOf(harness), 'Allowed logins')
        .querySelector<HTMLButtonElement>('button[role="switch"]')
        ?.click();

    await settle(harness, (root) => {
      expect(switchState(root)).toBe('false');
      expect(paragraphs(sectionNamed(root, 'Allowed logins'))).toContain(
        'No logins are listed.',
      );
    });

    // (a) Turning it on with no logins listed asks first, and sends nothing yet.
    clickSwitch();
    await settle(harness, (root) => {
      expect(confirmation(root)).not.toBeNull();
      expect(switchState(root)).toBe('false');
    });
    expect(postsTo(doubles, ALLOWLIST_ROUTE)).toHaveLength(0);

    // (b) Keep it off closes the question and sends nothing.
    buttonNamed(rootOf(harness), 'Keep it off')?.click();
    await settle(harness, (root) => {
      expect(confirmation(root)).toBeNull();
      expect(switchState(root)).toBe('false');
    });
    expect(postsTo(doubles, ALLOWLIST_ROUTE)).toHaveLength(0);

    // (c) A confirmed change that is refused: one POST with the new value, the lockout text, no server text,
    // and the switch back to the saved state.
    doubles.api.fail(
      'POST',
      ALLOWLIST_ROUTE,
      new ApiError(403, 'SETUP_ALLOWLIST_LOCKOUT', 'server text'),
    );
    clickSwitch();
    await settle(harness, (root) =>
      expect(buttonNamed(root, 'Turn it on')).not.toBeNull(),
    );
    buttonNamed(rootOf(harness), 'Turn it on')?.click();
    await settle(harness, (root) => {
      expect(paragraphs(sectionNamed(root, 'Allowed logins'))).toContain(
        LOCKOUT_TEXT,
      );
      expect(switchState(root)).toBe('false');
    });
    expect(postsTo(doubles, ALLOWLIST_ROUTE)).toEqual([
      { method: 'POST', path: ALLOWLIST_ROUTE, body: { enabled: true } },
    ]);
    expect(rootOf(harness).textContent).not.toContain('server text');

    // (d) A confirmed change that is accepted: the saved state and its logins are shown, and the lockout text goes.
    doubles.api.respond('POST', ALLOWLIST_ROUTE, SETUP_AUTH_EXAMPLES.allowlist);
    clickSwitch();
    await settle(harness, (root) =>
      expect(buttonNamed(root, 'Turn it on')).not.toBeNull(),
    );
    buttonNamed(rootOf(harness), 'Turn it on')?.click();
    await settle(harness, (root) => {
      const section = sectionNamed(root, 'Allowed logins');
      expect(switchState(root)).toBe('true');
      expect(
        [...section.querySelectorAll('li')].map((li) => li.textContent.trim()),
      ).toEqual(['ada@example.com']);
      expect(paragraphs(section)).not.toContain(LOCKOUT_TEXT);
    });
    expect(postsTo(doubles, ALLOWLIST_ROUTE)).toHaveLength(2);
  });
});

describe('Settings: the page heading, saved answers and sign-out', () => {
  it('S4 shows the page heading and its line; a name save says Saved. only after the answer, and that line takes the focus', async () => {
    const doubles = createShellTestDoubles();
    respondSettingsReads(doubles, SETUP_AUTH_EXAMPLES.tailscaleUnavailable);
    doubles.api.respond('POST', PREFERENCES_ROUTE, {
      authorName: 'Ada Lovelace',
      defaultGenrePack: 'nonfiction',
    });
    const harness = await renderSettings(doubles);

    await settle(harness, (root) => {
      expect(root.querySelector('h1')?.textContent?.trim()).toBe('Settings');
      expect(root.querySelector('h1 + p')?.textContent?.trim()).toBe(
        'Your name, other devices and recovery.',
      );
    });

    await settle(harness, (root) =>
      expect(root.querySelector('input[name="authorName"]')).not.toBeNull(),
    );
    const nameField = rootOf(harness).querySelector<HTMLInputElement>(
      'input[name="authorName"]',
    );
    if (!nameField) throw new Error('no author name field');
    nameField.value = 'Ada Lovelace';
    nameField.dispatchEvent(new Event('input'));
    harness.detectChanges();
    buttonNamed(rootOf(harness), 'Save name')?.click();

    await settle(harness, (root) =>
      expect(
        [...root.querySelectorAll('[role="status"]')].map((el) =>
          el.textContent?.trim(),
        ),
      ).toContain('Saved.'),
    );
    expect(postsTo(doubles, PREFERENCES_ROUTE)).toEqual([
      {
        method: 'POST',
        path: PREFERENCES_ROUTE,
        body: { authorName: 'Ada Lovelace' },
      },
    ]);
    expect(document.activeElement?.textContent?.trim()).toBe('Saved.');
  });

  it('S5 a refused name save shows the server message as an alert, and never says Saved.', async () => {
    const doubles = createShellTestDoubles();
    respondSettingsReads(doubles, SETUP_AUTH_EXAMPLES.tailscaleUnavailable);
    doubles.api.fail(
      'POST',
      PREFERENCES_ROUTE,
      new ApiError(500, 'PLATFORM_INTERNAL', 'The name could not be saved.'),
    );
    const harness = await renderSettings(doubles);

    await settle(harness, (root) =>
      expect(root.querySelector('input[name="authorName"]')).not.toBeNull(),
    );
    const nameField = rootOf(harness).querySelector<HTMLInputElement>(
      'input[name="authorName"]',
    );
    if (!nameField) throw new Error('no author name field');
    nameField.value = 'Grace';
    nameField.dispatchEvent(new Event('input'));
    harness.detectChanges();
    buttonNamed(rootOf(harness), 'Save name')?.click();

    await settle(harness, (root) =>
      expect(root.querySelector('[role="alert"]')?.textContent).toContain(
        'The name could not be saved.',
      ),
    );
    expect(rootOf(harness).textContent).not.toContain('Saved.');
  });

  it('S7 a save in one section is sent while the other section waits; a second save in a waiting section is not sent and says so', async () => {
    const doubles = createShellTestDoubles();
    respondSettingsReads(doubles, SETUP_AUTH_EXAMPLES.tailscaleUnavailable);
    // The first preferences save waits until the test releases it; every other request answers at once.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const realPost = doubles.api.post.bind(doubles.api);
    let held = false;
    const post: typeof doubles.api.post = (path, body, schema) => {
      if (path !== PREFERENCES_ROUTE || held) {
        return realPost(path, body, schema);
      }
      held = true;
      return from(gate).pipe(switchMap(() => realPost(path, body, schema)));
    };
    doubles.api.post = post;
    const fill = (root: HTMLElement, selector: string, value: string) => {
      const field = root.querySelector<HTMLInputElement>(selector);
      if (!field) throw new Error(`no field ${selector}`);
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    const harness = await renderSettings(doubles);
    await settle(harness, (root) =>
      expect(root.querySelector('input[name="authorName"]')).not.toBeNull(),
    );

    fill(rootOf(harness), 'input[name="authorName"]', 'Grace');
    harness.detectChanges();
    buttonNamed(rootOf(harness), 'Save name')?.click();
    await settle(harness, (root) =>
      expect(root.textContent).toContain('Saving…'),
    );

    // The name request waits (it is recorded once released). A default save goes out now; it is not dropped.
    fill(rootOf(harness), 'input[name="defaultGenrePack"]', 'fiction');
    harness.detectChanges();
    buttonNamed(rootOf(harness), 'Save default')?.click();
    await settle(harness, () =>
      expect(postsTo(doubles, PREFERENCES_ROUTE)).toHaveLength(1),
    );
    expect(postsTo(doubles, PREFERENCES_ROUTE).map((r) => r.body)).toEqual([
      { defaultGenrePack: 'fiction' },
    ]);

    // A second name save while the first waits is not sent, and the section says why.
    fill(rootOf(harness), 'input[name="authorName"]', 'Grace Hopper');
    harness.detectChanges();
    buttonNamed(rootOf(harness), 'Save name')?.click();
    await settle(harness, (root) =>
      expect(root.textContent).toContain(
        'Still saving. Save again once this says Saved.',
      ),
    );
    expect(postsTo(doubles, PREFERENCES_ROUTE)).toHaveLength(1);

    // The first name answer arrives: the name is sent once, and the section stops saying it is still saving.
    release();
    await settle(harness, (root) =>
      expect(root.textContent).not.toContain('Still saving'),
    );
    expect(postsTo(doubles, PREFERENCES_ROUTE).map((r) => r.body)).toEqual([
      { defaultGenrePack: 'fiction' },
      { authorName: 'Grace' },
    ]);
  });

  it('S6 a failed sign-out says so on the page and does not leave it', async () => {
    const doubles = createShellTestDoubles();
    respondSettingsReads(doubles, SETUP_AUTH_EXAMPLES.tailscaleUnavailable);
    doubles.api.fail(
      'POST',
      SIGN_OUT_ROUTE,
      new ApiError(500, 'SETUP_INTERNAL', 'Sign-out was refused.'),
    );
    const harness = await renderSettings(doubles);
    const router = TestBed.inject(Router);

    buttonNamed(rootOf(harness), 'Sign out this browser')?.click();

    await settle(harness, (root) =>
      expect(root.querySelector('[role="alert"]')?.textContent).toContain(
        'Sign-out was refused.',
      ),
    );
    expect(router.url).toBe('/settings');
  });
});
