import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PROVIDERS_EXAMPLES } from '@bbartolome/scriba-contracts/providers';
import { NEVER } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shell/api-error';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from '../../shell/testing/test-doubles';
import { AssistantStatus } from './assistant-status';
import { EFFECTIVE_MODEL_PATH } from './providers-copies';
import { ProvidersStore } from './providers-store';
import { installProvidersServer, readView } from './providers-test-server';
import { TEXTS } from './providers-texts';

// The status banner (SHL-27 decisions: the status banner), rendered alone in a host with the Shell's
// fake API client. The store is provided at the root, so a test can write through it and see the
// banner read again. The banner's words are asserted as the literal copy.

afterEach(() => {
  vi.restoreAllMocks();
});

@Component({
  imports: [AssistantStatus],
  template:
    '<app-assistant-status (addRequested)="adds.update((count) => count + 1)" />',
})
class StatusHost {
  readonly adds = signal(0);
}

const OLLAMA_READ = PROVIDERS_EXAMPLES.ollamaRead;
const OLLAMA_NAMED = {
  ...readView(PROVIDERS_EXAMPLES.ollamaProvider),
  model: 'llama3.1',
};

/** The reply of the effective-model read when the app default names a model. */
const EFFECTIVE_NAMED = {
  choice: { providerId: 'ollama', model: 'llama3.1' },
  source: 'app',
  contextSize: OLLAMA_READ.contextSize,
};

/** The reply of the effective-model read when the provider's first listed model is used. */
const EFFECTIVE_AUTO = {
  choice: { providerId: 'ollama', model: 'gemma3' },
  source: 'auto',
  contextSize: OLLAMA_READ.contextSize,
};

function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  return fixture.whenStable().then(() => fixture.detectChanges());
}

async function render(
  doubles: ShellTestDoubles,
): Promise<ComponentFixture<StatusHost>> {
  await TestBed.configureTestingModule({
    imports: [StatusHost],
    providers: [...doubles.providers, ProvidersStore],
  }).compileComponents();
  const fixture = TestBed.createComponent(StatusHost);
  await settle(fixture);
  return fixture;
}

function bannerOf(fixture: ComponentFixture<unknown>): HTMLElement {
  const banner = (
    fixture.nativeElement as HTMLElement
  ).querySelector<HTMLElement>('section.banner');
  if (!banner) throw new Error('No status banner.');
  return banner;
}

function hasClass(fixture: ComponentFixture<unknown>, name: string): boolean {
  return bannerOf(fixture).classList.contains(name);
}

function titleOf(fixture: ComponentFixture<unknown>): string {
  return bannerOf(fixture).querySelector('.title')?.textContent.trim() ?? '';
}

function detailOf(fixture: ComponentFixture<unknown>): string | undefined {
  return bannerOf(fixture).querySelector('.detail')?.textContent.trim();
}

function buttonIn(
  fixture: ComponentFixture<unknown>,
  text: string,
): HTMLButtonElement | undefined {
  return [
    ...bannerOf(fixture).querySelectorAll<HTMLButtonElement>('button'),
  ].find((button) => button.textContent.trim() === text);
}

async function press(
  fixture: ComponentFixture<unknown>,
  text: string,
): Promise<void> {
  const button = buttonIn(fixture, text);
  if (!button) throw new Error(`No button "${text}".`);
  button.click();
  await settle(fixture);
}

function readsOf(
  doubles: ShellTestDoubles,
  path: string,
): { method: string; path: string }[] {
  return doubles.api.requests.filter(
    (request) => request.method === 'GET' && request.path === path,
  );
}

describe('status banner', () => {
  it('connected through the effective model when the provider chose the model by listing, with no listing call', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: [],
      appDefault: { providerId: 'ollama', model: '' },
      models: { ollama: ['gemma3', 'llama3.1'] },
    });
    doubles.api.respond('GET', EFFECTIVE_MODEL_PATH, EFFECTIVE_AUTO);
    const fixture = await render(doubles);

    expect(titleOf(fixture)).toBe(TEXTS.statusConnected);
    expect(detailOf(fixture)).toBe(
      TEXTS.statusConnectedDetail('ollama', 'gemma3'),
    );
    expect(hasClass(fixture, 'ok')).toBe(true);
    expect(buttonIn(fixture, TEXTS.addButton)).toBeUndefined();
    // Automatic needs no call to the provider from the banner: the effective model already listed it.
    expect(readsOf(doubles, '/api/providers/ollama/models')).toHaveLength(0);
    expect(readsOf(doubles, EFFECTIVE_MODEL_PATH)).toHaveLength(1);
  });

  it('connected only after a listing succeeds when the app default names a model', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_NAMED],
      presets: [],
      appDefault: { providerId: 'ollama', model: 'llama3.1' },
      models: { ollama: ['llama3.1'] },
    });
    doubles.api.respond('GET', EFFECTIVE_MODEL_PATH, EFFECTIVE_NAMED);
    const fixture = await render(doubles);

    expect(titleOf(fixture)).toBe(TEXTS.statusConnected);
    expect(detailOf(fixture)).toBe(
      TEXTS.statusConnectedDetail('ollama', 'llama3.1'),
    );
    // An explicit model answers without a call, so the banner lists the provider to test it.
    expect(readsOf(doubles, '/api/providers/ollama/models')).toHaveLength(1);
  });

  it('not connected, with the add action, when no app default is set', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: [],
      appDefault: null,
    });
    const fixture = await render(doubles);

    expect(titleOf(fixture)).toBe(TEXTS.statusNotConnected);
    expect(detailOf(fixture)).toBe(TEXTS.statusNoDefault);
    expect(hasClass(fixture, 'bad')).toBe(true);
    expect(buttonIn(fixture, TEXTS.checkAgain)).toBeDefined();

    await press(fixture, TEXTS.addButton);
    expect(fixture.componentInstance.adds()).toBe(1);
  });

  const SETUP_CODES: [string, number, string, string][] = [
    [
      'PROVIDER_UNREACHABLE',
      502,
      'Could not reach the provider.',
      TEXTS.statusUnreachable,
    ],
    [
      'PROVIDER_UNAUTHORIZED',
      401,
      'The provider rejected the key.',
      TEXTS.statusUnauthorized,
    ],
    [
      'PROVIDER_MODEL_NOT_FOUND',
      404,
      'The provider does not know this model.',
      TEXTS.statusModelNotFound,
    ],
  ];

  it.each(SETUP_CODES)(
    '%s is not connected, with its next action, and no add action',
    async (code, status, message, next) => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_NAMED],
        presets: [],
        appDefault: { providerId: 'ollama', model: 'llama3.1' },
      });
      doubles.api.respond('GET', EFFECTIVE_MODEL_PATH, EFFECTIVE_NAMED);
      doubles.api.fail(
        'GET',
        '/api/providers/ollama/models',
        new ApiError(status, code, message),
      );
      const fixture = await render(doubles);

      expect(titleOf(fixture)).toBe(TEXTS.statusNotConnected);
      expect(detailOf(fixture)).toBe(next);
      expect(buttonIn(fixture, TEXTS.addButton)).toBeUndefined();
    },
  );

  it('a failure that is not a setup answer claims nothing: neither connected nor not connected', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_NAMED],
      presets: [],
      appDefault: { providerId: 'ollama', model: 'llama3.1' },
    });
    doubles.api.fail(
      'GET',
      EFFECTIVE_MODEL_PATH,
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    const fixture = await render(doubles);

    expect(titleOf(fixture)).toBe(TEXTS.statusUnknown);
    expect(detailOf(fixture)).toBe(TEXTS.statusUnknownDetail);
    expect(hasClass(fixture, 'ok')).toBe(false);
    expect(hasClass(fixture, 'bad')).toBe(false);
    expect(bannerOf(fixture).textContent).not.toContain(
      TEXTS.statusNotConnected,
    );
    expect(buttonIn(fixture, TEXTS.addButton)).toBeUndefined();
  });

  it('while the check is in flight the banner says Checking and claims nothing', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_NAMED],
      presets: [],
      appDefault: { providerId: 'ollama', model: 'llama3.1' },
    });
    const answer = doubles.api.get.bind(doubles.api);
    vi.spyOn(doubles.api, 'get').mockImplementation((path, schema, params) =>
      path === EFFECTIVE_MODEL_PATH ? NEVER : answer(path, schema, params),
    );
    const fixture = await render(doubles);

    expect(titleOf(fixture)).toBe(TEXTS.statusChecking);
    expect(detailOf(fixture)).toBeUndefined();
    expect(bannerOf(fixture).getAttribute('aria-busy')).toBe('true');
    expect(hasClass(fixture, 'ok')).toBe(false);
    expect(hasClass(fixture, 'bad')).toBe(false);
    expect(buttonIn(fixture, TEXTS.checkAgain)?.disabled).toBe(true);
  });

  it('Check again reads the banner once more and shows the new answer', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_NAMED],
      presets: [],
      appDefault: null,
    });
    const fixture = await render(doubles);
    expect(titleOf(fixture)).toBe(TEXTS.statusNotConnected);

    doubles.api.respond('GET', EFFECTIVE_MODEL_PATH, EFFECTIVE_NAMED);
    doubles.api.respond('GET', '/api/providers/ollama/models', {
      models: ['llama3.1'],
    });
    await press(fixture, TEXTS.checkAgain);

    expect(titleOf(fixture)).toBe(TEXTS.statusConnected);
    expect(readsOf(doubles, EFFECTIVE_MODEL_PATH)).toHaveLength(2);
  });

  it('each write through the store reads the banner again', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_NAMED],
      presets: [],
      appDefault: null,
    });
    const fixture = await render(doubles);
    expect(titleOf(fixture)).toBe(TEXTS.statusNotConnected);

    doubles.api.respond('POST', '/api/providers/app-default', {
      appDefault: { providerId: 'ollama', model: 'llama3.1' },
    });
    doubles.api.respond('GET', EFFECTIVE_MODEL_PATH, EFFECTIVE_NAMED);
    doubles.api.respond('GET', '/api/providers/ollama/models', {
      models: ['llama3.1'],
    });
    TestBed.inject(ProvidersStore)
      .setAppDefault({ providerId: 'ollama', model: 'llama3.1' })
      .subscribe();
    await settle(fixture);

    expect(titleOf(fixture)).toBe(TEXTS.statusConnected);
    expect(readsOf(doubles, EFFECTIVE_MODEL_PATH)).toHaveLength(2);
  });
});
