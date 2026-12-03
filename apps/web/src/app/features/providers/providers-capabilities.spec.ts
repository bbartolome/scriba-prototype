import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  PROVIDER_PRESETS,
  PROVIDERS_EXAMPLES,
  type ProviderConfig,
} from '@bbartolome/scriba-contracts/providers';
import { NEVER } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shell/api-error';
import { ACTIVE_PROJECT_PATH } from '../../shell/project-store-copies';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from '../../shell/testing/test-doubles';
import { ProvidersPage } from './providers-page';
import { ProvidersPanel } from './providers.routes';
import { installProvidersServer } from './providers-test-server';
import { TEXTS } from './providers-texts';
import { SECURE_CONTEXT } from './secure-context';

// The capabilities of the AI models screen that had no test before SHL-27, each reached through the
// rendered panel (or page) with the Shell's fake API client. The inventory in
// units/SHL-27-guided-ai-models.md names this spec for its rows I3, I5, I6, I7, I11, I16, I18 and I21.

afterEach(() => {
  vi.restoreAllMocks();
});

@Component({ imports: [ProvidersPanel], template: '<app-providers-panel />' })
class PanelHost {}

const OLLAMA: ProviderConfig = PROVIDERS_EXAMPLES.ollamaProvider;
const OLLAMA_READ = PROVIDERS_EXAMPLES.ollamaRead;
const OPENROUTER_READ = PROVIDERS_EXAMPLES.openRouterRead;
const OLLAMA_DEFAULT = PROVIDERS_EXAMPLES.modelChoice;

function root(fixture: ComponentFixture<unknown>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function render(
  doubles: ShellTestDoubles,
  secure = true,
): Promise<ComponentFixture<PanelHost>> {
  await TestBed.configureTestingModule({
    imports: [PanelHost],
    providers: [
      ...doubles.providers,
      { provide: SECURE_CONTEXT, useValue: secure },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(PanelHost);
  await settle(fixture);
  return fixture;
}

function buttonIn(scope: ParentNode, text: string): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent.trim() === text,
  );
  if (!found) throw new Error(`No button "${text}".`);
  return found;
}

async function click(
  fixture: ComponentFixture<unknown>,
  element: HTMLElement,
): Promise<void> {
  element.click();
  await settle(fixture);
}

async function setValue(
  fixture: ComponentFixture<unknown>,
  element: HTMLInputElement | HTMLSelectElement,
  value: string,
): Promise<void> {
  element.value = value;
  element.dispatchEvent(
    new Event(element instanceof HTMLSelectElement ? 'change' : 'input'),
  );
  await settle(fixture);
}

function formOf(fixture: ComponentFixture<unknown>): HTMLFormElement {
  const form =
    root(fixture).querySelector<HTMLFormElement>('form.provider-form');
  if (!form) throw new Error('No provider form is open.');
  return form;
}

function control(
  fixture: ComponentFixture<unknown>,
  name: string,
): HTMLInputElement | HTMLSelectElement {
  const element = formOf(fixture).querySelector<
    HTMLInputElement | HTMLSelectElement
  >(`[name="${name}"]`);
  if (!element) throw new Error(`No form control "${name}".`);
  return element;
}

function rowOf(
  fixture: ComponentFixture<unknown>,
  id: string,
): HTMLElement | undefined {
  return [
    ...root(fixture).querySelectorAll<HTMLElement>(
      'ul[aria-label="Providers"] > li',
    ),
  ].find(
    (item) => item.querySelector('.provider-id')?.textContent.trim() === id,
  );
}

function row(fixture: ComponentFixture<unknown>, id: string): HTMLElement {
  const found = rowOf(fixture, id);
  if (!found) throw new Error(`No row for ${id}.`);
  return found;
}

function requestsTo(
  doubles: ShellTestDoubles,
  method: 'GET' | 'POST',
  path: string,
): { method: string; path: string; body?: unknown }[] {
  return doubles.api.requests.filter(
    (request) => request.method === method && request.path === path,
  );
}

function alertTexts(fixture: ComponentFixture<unknown>): string[] {
  return [...root(fixture).querySelectorAll('[role="alert"]')].map((element) =>
    element.textContent.trim(),
  );
}

describe('AI models capabilities', () => {
  it('I3 the list says it is loading while its read is in flight, and claims no rows', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    // The list read never answers.
    const answer = doubles.api.get.bind(doubles.api);
    vi.spyOn(doubles.api, 'get').mockImplementation((path, schema, params) =>
      path === '/api/providers' ? NEVER : answer(path, schema, params),
    );
    const fixture = await render(doubles);

    expect(root(fixture).textContent).toContain(TEXTS.loading);
    expect(
      root(fixture).querySelector('ul[aria-label="Providers"]'),
    ).toBeNull();
    expect(alertTexts(fixture)).toEqual([]);
  });

  it('I3 a failed list read says why, and Try again reads the list again', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    doubles.api.fail(
      'GET',
      '/api/providers',
      new ApiError(503, 'PLATFORM_UNAVAILABLE', 'The list is not available.'),
    );
    const fixture = await render(doubles);
    expect(alertTexts(fixture)).toEqual(['The list is not available.']);
    expect(root(fixture).textContent).not.toContain(TEXTS.loading);

    doubles.api.respond('GET', '/api/providers', { providers: [OLLAMA_READ] });
    await click(fixture, buttonIn(root(fixture), TEXTS.tryAgain));
    expect(row(fixture, 'ollama')).toBeDefined();
    expect(alertTexts(fixture)).toEqual([]);
  });

  it('I5 an app default read failure says why, with Try again that reads it again', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ, OPENROUTER_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    doubles.api.fail(
      'GET',
      '/api/providers/app-default',
      new ApiError(
        500,
        'PLATFORM_INTERNAL',
        'The app default is not available.',
      ),
    );
    const fixture = await render(doubles);

    expect(alertTexts(fixture)).toEqual(['The app default is not available.']);
    expect(root(fixture).querySelector('select[name="appDefault"]')).toBeNull();

    doubles.api.respond('GET', '/api/providers/app-default', {
      appDefault: OLLAMA_DEFAULT,
    });
    await click(fixture, buttonIn(root(fixture), TEXTS.tryAgain));
    const select = root(fixture).querySelector<HTMLSelectElement>(
      'select[name="appDefault"]',
    );
    expect(select?.value).toBe('ollama');
    expect(alertTexts(fixture)).toEqual([]);
  });

  it('I6 a presets read failure shows in the add flow with Try again, and Try again shows the cards', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    doubles.api.fail(
      'GET',
      '/api/providers/presets',
      new ApiError(500, 'PLATFORM_INTERNAL', 'The presets are not available.'),
    );
    const fixture = await render(doubles);
    await click(fixture, buttonIn(root(fixture), TEXTS.addButton));

    const flow = root(fixture).querySelector<HTMLElement>('app-guided-add');
    if (!flow) throw new Error('The flow is not open.');
    expect(flow.querySelector('[role="alert"]')?.textContent.trim()).toBe(
      'The presets are not available.',
    );
    // Only "Another server" is offered while the presets are missing.
    expect(
      [...flow.querySelectorAll<HTMLInputElement>('input[type="radio"]')].map(
        (radio) => radio.value,
      ),
    ).toEqual(['another']);

    doubles.api.respond('GET', '/api/providers/presets', {
      presets: PROVIDER_PRESETS,
    });
    await click(fixture, buttonIn(flow, TEXTS.tryAgain));
    expect(flow.querySelectorAll('input[type="radio"]')).toHaveLength(
      PROVIDER_PRESETS.length + 1,
    );
  });

  it('I7 each preset fills its own address, and a preset that needs a key says so at step 2', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    const fixture = await render(doubles);

    for (const preset of PROVIDER_PRESETS) {
      await click(fixture, buttonIn(root(fixture), TEXTS.addButton));
      const flow = root(fixture).querySelector<HTMLElement>('app-guided-add');
      if (!flow) throw new Error('The flow is not open.');
      const radio = [
        ...flow.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
      ].find((element) => element.value === preset.id);
      if (!radio) throw new Error(`No card "${preset.id}".`);
      await click(fixture, radio);
      await click(fixture, buttonIn(flow, TEXTS.next));

      const address = flow.querySelector<HTMLInputElement>('[name="baseURL"]');
      expect(address?.value).toBe(preset.baseURL);
      await click(fixture, buttonIn(flow, TEXTS.next));
      if (preset.keyRequired) {
        // The key is required: step 2 stays and says so.
        expect(flow.textContent).toContain(TEXTS.keyRequired);
        expect(flow.querySelector('input[name="model"]')).toBeNull();
      } else {
        // No key: step 2 goes on to the model step.
        expect(flow.querySelector('input[name="model"]')).not.toBeNull();
      }
      await click(fixture, buttonIn(flow, TEXTS.close));
    }
  });

  it('I11 each validation message shows in the edit form, and the advanced group opens for an invalid field', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    const fixture = await render(doubles);
    await click(fixture, buttonIn(row(fixture, 'ollama'), 'Edit'));

    const details = formOf(fixture).querySelector('details');
    expect(details?.open).toBe(false);

    await setValue(fixture, control(fixture, 'baseURL'), 'nope');
    expect(formOf(fixture).textContent).toContain(TEXTS.urlInvalid);
    await setValue(fixture, control(fixture, 'baseURL'), OLLAMA.baseURL);

    await setValue(fixture, control(fixture, 'temperature'), '');
    expect(formOf(fixture).textContent).toContain(TEXTS.numberInvalid);
    expect(details?.open).toBe(true);
    await setValue(fixture, control(fixture, 'temperature'), '0.7');

    await setValue(fixture, control(fixture, 'maxTokens'), '0');
    expect(formOf(fixture).textContent).toContain(TEXTS.wholeAtLeastOne);
    await setValue(fixture, control(fixture, 'maxTokens'), '4096');

    await setValue(fixture, control(fixture, 'retries'), '-1');
    expect(formOf(fixture).textContent).toContain(TEXTS.wholeAtLeastZero);
    await setValue(fixture, control(fixture, 'retries'), '2');

    expect(formOf(fixture).textContent).not.toContain(TEXTS.numberInvalid);
    expect(buttonIn(formOf(fixture), 'Save').disabled).toBe(false);
  });

  it('I16 a passed connection test shows its line and the latency', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    doubles.api.respond('POST', '/api/providers/test', {
      ok: true,
      stage: 'chat',
      latencyMs: 42,
      modelCount: 3,
    });
    const fixture = await render(doubles);
    await click(fixture, buttonIn(row(fixture, 'ollama'), 'Edit'));
    await click(fixture, buttonIn(formOf(fixture), TEXTS.testConnection));

    expect(formOf(fixture).textContent).toContain(TEXTS.testPassed);
    expect(formOf(fixture).textContent).toContain('Latency 42 ms');
    expect(requestsTo(doubles, 'POST', '/api/providers/test')).toEqual([
      {
        method: 'POST',
        path: '/api/providers/test',
        body: { providerId: 'ollama' },
      },
    ]);
  });

  it('I18 Cancel keeps the provider, and another delete failure shows the server message', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ, OPENROUTER_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    const fixture = await render(doubles);

    await click(fixture, buttonIn(row(fixture, 'openrouter'), 'Delete'));
    expect(root(fixture).textContent).toContain(
      TEXTS.deletePrompt('openrouter'),
    );
    await click(fixture, buttonIn(root(fixture), TEXTS.cancel));
    expect(root(fixture).textContent).not.toContain(
      TEXTS.deletePrompt('openrouter'),
    );
    expect(
      requestsTo(doubles, 'POST', '/api/providers/openrouter/delete'),
    ).toEqual([]);
    expect(row(fixture, 'openrouter')).toBeDefined();

    doubles.api.fail(
      'POST',
      '/api/providers/openrouter/delete',
      new ApiError(
        500,
        'PLATFORM_INTERNAL',
        'The provider could not be deleted.',
      ),
    );
    await click(fixture, buttonIn(row(fixture, 'openrouter'), 'Delete'));
    await click(fixture, buttonIn(root(fixture), TEXTS.confirmDelete));
    expect(alertTexts(fixture)).toEqual(['The provider could not be deleted.']);
    expect(row(fixture, 'openrouter')).toBeDefined();
  });

  it('I21 a failed read of the active book shows its message in the project section', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    doubles.api.fail(
      'GET',
      ACTIVE_PROJECT_PATH,
      new ApiError(
        500,
        'PLATFORM_INTERNAL',
        'The active book could not be read.',
      ),
    );
    await TestBed.configureTestingModule({
      imports: [ProvidersPage],
      providers: doubles.providers,
    }).compileComponents();
    const fixture = TestBed.createComponent(ProvidersPage);
    await settle(fixture);

    expect(root(fixture).textContent).toContain(TEXTS.projectHeading);
    expect(alertTexts(fixture)).toContain('The active book could not be read.');
  });

  it('the edit form shows the not-encrypted note next to the key field on an insecure page', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OPENROUTER_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    const fixture = await render(doubles, false);
    await click(fixture, buttonIn(row(fixture, 'openrouter'), 'Edit'));
    await click(fixture, buttonIn(root(fixture), TEXTS.replace));

    const note = [
      ...formOf(fixture).querySelectorAll<HTMLElement>('p.note'),
    ].find((element) => element.textContent.trim() === TEXTS.keyNotSecure);
    expect(note).toBeDefined();
    const key = control(fixture, 'key') as HTMLInputElement;
    expect(key.getAttribute('aria-describedby')?.split(' ')).toContain(
      note?.id,
    );
  });

  it('I13 an edit-form key save that fails keeps the saved settings, says the key was not saved, and clears the typed key', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [OLLAMA_READ, OPENROUTER_READ],
      presets: PROVIDER_PRESETS,
      appDefault: OLLAMA_DEFAULT,
    });
    const fixture = await render(doubles);
    await click(fixture, buttonIn(row(fixture, 'openrouter'), 'Edit'));
    await click(fixture, buttonIn(root(fixture), TEXTS.replace));
    await setValue(fixture, control(fixture, 'key'), 'sk-or-v1-edit-wxyz');

    doubles.api.respond(
      'POST',
      '/api/providers/openrouter/update',
      OPENROUTER_READ,
    );
    doubles.api.fail(
      'POST',
      '/api/providers/key/set',
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    await click(fixture, buttonIn(formOf(fixture), 'Save'));

    // The update went through; the key did not; the form says so and does not claim "Saved.".
    expect(alertTexts(fixture)).toEqual([TEXTS.keySaveFailed]);
    expect(
      requestsTo(doubles, 'POST', '/api/providers/openrouter/update'),
    ).toHaveLength(1);
    expect(formOf(fixture).textContent).not.toContain(TEXTS.saved);
    // The key step ended, so the Replace input closes, and the typed key is on no page element.
    expect(formOf(fixture).querySelector('input[name="key"]')).toBeNull();
    expect(root(fixture).textContent).not.toContain('sk-or-v1-edit-wxyz');
  });
});
