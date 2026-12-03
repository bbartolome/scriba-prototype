import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  PROVIDER_DEFAULTS,
  PROVIDER_PRESETS,
  PROVIDERS_EXAMPLES,
  type ProviderConfig,
} from '@bbartolome/scriba-contracts/providers';
import { NEVER } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shell/api-error';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from '../../shell/testing/test-doubles';
import { ProvidersPanel } from './providers.routes';
import {
  installProvidersServer,
  readView,
  serveModels,
} from './providers-test-server';

// The panel in a host page, against the Shell's fake API client. Every test registers each reply
// it needs before the action that sends the request. Adding a provider goes through the guided
// flow (SHL-27): "Add an AI", a card in step 1, then steps 2 and 3. The status banner reads the
// effective model after each write, so the request checks below count the writes and the reads of
// the provider under test, and never the banner's own reads.

@Component({ imports: [ProvidersPanel], template: '<app-providers-panel />' })
class PanelHost {}

const MASK = '••••';
const OPENROUTER_KEY = 'sk-or-v1-secret-abcd';
const OLLAMA: ProviderConfig = PROVIDERS_EXAMPLES.ollamaProvider;
const OLLAMA_READ = PROVIDERS_EXAMPLES.ollamaRead;
const OPENROUTER: ProviderConfig = PROVIDERS_EXAMPLES.openRouterProvider;
const OPENROUTER_READ = PROVIDERS_EXAMPLES.openRouterRead;
const OLLAMA_DEFAULT = PROVIDERS_EXAMPLES.modelChoice;
const CONTEXT_HINT =
  'How much chat Scriba keeps for the AI, in tokens (an estimate). Scriba trims older chat to fit. The number is not sent to the AI.';
const TIMEOUT_HINT =
  'Milliseconds Scriba waits for the provider to answer, and between parts of an answer. 0 means 300000 (5 minutes), not no limit. Any other number is used as it is.';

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
): Promise<ComponentFixture<PanelHost>> {
  await TestBed.configureTestingModule({
    imports: [PanelHost],
    providers: doubles.providers,
  }).compileComponents();
  return mount();
}

/** Creates a new panel host (a new store and a new load). */
async function mount(): Promise<ComponentFixture<PanelHost>> {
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

/** Sets a value and fires the event the control listens to: `input`, or `change` for a select. */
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

/** The guided add flow, while it is open. */
function flowOf(fixture: ComponentFixture<unknown>): HTMLElement {
  const flow = root(fixture).querySelector<HTMLElement>('app-guided-add');
  if (!flow) throw new Error('The add flow is not open.');
  return flow;
}

/** The control with this name in a scope: a text or number input, a password input, or a select. */
function controlIn(
  scope: ParentNode,
  name: string,
): HTMLInputElement | HTMLSelectElement {
  const element = scope.querySelector<HTMLInputElement | HTMLSelectElement>(
    `[name="${name}"]`,
  );
  if (!element) throw new Error(`No form control "${name}".`);
  return element;
}

/** The control with this name in the open edit form. */
function control(
  fixture: ComponentFixture<unknown>,
  name: string,
): HTMLInputElement | HTMLSelectElement {
  return controlIn(formOf(fixture), name);
}

/** The radio of one card in step 1 of the guided flow. Angular binds the value as a property. */
function cardOf(
  fixture: ComponentFixture<unknown>,
  id: string,
): HTMLInputElement {
  const radio = [
    ...flowOf(fixture).querySelectorAll<HTMLInputElement>(
      'input[type="radio"]',
    ),
  ].find((element) => element.value === id);
  if (!radio) throw new Error(`No card "${id}".`);
  return radio;
}

/** The app default select, which sits outside the provider form. */
function appDefaultSelect(
  fixture: ComponentFixture<unknown>,
): HTMLSelectElement {
  const select = root(fixture).querySelector<HTMLSelectElement>(
    'select[name="appDefault"]',
  );
  if (!select) throw new Error('No app default select.');
  return select;
}

/** The row of a provider: the `li` of the Providers list whose id element reads `id`. */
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

function editRow(
  fixture: ComponentFixture<unknown>,
  id: string,
): Promise<void> {
  return click(fixture, buttonIn(row(fixture, id), 'Edit'));
}

function formHeading(fixture: ComponentFixture<unknown>): string {
  return formOf(fixture).querySelector('h3')?.textContent.trim() ?? '';
}

function alertTexts(fixture: ComponentFixture<unknown>): string[] {
  return [...root(fixture).querySelectorAll('[role="alert"]')].map((element) =>
    element.textContent.trim(),
  );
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

/** Every POST the page made, in order. */
function writesOf(
  doubles: ShellTestDoubles,
  from = 0,
): { path: string; body?: unknown }[] {
  return doubles.api.requests
    .slice(from)
    .filter((request) => request.method === 'POST')
    .map((request) => ({ path: request.path, body: request.body }));
}

function storageText(): string {
  return [
    ...Object.keys(localStorage),
    ...Object.values(localStorage),
    ...Object.keys(sessionStorage),
    ...Object.values(sessionStorage),
  ].join('\n');
}

/**
 * The four key checks of C1 (d): no element's text, no input or textarea value, no browser storage
 * entry and not the URL holds the key. Called after Save, while Replace shows, and after the reload.
 */
function expectNoKeyInPage(fixture: ComponentFixture<unknown>): void {
  const page = root(fixture);
  expect(page.textContent).not.toContain(OPENROUTER_KEY);
  for (const element of page.querySelectorAll('input, textarea')) {
    expect((element as HTMLInputElement).value).not.toContain(OPENROUTER_KEY);
  }
  expect(storageText()).not.toContain(OPENROUTER_KEY);
  expect(location.href).not.toContain(OPENROUTER_KEY);
}

/** Opens the guided flow, picks a card, and goes on to step 2. */
async function startFlowWith(
  fixture: ComponentFixture<unknown>,
  cardId: string,
): Promise<void> {
  await click(fixture, buttonIn(root(fixture), 'Add an AI'));
  await click(fixture, cardOf(fixture, cardId));
  await click(fixture, buttonIn(flowOf(fixture), 'Next step'));
}

describe('providers panel', () => {
  describe('C1 add from a preset with a key', () => {
    it('C1 adding OpenRouter through the guided flow with a key shows it masked, and a reload never shows the key', async () => {
      const doubles = createShellTestDoubles();
      const served = installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);

      // (a) Step 1 to 2: the card fills the address; the key is a password input.
      await startFlowWith(fixture, 'openrouter');
      expect(
        (controlIn(flowOf(fixture), 'baseURL') as HTMLInputElement).value,
      ).toBe('https://openrouter.ai/api/v1');
      expect((controlIn(flowOf(fixture), 'key') as HTMLInputElement).type).toBe(
        'password',
      );

      // Type the key, go on to step 3, and save and use this.
      const created = readView(OPENROUTER);
      const keyed = readView(OPENROUTER, OPENROUTER_KEY);
      doubles.api.respond('POST', '/api/providers', created);
      doubles.api.respond('POST', '/api/providers/key/set', keyed);
      doubles.api.respond('POST', '/api/providers/app-default', {
        appDefault: { providerId: 'openrouter', model: '' },
      });
      served.push(created, keyed);
      await setValue(
        fixture,
        controlIn(flowOf(fixture), 'key'),
        OPENROUTER_KEY,
      );
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));
      await click(fixture, buttonIn(flowOf(fixture), 'Save and use this'));

      // (b) After the save: the flow is closed, the masked key shows, and the page holds no key.
      expectNoKeyInPage(fixture);
      expect(root(fixture).querySelector('app-guided-add')).toBeNull();
      expect(row(fixture, 'openrouter').textContent).toContain('Key set');
      expect(row(fixture, 'openrouter').textContent).toContain(`${MASK}abcd`);
      expect(row(fixture, 'openrouter').textContent).toContain('Default');

      // (c) The writes, in order: the create, the key, then the app default.
      expect(writesOf(doubles)).toEqual([
        {
          path: '/api/providers',
          body: {
            presetId: 'openrouter',
            kind: 'openai-compatible',
            baseURL: 'https://openrouter.ai/api/v1',
            model: '',
            temperature: 0.7,
            contextSize: 64000,
            maxTokens: 4096,
            timeout: 120000,
            retries: 2,
          },
        },
        {
          path: '/api/providers/key/set',
          body: { providerId: 'openrouter', key: OPENROUTER_KEY },
        },
        {
          path: '/api/providers/app-default',
          body: { providerId: 'openrouter', model: '' },
        },
      ]);

      // Replace on the saved row: the input shows and holds no key. A second press hides it.
      served.push(serveModels(doubles.api, 'openrouter', []));
      await editRow(fixture, 'openrouter');
      expect(formHeading(fixture)).toBe('Edit openrouter');
      await click(fixture, buttonIn(root(fixture), 'Replace'));
      expect(control(fixture, 'key').value).toBe('');
      expectNoKeyInPage(fixture);
      await click(fixture, buttonIn(root(fixture), 'Replace'));
      await click(fixture, buttonIn(formOf(fixture), 'Close'));
      expect(writesOf(doubles)).toHaveLength(3);

      // Reload: the list is read again, and the page holds no key.
      fixture.destroy();
      const listed = { providers: [OLLAMA_READ, keyed] };
      doubles.api.respond('GET', '/api/providers', listed);
      served.push(listed);
      const reloaded = await mount();

      // (d) Nothing the page or the browser holds has the key.
      expectNoKeyInPage(reloaded);

      // (e) The row shows the key state with no form open, and the list was read twice.
      expect(row(reloaded, 'openrouter').textContent).toContain('Key set');
      expect(row(reloaded, 'openrouter').textContent).toContain(`${MASK}abcd`);
      expect(requestsTo(doubles, 'GET', '/api/providers')).toHaveLength(2);

      // (f) The key was sent once, and no body the test served holds it.
      expect(
        JSON.stringify(doubles.api.requests).split(OPENROUTER_KEY),
      ).toHaveLength(2);
      expect(JSON.stringify(served)).not.toContain(OPENROUTER_KEY);
    });
  });

  describe('C2 model picker', () => {
    it('C2a lists the models in a dropdown, and Automatic is explained', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [readView({ ...OLLAMA, model: 'llama3.1' })],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
        models: { ollama: ['gemma3', 'llama3.1', 'qwen2.5'] },
      });
      const fixture = await render(doubles);
      await editRow(fixture, 'ollama');

      const select = control(fixture, 'model') as HTMLSelectElement;
      expect(select.tagName).toBe('SELECT');
      expect(Array.from(select.options, (option) => option.value)).toEqual([
        '',
        'gemma3',
        'llama3.1',
        'qwen2.5',
      ]);
      expect(select.value).toBe('llama3.1');
      // Automatic takes the provider's own first model, which the sorted list does not show first (C2c).
      expect(select.options[0]?.textContent.trim()).toBe(
        'Automatic (the model the provider lists first)',
      );
      expect(formOf(fixture).textContent).toContain(
        'The list is sorted by name. Automatic uses the first model the provider lists, which may not be the first one here.',
      );
      expect(formOf(fixture).querySelector('input[name="model"]')).toBeNull();
      // The list loaded, so the form shows no explanation of a free-text model.
      for (const explanation of [
        'Save the provider to load its model list. Until then, type the model name.',
        'The provider listed no models. Type the model name instead.',
        'The model list could not be loaded. Type the model name instead.',
      ]) {
        expect(formOf(fixture).textContent).not.toContain(explanation);
      }

      doubles.api.respond(
        'POST',
        '/api/providers/ollama/update',
        readView({ ...OLLAMA, model: 'qwen2.5' }),
      );
      await setValue(fixture, select, 'qwen2.5');
      await click(fixture, buttonIn(formOf(fixture), 'Save'));

      const update = requestsTo(
        doubles,
        'POST',
        '/api/providers/ollama/update',
      );
      expect(update).toHaveLength(1);
      expect(update[0]?.body).toMatchObject({ model: 'qwen2.5' });
      // The form reads the list again after the update.
      const updateAt = doubles.api.requests.findIndex(
        (request) => request.path === '/api/providers/ollama/update',
      );
      expect(
        doubles.api.requests
          .slice(updateAt + 1)
          .some(
            (request) =>
              request.method === 'GET' &&
              request.path === '/api/providers/ollama/models',
          ),
      ).toBe(true);
    });

    it('C2b a failed list switches to free text with an explanation', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [readView({ ...OLLAMA, model: 'llama3.1' })],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      doubles.api.fail(
        'GET',
        '/api/providers/ollama/models',
        new ApiError(
          502,
          'PROVIDER_UNREACHABLE',
          'Could not reach the provider.',
        ),
      );
      const fixture = await render(doubles);
      doubles.api.respond(
        'POST',
        '/api/providers/ollama/update',
        readView({ ...OLLAMA, model: 'my-model' }),
      );
      await editRow(fixture, 'ollama');

      expect(formOf(fixture).querySelector('select')).toBeNull();
      expect((control(fixture, 'model') as HTMLInputElement).value).toBe(
        'llama3.1',
      );
      expect(root(fixture).textContent).toContain(
        'The model list could not be loaded. Type the model name instead.',
      );
      expect(root(fixture).textContent).toContain(
        'Could not reach the provider.',
      );

      await setValue(fixture, control(fixture, 'model'), 'my-model');
      await click(fixture, buttonIn(formOf(fixture), 'Save'));

      const update = requestsTo(
        doubles,
        'POST',
        '/api/providers/ollama/update',
      );
      expect(update[0]?.body).toMatchObject({ model: 'my-model' });
    });
  });

  describe('C3 delete refusal', () => {
    it('C3 deleting the app-default provider shows the refusal', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [readView(OLLAMA), readView(OPENROUTER)],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);
      doubles.api.fail(
        'POST',
        '/api/providers/ollama/delete',
        new ApiError(
          409,
          'PROVIDER_DEFAULT_IN_USE',
          'Provider "ollama" is the app default. Set another app default before you delete it.',
        ),
      );

      await click(fixture, buttonIn(row(fixture, 'ollama'), 'Delete'));
      await click(fixture, buttonIn(root(fixture), 'Confirm delete'));

      expect(
        requestsTo(doubles, 'POST', '/api/providers/ollama/delete'),
      ).toHaveLength(1);
      expect(alertTexts(fixture)).toEqual(['Pick another default first.']);
      expect(row(fixture, 'ollama').textContent).toContain('Default');
      expect(row(fixture, 'openrouter')).toBeDefined();
      expect(
        requestsTo(doubles, 'POST', '/api/providers/openrouter/delete'),
      ).toEqual([]);
    });
  });

  describe('E tests (decisions of the plan)', () => {
    it('E1 another server, through the guided flow, adds a provider from its name and address and keeps the default', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);
      await click(fixture, buttonIn(root(fixture), 'Add an AI'));
      await click(fixture, cardOf(fixture, 'another'));
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));

      // Step 2 for another server: an empty name and address, and no key is required.
      expect(
        (controlIn(flowOf(fixture), 'label') as HTMLInputElement).value,
      ).toBe('');
      expect(
        (controlIn(flowOf(fixture), 'baseURL') as HTMLInputElement).value,
      ).toBe('');
      expect(flowOf(fixture).textContent).not.toContain(
        'This provider needs an API key.',
      );

      const created = readView({
        id: 'my-local-llama',
        kind: 'openai-compatible',
        baseURL: 'http://localhost:9000/v1',
        model: '',
        ...PROVIDER_DEFAULTS,
      });
      doubles.api.respond('POST', '/api/providers', created);
      await setValue(
        fixture,
        controlIn(flowOf(fixture), 'label'),
        'My Local Llama',
      );
      await setValue(
        fixture,
        controlIn(flowOf(fixture), 'baseURL'),
        'http://localhost:9000/v1',
      );
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));
      await click(
        fixture,
        buttonIn(flowOf(fixture), 'Save, keep the current default'),
      );

      expect(writesOf(doubles)).toEqual([
        {
          path: '/api/providers',
          body: {
            label: 'My Local Llama',
            kind: 'openai-compatible',
            baseURL: 'http://localhost:9000/v1',
            model: '',
            ...PROVIDER_DEFAULTS,
          },
        },
      ]);
      expect(rowOf(fixture, 'my-local-llama')).toBeDefined();
      expect(root(fixture).querySelector('app-guided-add')).toBeNull();
      expect(root(fixture).textContent).toContain(
        'Saved my-local-llama. The default AI did not change.',
      );
    });

    it('E2 the edit body sends the seven fields, with numbers as numbers, and the reply replaces the row', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);
      await editRow(fixture, 'ollama');

      doubles.api.respond(
        'POST',
        '/api/providers/ollama/update',
        readView({
          ...OLLAMA,
          temperature: 0.2,
          maxTokens: 2048,
          model: 'gemma3',
        }),
      );
      await setValue(fixture, control(fixture, 'temperature'), '0.2');
      await setValue(fixture, control(fixture, 'maxTokens'), '2048');
      await click(fixture, buttonIn(formOf(fixture), 'Save'));

      expect(
        requestsTo(doubles, 'POST', '/api/providers/ollama/update')[0]?.body,
      ).toEqual({
        baseURL: OLLAMA.baseURL,
        model: '',
        temperature: 0.2,
        contextSize: 64000,
        maxTokens: 2048,
        timeout: 120000,
        retries: 2,
      });
      expect(row(fixture, 'ollama').textContent).toContain('gemma3');
    });

    it('E3 validation blocks Save and sends nothing; the hints are on the page, and the guided flow needs a key', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);
      await editRow(fixture, 'ollama');

      const bad: [string, string, string][] = [
        ['baseURL', 'not a url', OLLAMA.baseURL],
        ['maxTokens', '0', '4096'],
        ['retries', '-1', '2'],
        ['temperature', '', '0.7'],
      ];
      for (const [name, invalid, valid] of bad) {
        await setValue(fixture, control(fixture, name), invalid);
        expect(buttonIn(formOf(fixture), 'Save').disabled).toBe(true);
        await setValue(fixture, control(fixture, name), valid);
      }
      expect(buttonIn(formOf(fixture), 'Save').disabled).toBe(false);
      expect(writesOf(doubles)).toEqual([]);
      expect(root(fixture).textContent).toContain(TIMEOUT_HINT);
      expect(root(fixture).textContent).toContain(CONTEXT_HINT);

      // The guided flow for a preset that needs a key: step 2 shows the key message and stays.
      await click(fixture, buttonIn(formOf(fixture), 'Close'));
      await startFlowWith(fixture, 'openrouter');
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));
      expect(flowOf(fixture).textContent).toContain(
        'This provider needs an API key.',
      );
      expect(flowOf(fixture).querySelector('input[name="model"]')).toBeNull();
      expect(writesOf(doubles)).toEqual([]);
    });

    it('E4 key states: no hint for a short key; replace; remove', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [readView(OLLAMA, 'abc'), OPENROUTER_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);

      // (a) A key of four characters or fewer: no hint in the row or in the key field.
      expect(row(fixture, 'ollama').textContent).toContain('Key set');
      expect(row(fixture, 'ollama').textContent).not.toContain(MASK);
      await editRow(fixture, 'ollama');
      expect(formOf(fixture).textContent).toContain('Key set');
      expect(formOf(fixture).textContent).not.toContain(MASK);
      await click(fixture, buttonIn(formOf(fixture), 'Close'));

      // (b) Replace shows the input; a typed key saves with the update first, then key/set, then the list.
      doubles.api.respond(
        'POST',
        '/api/providers/openrouter/update',
        OPENROUTER_READ,
      );
      doubles.api.respond(
        'POST',
        '/api/providers/key/set',
        readView(OPENROUTER, 'sk-new-key-wxyz'),
      );
      await editRow(fixture, 'openrouter');
      expect(row(fixture, 'openrouter').textContent).toContain(`${MASK}3f9x`);
      await click(fixture, buttonIn(root(fixture), 'Replace'));
      await setValue(fixture, control(fixture, 'key'), 'sk-new-key-wxyz');
      const beforeSave = doubles.api.requests.length;
      await click(fixture, buttonIn(formOf(fixture), 'Save'));

      expect(
        doubles.api.requests
          .slice(beforeSave)
          .filter(
            (request) =>
              request.method === 'POST' ||
              request.path === '/api/providers/openrouter/models',
          )
          .map((request) => request.path),
      ).toEqual([
        '/api/providers/openrouter/update',
        '/api/providers/key/set',
        '/api/providers/openrouter/models',
      ]);
      expect(
        requestsTo(doubles, 'POST', '/api/providers/key/set')[0]?.body,
      ).toEqual({
        providerId: 'openrouter',
        key: 'sk-new-key-wxyz',
      });
      expect(row(fixture, 'openrouter').textContent).toContain(`${MASK}wxyz`);
      expect(formOf(fixture).querySelector('input[name="key"]')).toBeNull();

      // (c) Remove posts key/clear, and the row and the key field show No key set.
      doubles.api.respond(
        'POST',
        '/api/providers/key/clear',
        readView(OPENROUTER),
      );
      await click(fixture, buttonIn(root(fixture), 'Remove'));

      expect(
        requestsTo(doubles, 'POST', '/api/providers/key/clear')[0]?.body,
      ).toEqual({
        providerId: 'openrouter',
      });
      expect(row(fixture, 'openrouter').textContent).toContain('No key set');
      expect(formOf(fixture).textContent).toContain('No key set');
      expect(
        requestsTo(doubles, 'GET', '/api/providers/openrouter/models'),
      ).toHaveLength(3);
    });

    it('E5 app default: the select lists providers, posts an empty model, and handles no default', async () => {
      const doubles = createShellTestDoubles();
      const openRouter = { ...OPENROUTER_READ, model: 'openai/gpt-4o-mini' };
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ, openRouter],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);

      // (a) The options, the selected default and the badge.
      const select = appDefaultSelect(fixture);
      expect(
        Array.from(select.options, (option) => option.textContent.trim()),
      ).toEqual(['ollama', 'openrouter · openai/gpt-4o-mini']);
      expect(select.value).toBe('ollama');
      expect(row(fixture, 'ollama').textContent).toContain('Default');

      doubles.api.respond('POST', '/api/providers/app-default', {
        appDefault: { providerId: 'openrouter', model: '' },
      });
      await setValue(fixture, select, 'openrouter');

      expect(
        requestsTo(doubles, 'POST', '/api/providers/app-default')[0]?.body,
      ).toEqual({
        providerId: 'openrouter',
        model: '',
      });
      expect(row(fixture, 'openrouter').textContent).toContain('Default');
      expect(row(fixture, 'ollama').textContent).not.toContain('Default');

      // (b) A reloaded panel with no default: the No default option is selected and disabled.
      doubles.api.respond(
        'GET',
        '/api/providers/app-default',
        PROVIDERS_EXAMPLES.appDefaultUnset,
      );
      fixture.destroy();
      const reloaded = await mount();
      const unset = appDefaultSelect(reloaded);
      const first = unset.options[0];
      expect(first?.textContent.trim()).toBe('No default');
      expect(first?.disabled).toBe(true);
      expect(first?.selected).toBe(true);
      expect(row(reloaded, 'openrouter').textContent).not.toContain('Default');
      expect(
        requestsTo(doubles, 'POST', '/api/providers/app-default'),
      ).toHaveLength(1);

      doubles.api.respond('POST', '/api/providers/app-default', {
        appDefault: { providerId: 'openrouter', model: '' },
      });
      await setValue(reloaded, unset, 'openrouter');
      expect(
        requestsTo(doubles, 'POST', '/api/providers/app-default')[1]?.body,
      ).toEqual({
        providerId: 'openrouter',
        model: '',
      });
      expect(row(reloaded, 'openrouter').textContent).toContain('Default');
      expect(
        Array.from(unset.options, (option) => option.textContent.trim()),
      ).not.toContain('No default');
    });

    it('E6 a failed key save after the guided create, and the retry makes no second provider', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);
      await startFlowWith(fixture, 'openrouter');
      await setValue(
        fixture,
        controlIn(flowOf(fixture), 'key'),
        OPENROUTER_KEY,
      );
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));

      doubles.api.respond('POST', '/api/providers', readView(OPENROUTER));
      doubles.api.fail(
        'POST',
        '/api/providers/key/set',
        new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
      );
      await click(fixture, buttonIn(flowOf(fixture), 'Save and use this'));

      // The provider exists and is listed; the flow says so and stays open; no default was set.
      expect(row(fixture, 'openrouter').textContent).toContain('No key set');
      expect(
        flowOf(fixture).querySelector('[role="alert"]')?.textContent.trim(),
      ).toBe(
        'The AI is saved, but its key was not saved. Press Save again to try the key once more. Internal error.',
      );
      expect(requestsTo(doubles, 'POST', '/api/providers/app-default')).toEqual(
        [],
      );

      // Retry: Save runs the update, the key and the default. No create.
      doubles.api.respond(
        'POST',
        '/api/providers/openrouter/update',
        readView(OPENROUTER),
      );
      doubles.api.respond(
        'POST',
        '/api/providers/key/set',
        readView(OPENROUTER, OPENROUTER_KEY),
      );
      doubles.api.respond('POST', '/api/providers/app-default', {
        appDefault: { providerId: 'openrouter', model: '' },
      });
      const before = doubles.api.requests.length;
      await click(fixture, buttonIn(flowOf(fixture), 'Save and use this'));

      expect(writesOf(doubles, before).map((write) => write.path)).toEqual([
        '/api/providers/openrouter/update',
        '/api/providers/key/set',
        '/api/providers/app-default',
      ]);
      expect(requestsTo(doubles, 'POST', '/api/providers')).toHaveLength(1);
      expect(root(fixture).querySelector('app-guided-add')).toBeNull();
      expect(root(fixture).textContent).toContain(
        'Saved. openrouter is the default AI.',
      );
      expect(row(fixture, 'openrouter').textContent).toContain(`${MASK}abcd`);
      expect(root(fixture).textContent).not.toContain(OPENROUTER_KEY);
    });

    it('E7 empty, unsaved and missing model lists', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);

      // (a) An empty list.
      await editRow(fixture, 'ollama');
      expect(root(fixture).textContent).toContain(
        'The provider listed no models. Type the model name instead.',
      );
      expect(control(fixture, 'model').tagName).toBe('INPUT');
      await click(fixture, buttonIn(formOf(fixture), 'Close'));

      // (b) The guided flow's model step is a plain text field, and the flow requests no list.
      const listsBefore = doubles.api.requests.length;
      await startFlowWith(fixture, 'openrouter');
      await setValue(
        fixture,
        controlIn(flowOf(fixture), 'key'),
        OPENROUTER_KEY,
      );
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));
      expect(flowOf(fixture).querySelector('select[name="model"]')).toBeNull();
      expect(controlIn(flowOf(fixture), 'model').tagName).toBe('INPUT');
      expect(
        doubles.api.requests
          .slice(listsBefore)
          .some((request) => request.path.endsWith('/models')),
      ).toBe(false);
      await click(fixture, buttonIn(flowOf(fixture), 'Close'));

      // (c) A provider with no canned list: the fake throws a plain Error, shown as a failed list.
      const lonely: ProviderConfig = {
        id: 'lonely',
        kind: 'openai-compatible',
        baseURL: 'http://localhost:9001/v1',
        model: '',
        ...PROVIDER_DEFAULTS,
      };
      doubles.api.respond('GET', '/api/providers', {
        providers: [OLLAMA_READ, readView(lonely)],
      });
      fixture.destroy();
      const plain = await mount();
      await editRow(plain, 'lonely');
      expect(root(plain).textContent).toContain(
        'The model list could not be loaded. Type the model name instead.',
      );
      expect(control(plain, 'model').tagName).toBe('INPUT');
    });

    it('E8 a delete removes the row; a 404 reloads the list', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ, OPENROUTER_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);

      doubles.api.respond('POST', '/api/providers/app-default', {
        appDefault: { providerId: 'openrouter', model: '' },
      });
      await setValue(fixture, appDefaultSelect(fixture), 'openrouter');

      doubles.api.respond('POST', '/api/providers/ollama/delete', null);
      await click(fixture, buttonIn(row(fixture, 'ollama'), 'Delete'));
      await click(fixture, buttonIn(root(fixture), 'Confirm delete'));
      expect(rowOf(fixture, 'ollama')).toBeUndefined();

      const listsBefore = requestsTo(doubles, 'GET', '/api/providers').length;
      doubles.api.fail(
        'POST',
        '/api/providers/openrouter/delete',
        new ApiError(
          404,
          'PROVIDER_NOT_FOUND',
          'Provider "openrouter" was not found.',
        ),
      );
      await click(fixture, buttonIn(row(fixture, 'openrouter'), 'Delete'));
      await click(fixture, buttonIn(root(fixture), 'Confirm delete'));

      expect(alertTexts(fixture)).toEqual([
        'That provider no longer exists. The list was reloaded.',
      ]);
      expect(requestsTo(doubles, 'GET', '/api/providers')).toHaveLength(
        listsBefore + 1,
      );
    });
  });

  describe('SHL-27 rework: focus, and nothing left half done', () => {
    it('Close on the flow the bottom Add button opened returns focus to that button, which is back on screen', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);
      const add = buttonIn(root(fixture), 'Add an AI');
      add.focus();
      await click(fixture, add);

      await click(fixture, buttonIn(flowOf(fixture), 'Close'));
      expect(document.activeElement).toBe(buttonIn(root(fixture), 'Add an AI'));
    });

    it('after a saved flow, focus moves to the line that says what was saved', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [],
        presets: PROVIDER_PRESETS,
        appDefault: null,
      });
      const fixture = await render(doubles);
      await startFlowWith(fixture, 'ollama');
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));
      doubles.api.respond('POST', '/api/providers', readView(OLLAMA));
      doubles.api.respond('POST', '/api/providers/app-default', {
        appDefault: { providerId: 'ollama', model: '' },
      });
      await click(fixture, buttonIn(flowOf(fixture), 'Save and use this'));

      const line = [
        ...root(fixture).querySelectorAll<HTMLElement>('[role="status"]'),
      ].find((element) =>
        element.textContent.includes('Saved. ollama is the default AI.'),
      );
      expect(line).toBeDefined();
      expect(document.activeElement).toBe(line);
    });

    it('while a flow save runs, the other rows hold their Edit and Delete buttons', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OPENROUTER_READ],
        presets: PROVIDER_PRESETS,
        appDefault: { providerId: 'openrouter', model: '' },
      });
      const answer = doubles.api.post.bind(doubles.api);
      vi.spyOn(doubles.api, 'post').mockImplementation((path, body, schema) =>
        path === '/api/providers' ? NEVER : answer(path, body, schema),
      );
      const fixture = await render(doubles);
      await startFlowWith(fixture, 'ollama');
      await click(fixture, buttonIn(flowOf(fixture), 'Next step'));
      await click(fixture, buttonIn(flowOf(fixture), 'Save and use this'));

      expect(buttonIn(row(fixture, 'openrouter'), 'Edit').disabled).toBe(true);
      expect(buttonIn(row(fixture, 'openrouter'), 'Delete').disabled).toBe(
        true,
      );
    });

    it('while an edit save runs, its Close holds, and the other rows hold their Edit buttons', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ, OPENROUTER_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const answer = doubles.api.post.bind(doubles.api);
      const writes = vi
        .spyOn(doubles.api, 'post')
        .mockImplementation((path, body, schema) =>
          path.endsWith('/update') ? NEVER : answer(path, body, schema),
        );
      const fixture = await render(doubles);
      await editRow(fixture, 'openrouter');
      await click(fixture, buttonIn(formOf(fixture), 'Save'));

      expect(buttonIn(formOf(fixture), 'Close').disabled).toBe(true);
      expect(buttonIn(row(fixture, 'ollama'), 'Edit').disabled).toBe(true);
      // One update went out, and the second Save press is not a second update.
      await click(fixture, buttonIn(formOf(fixture), 'Save'));
      expect(
        writes.mock.calls.filter(([path]) => path.endsWith('/update')),
      ).toHaveLength(1);
    });

    it('Close on the edit form returns focus to the Edit button it opened from', async () => {
      const doubles = createShellTestDoubles();
      installProvidersServer(doubles.api, {
        providers: [OLLAMA_READ],
        presets: PROVIDER_PRESETS,
        appDefault: OLLAMA_DEFAULT,
      });
      const fixture = await render(doubles);
      const edit = buttonIn(row(fixture, 'ollama'), 'Edit');
      edit.focus();
      await click(fixture, edit);

      await click(fixture, buttonIn(formOf(fixture), 'Close'));
      expect(document.activeElement).toBe(
        buttonIn(row(fixture, 'ollama'), 'Edit'),
      );
    });
  });
});
