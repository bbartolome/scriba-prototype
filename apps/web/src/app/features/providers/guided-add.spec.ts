import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  PROVIDER_DEFAULTS,
  PROVIDER_PRESETS,
  PROVIDERS_EXAMPLES,
} from '@bbartolome/scriba-contracts/providers';
import { NEVER } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shell/api-error';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from '../../shell/testing/test-doubles';
import { GuidedAdd } from './guided-add';
import { OLLAMA_CONTEXT_NOTE, OLLAMA_PULL_NOTE } from './providers-copies';
import { ProvidersStore } from './providers-store';
import { installProvidersServer, readView } from './providers-test-server';
import { TEXTS } from './providers-texts';
import { SECURE_CONTEXT } from './secure-context';

// The guided add flow, rendered alone in a host with the Shell's fake API client. The host records
// what the flow reports (closed, saved). The panel's own use of the flow is in providers-panel.spec.ts.

@Component({
  imports: [GuidedAdd],
  template:
    '<app-guided-add (closed)="onClosed()" (saved)="onSaved($event)" />',
})
class FlowHost {
  readonly closes = signal(0);
  readonly saves = signal<{ providerId: string; useAsDefault: boolean }[]>([]);

  onClosed(): void {
    this.closes.update((count) => count + 1);
  }

  onSaved(event: { providerId: string; useAsDefault: boolean }): void {
    this.saves.update((list) => [...list, event]);
  }
}

const OPENROUTER_KEY = 'sk-or-v1-typed-abcd';
const WRONG_KEY = 'sk-or-v1-first-wrong';
const TEST_OK = { ok: true, stage: 'chat', latencyMs: 5, modelCount: 1 };
const OPENROUTER = PROVIDERS_EXAMPLES.openRouterProvider;
const OLLAMA = PROVIDERS_EXAMPLES.ollamaProvider;

function presetBase(id: string): string {
  const preset = PROVIDER_PRESETS.find((entry) => entry.id === id);
  if (!preset) throw new Error(`No preset "${id}".`);
  return preset.baseURL;
}

function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  return fixture.whenStable().then(() => fixture.detectChanges());
}

/** Renders the flow with its presets loaded. A secure page is the default, as in a real browser. */
async function render(
  doubles: ShellTestDoubles,
  secure = true,
): Promise<ComponentFixture<FlowHost>> {
  await TestBed.configureTestingModule({
    imports: [FlowHost],
    providers: [
      ...doubles.providers,
      ProvidersStore,
      { provide: SECURE_CONTEXT, useValue: secure },
    ],
  }).compileComponents();
  TestBed.inject(ProvidersStore).loadPresets();
  const fixture = TestBed.createComponent(FlowHost);
  await settle(fixture);
  return fixture;
}

function flowOf(fixture: ComponentFixture<unknown>): HTMLElement {
  const flow = (
    fixture.nativeElement as HTMLElement
  ).querySelector<HTMLElement>('app-guided-add');
  if (!flow) throw new Error('The flow is not rendered.');
  return flow;
}

function headingOf(fixture: ComponentFixture<unknown>): HTMLElement {
  const heading = flowOf(fixture).querySelector<HTMLElement>('h3');
  if (!heading) throw new Error('No step heading.');
  return heading;
}

function field(
  fixture: ComponentFixture<unknown>,
  name: string,
): HTMLInputElement | HTMLSelectElement {
  const element = flowOf(fixture).querySelector<
    HTMLInputElement | HTMLSelectElement
  >(`[name="${name}"]`);
  if (!element) throw new Error(`No field "${name}".`);
  return element;
}

function radioOf(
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

function buttonOf(
  fixture: ComponentFixture<unknown>,
  text: string,
): HTMLButtonElement {
  const found = [
    ...flowOf(fixture).querySelectorAll<HTMLButtonElement>('button'),
  ].find((button) => button.textContent.trim() === text);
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

async function type(
  fixture: ComponentFixture<unknown>,
  element: HTMLInputElement | HTMLSelectElement,
  value: string,
): Promise<void> {
  element.value = value;
  element.dispatchEvent(new Event('input'));
  await settle(fixture);
}

/** The text of the flow's alert field (role "alert"), or undefined. */
function alertOf(fixture: ComponentFixture<unknown>): string | undefined {
  return flowOf(fixture).querySelector('[role="alert"]')?.textContent.trim();
}

/** The text of the flow's status field (role "status"), or undefined. */
function statusOf(fixture: ComponentFixture<unknown>): string | undefined {
  return flowOf(fixture).querySelector('[role="status"]')?.textContent.trim();
}

/** Step 1 to step 2 for a card. */
async function chooseCard(
  fixture: ComponentFixture<unknown>,
  id: string,
): Promise<void> {
  await click(fixture, radioOf(fixture, id));
  await click(fixture, buttonOf(fixture, TEXTS.next));
}

function writesOf(
  doubles: ShellTestDoubles,
  from = 0,
): { path: string; body?: unknown }[] {
  return doubles.api.requests
    .slice(from)
    .filter((request) => request.method === 'POST')
    .map((request) => ({ path: request.path, body: request.body }));
}

describe('guided add flow', () => {
  it('step 1: a radio card for each preset and for another server, with plain descriptions; Next waits for a choice', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);

    const radios = [
      ...flowOf(fixture).querySelectorAll<HTMLInputElement>(
        'input[type="radio"]',
      ),
    ];
    expect(radios.map((radio) => radio.value)).toEqual([
      ...PROVIDER_PRESETS.map((preset) => preset.id),
      'another',
    ]);
    expect(new Set(radios.map((radio) => radio.name))).toEqual(
      new Set(['where']),
    );
    expect(headingOf(fixture).textContent.trim()).toBe(TEXTS.stepWhere);
    const group = flowOf(fixture).querySelector('fieldset');
    expect(group?.getAttribute('aria-labelledby')).toBe(headingOf(fixture).id);
    expect(flowOf(fixture).textContent).toContain(TEXTS.stepWhereHint);
    expect(radioOf(fixture, 'ollama').closest('label')?.textContent).toContain(
      TEXTS.choiceOllama,
    );
    expect(
      radioOf(fixture, 'openrouter').closest('label')?.textContent,
    ).toContain(TEXTS.choiceOpenRouter);
    expect(radioOf(fixture, 'another').closest('label')?.textContent).toContain(
      TEXTS.choiceAnother,
    );

    expect(buttonOf(fixture, TEXTS.next).disabled).toBe(true);
    await click(fixture, radioOf(fixture, 'ollama'));
    expect(buttonOf(fixture, TEXTS.next).disabled).toBe(false);
  });

  it('a preset fills its address; another server leaves it empty; a changed card fills again', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);

    await chooseCard(fixture, 'openrouter');
    expect((field(fixture, 'baseURL') as HTMLInputElement).value).toBe(
      presetBase('openrouter'),
    );
    expect(flowOf(fixture).querySelector('[name="label"]')).toBeNull();

    await click(fixture, buttonOf(fixture, TEXTS.back));
    await click(fixture, radioOf(fixture, 'another'));
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect((field(fixture, 'baseURL') as HTMLInputElement).value).toBe('');
    expect((field(fixture, 'label') as HTMLInputElement).value).toBe('');
    expect(headingOf(fixture).textContent.trim()).toBe(
      TEXTS.stepConnectAnother,
    );
  });

  it('step 2: the name is required for another server, and its problems show only after Next', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'another');

    // Invalid values typed: no problem shows yet.
    await type(fixture, field(fixture, 'label'), '--');
    await type(fixture, field(fixture, 'baseURL'), 'nope');
    expect(flowOf(fixture).textContent).not.toContain(TEXTS.nameInvalid);
    expect(flowOf(fixture).textContent).not.toContain(TEXTS.urlInvalid);

    // Next shows both, and the step stays.
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect(flowOf(fixture).textContent).toContain(TEXTS.nameInvalid);
    expect(flowOf(fixture).textContent).toContain(TEXTS.urlInvalid);
    expect(headingOf(fixture).textContent.trim()).toBe(
      TEXTS.stepConnectAnother,
    );

    // Valid values go on to step 3, where the model is a plain name.
    await type(fixture, field(fixture, 'label'), 'Local 9');
    await type(fixture, field(fixture, 'baseURL'), 'http://localhost:9000/v1');
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect(headingOf(fixture).textContent.trim()).toBe(TEXTS.stepModelAnother);
    expect(field(fixture, 'model').tagName).toBe('INPUT');
  });

  it('Test connection tests the draft without saving, with its one-message warning, and the key goes only in that request', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    doubles.api.respond('POST', '/api/providers/test', {
      ok: true,
      stage: 'chat',
      latencyMs: 5,
      modelCount: 1,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');

    expect(flowOf(fixture).textContent).toContain(TEXTS.testDraftHint);
    expect(buttonOf(fixture, TEXTS.testConnection).disabled).toBe(true);
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    expect(buttonOf(fixture, TEXTS.testConnection).disabled).toBe(false);
    await click(fixture, buttonOf(fixture, TEXTS.testConnection));

    expect(
      doubles.api.requests.filter(
        (request) =>
          request.method === 'POST' && request.path === '/api/providers/test',
      ),
    ).toEqual([
      {
        method: 'POST',
        path: '/api/providers/test',
        body: {
          draft: {
            kind: 'openai-compatible',
            baseURL: OPENROUTER.baseURL,
            model: '',
            ...PROVIDER_DEFAULTS,
          },
          key: OPENROUTER_KEY,
        },
      },
    ]);
    expect(flowOf(fixture).textContent).toContain(TEXTS.testPassed);
    expect(statusOf(fixture)).toBe(TEXTS.guidedTestNext);
    // Nothing was saved, and no other request holds the key.
    expect(writesOf(doubles).map((write) => write.path)).toEqual([
      '/api/providers/test',
    ]);
    expect(
      JSON.stringify(
        doubles.api.requests.filter(
          (request) => request.path !== '/api/providers/test',
        ),
      ),
    ).not.toContain(OPENROUTER_KEY);

    // Typing again clears the result, so an old result never describes new values.
    await type(fixture, field(fixture, 'key'), `${OPENROUTER_KEY}x`);
    expect(statusOf(fixture)).toBeUndefined();
  });

  it('a failed test says so, with its next action, and saves nothing', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    doubles.api.respond(
      'POST',
      '/api/providers/test',
      PROVIDERS_EXAMPLES.connectionTestUnreachable,
    );
    const fixture = await render(doubles);
    await chooseCard(fixture, 'ollama');

    await click(fixture, buttonOf(fixture, TEXTS.testConnection));
    expect(flowOf(fixture).textContent).toContain(
      'Could not reach the provider.',
    );
    expect(statusOf(fixture)).toBe(TEXTS.guidedTestNextFailed);
    expect(writesOf(doubles).map((write) => write.path)).toEqual([
      '/api/providers/test',
    ]);
  });

  it('Save and use this creates the provider, saves its key, and sets it as the default, then reports it', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));

    // Step 3: the model is empty, which means Automatic, and the hint says so.
    expect((field(fixture, 'model') as HTMLInputElement).value).toBe('');
    expect(flowOf(fixture).textContent).toContain(TEXTS.automaticHint);

    doubles.api.respond('POST', '/api/providers', readView(OPENROUTER));
    doubles.api.respond(
      'POST',
      '/api/providers/key/set',
      readView(OPENROUTER, OPENROUTER_KEY),
    );
    doubles.api.respond('POST', '/api/providers/app-default', {
      appDefault: { providerId: 'openrouter', model: '' },
    });
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    expect(writesOf(doubles)).toEqual([
      {
        path: '/api/providers',
        body: {
          presetId: 'openrouter',
          kind: 'openai-compatible',
          baseURL: OPENROUTER.baseURL,
          model: '',
          ...PROVIDER_DEFAULTS,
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
    expect(JSON.stringify(writesOf(doubles)[0]?.body)).not.toContain(
      OPENROUTER_KEY,
    );
    expect(fixture.componentInstance.saves()).toEqual([
      { providerId: 'openrouter', useAsDefault: true },
    ]);
  });

  it('Save, keep the current default creates and keys the provider but writes no default', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));

    doubles.api.respond('POST', '/api/providers', readView(OPENROUTER));
    doubles.api.respond(
      'POST',
      '/api/providers/key/set',
      readView(OPENROUTER, OPENROUTER_KEY),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveKeepDefault));

    expect(writesOf(doubles).map((write) => write.path)).toEqual([
      '/api/providers',
      '/api/providers/key/set',
    ]);
    expect(fixture.componentInstance.saves()).toEqual([
      { providerId: 'openrouter', useAsDefault: false },
    ]);
  });

  it('an Ollama preset needs no key: no key request is sent, and step 3 shows the Ollama notes', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'ollama');
    expect((field(fixture, 'baseURL') as HTMLInputElement).value).toBe(
      presetBase('ollama'),
    );
    expect(buttonOf(fixture, TEXTS.testConnection).disabled).toBe(false);
    await click(fixture, buttonOf(fixture, TEXTS.next));

    expect(flowOf(fixture).textContent).toContain(OLLAMA_PULL_NOTE);
    expect(flowOf(fixture).textContent).toContain(OLLAMA_CONTEXT_NOTE);

    doubles.api.respond('POST', '/api/providers', readView(OLLAMA));
    doubles.api.respond('POST', '/api/providers/app-default', {
      appDefault: { providerId: 'ollama', model: '' },
    });
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    expect(writesOf(doubles).map((write) => write.path)).toEqual([
      '/api/providers',
      '/api/providers/app-default',
    ]);
    expect(fixture.componentInstance.saves()).toEqual([
      { providerId: 'ollama', useAsDefault: true },
    ]);
  });

  it('a failed create says nothing was saved; the retry creates the one provider', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'ollama');
    await click(fixture, buttonOf(fixture, TEXTS.next));

    doubles.api.fail(
      'POST',
      '/api/providers',
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));
    expect(alertOf(fixture)).toBe(
      `${TEXTS.guidedNothingSaved} Internal error.`,
    );
    expect(fixture.componentInstance.saves()).toEqual([]);

    doubles.api.respond('POST', '/api/providers', readView(OLLAMA));
    doubles.api.respond('POST', '/api/providers/app-default', {
      appDefault: { providerId: 'ollama', model: '' },
    });
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    expect(writesOf(doubles).map((write) => write.path)).toEqual([
      '/api/providers',
      '/api/providers',
      '/api/providers/app-default',
    ]);
    expect(fixture.componentInstance.saves()).toEqual([
      { providerId: 'ollama', useAsDefault: true },
    ]);
  });

  it('a failed default after a saved key says the AI is saved but not the default; the retry sends the update and the default only', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));

    doubles.api.respond('POST', '/api/providers', readView(OPENROUTER));
    doubles.api.respond(
      'POST',
      '/api/providers/key/set',
      readView(OPENROUTER, OPENROUTER_KEY),
    );
    doubles.api.fail(
      'POST',
      '/api/providers/app-default',
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));
    // A keyed AI: its key is set, and the message says so, with the server's own words.
    expect(alertOf(fixture)).toBe(
      TEXTS.guidedDefaultFailed(true, 'Internal error.'),
    );
    expect(fixture.componentInstance.saves()).toEqual([]);

    // Retry: the provider exists, so Save sends its update, not a create; the key was saved already.
    doubles.api.respond(
      'POST',
      '/api/providers/openrouter/update',
      readView(OPENROUTER),
    );
    doubles.api.respond('POST', '/api/providers/app-default', {
      appDefault: { providerId: 'openrouter', model: '' },
    });
    const before = doubles.api.requests.length;
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    expect(writesOf(doubles, before).map((write) => write.path)).toEqual([
      '/api/providers/openrouter/update',
      '/api/providers/app-default',
    ]);
    expect(fixture.componentInstance.saves()).toEqual([
      { providerId: 'openrouter', useAsDefault: true },
    ]);
  });

  it('on an insecure page the not-encrypted note sits next to the key field and is linked to it', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles, false);
    await chooseCard(fixture, 'openrouter');

    const note = [
      ...flowOf(fixture).querySelectorAll<HTMLElement>('p.note'),
    ].find((element) => element.textContent.trim() === TEXTS.keyNotSecure);
    expect(note).toBeDefined();
    const key = field(fixture, 'key') as HTMLInputElement;
    expect(key.getAttribute('aria-describedby')?.split(' ')).toContain(
      note?.id,
    );
  });

  it('on a secure page there is no such note, and the key field is not linked to one', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles, true);
    await chooseCard(fixture, 'openrouter');

    expect(flowOf(fixture).textContent).not.toContain(TEXTS.keyNotSecure);
    const key = field(fixture, 'key') as HTMLInputElement;
    expect(key.getAttribute('aria-describedby') ?? '').not.toContain(
      'key-note-',
    );
  });

  it('each step moves focus to its heading, and Back keeps the values', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    expect(document.activeElement).toBe(headingOf(fixture));

    await chooseCard(fixture, 'openrouter');
    expect(headingOf(fixture).textContent.trim()).toBe(
      TEXTS.stepConnect(
        PROVIDER_PRESETS.find((preset) => preset.id === 'openrouter')?.label ??
          '',
      ),
    );
    expect(document.activeElement).toBe(headingOf(fixture));

    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));
    await click(fixture, buttonOf(fixture, TEXTS.back));
    expect((field(fixture, 'key') as HTMLInputElement).value).toBe(
      OPENROUTER_KEY,
    );
    expect(headingOf(fixture).textContent.trim()).toContain('2.');
  });

  it('Close reports that the flow closed, and writes nothing', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await click(fixture, buttonOf(fixture, TEXTS.close));

    expect(fixture.componentInstance.closes()).toBe(1);
    expect(writesOf(doubles)).toEqual([]);
  });

  it('a typed key does not follow to another card, the test result goes, and a card that asks for no key shows no key field', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    doubles.api.respond('POST', '/api/providers/test', TEST_OK);
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.testConnection));
    expect(statusOf(fixture)).toBe(TEXTS.guidedTestNext);

    // Back to step 1 and the local card: the key and the test result do not come along.
    await click(fixture, buttonOf(fixture, TEXTS.back));
    await click(fixture, radioOf(fixture, 'ollama'));
    expect(statusOf(fixture)).toBeUndefined();
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect(flowOf(fixture).querySelector('[name="key"]')).toBeNull();

    // The test sends no key, because the card shows none.
    await click(fixture, buttonOf(fixture, TEXTS.testConnection));
    const local = doubles.api.requests
      .filter((request) => request.path === '/api/providers/test')
      .at(-1);
    expect(local?.body).not.toHaveProperty('key');

    // Another server: its key field is there, and empty.
    await click(fixture, buttonOf(fixture, TEXTS.back));
    await click(fixture, radioOf(fixture, 'another'));
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect((field(fixture, 'key') as HTMLInputElement).value).toBe('');
  });

  it('the name and the model do not carry over to another card', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'another');
    await type(fixture, field(fixture, 'label'), 'Mine');
    await type(fixture, field(fixture, 'baseURL'), 'http://localhost:9000/v1');
    await click(fixture, buttonOf(fixture, TEXTS.next));
    await type(fixture, field(fixture, 'model'), 'some-model');
    await click(fixture, buttonOf(fixture, TEXTS.back));
    await click(fixture, buttonOf(fixture, TEXTS.back));

    await click(fixture, radioOf(fixture, 'ollama'));
    await click(fixture, buttonOf(fixture, TEXTS.next));
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect((field(fixture, 'model') as HTMLInputElement).value).toBe('');
    await click(fixture, buttonOf(fixture, TEXTS.back));
    await click(fixture, buttonOf(fixture, TEXTS.back));

    await click(fixture, radioOf(fixture, 'another'));
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect((field(fixture, 'label') as HTMLInputElement).value).toBe('');
  });

  it('the key hint of another server does not speak of an AI service account, and a localhost example shows only for a local preset', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);

    await chooseCard(fixture, 'ollama');
    expect(flowOf(fixture).textContent).toContain(TEXTS.baseUrlHintLocal);
    expect(flowOf(fixture).textContent).toContain('localhost');
    expect(flowOf(fixture).querySelector('[name="key"]')).toBeNull();
    await click(fixture, buttonOf(fixture, TEXTS.back));

    await click(fixture, radioOf(fixture, 'openrouter'));
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect(flowOf(fixture).textContent).toContain(TEXTS.baseUrlHintOnline);
    expect(flowOf(fixture).textContent).not.toContain('localhost');
    expect(flowOf(fixture).textContent).toContain(TEXTS.keyHint);
    await click(fixture, buttonOf(fixture, TEXTS.back));

    await click(fixture, radioOf(fixture, 'another'));
    await click(fixture, buttonOf(fixture, TEXTS.next));
    expect(flowOf(fixture).textContent).toContain(TEXTS.keyHintOptional);
    expect(flowOf(fixture).textContent).not.toContain(
      'account at the AI service',
    );
  });

  it('the flow buttons say Next step and Previous step, so they are not taken for the setup wizard’s Next and Back', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await click(fixture, radioOf(fixture, 'ollama'));
    expect(buttonOf(fixture, 'Next step')).toBeDefined();
    await click(fixture, buttonOf(fixture, 'Next step'));
    expect(buttonOf(fixture, 'Previous step')).toBeDefined();
    expect(() => buttonOf(fixture, 'Next')).toThrow();
    expect(() => buttonOf(fixture, 'Back')).toThrow();
  });

  it('step 3 tests the draft with the model typed there, and the key goes only in that request', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    doubles.api.respond('POST', '/api/providers/test', TEST_OK);
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));

    await type(fixture, field(fixture, 'model'), 'some/model');
    await click(fixture, buttonOf(fixture, TEXTS.testConnection));

    const sent = doubles.api.requests
      .filter((request) => request.path === '/api/providers/test')
      .at(-1)?.body as { draft: { model: string }; key?: string };
    expect(sent.draft.model).toBe('some/model');
    expect(sent.key).toBe(OPENROUTER_KEY);
    expect(writesOf(doubles).map((write) => write.path)).toEqual([
      '/api/providers/test',
    ]);
  });

  it('Close and Previous step are held while a save runs, so the save is not left half done', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const answer = doubles.api.post.bind(doubles.api);
    vi.spyOn(doubles.api, 'post').mockImplementation((path, body, schema) =>
      path === '/api/providers' ? NEVER : answer(path, body, schema),
    );
    const fixture = await render(doubles);
    await chooseCard(fixture, 'ollama');
    await click(fixture, buttonOf(fixture, TEXTS.next));
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    expect(buttonOf(fixture, TEXTS.saving)).toBeDefined();
    expect(buttonOf(fixture, TEXTS.close).disabled).toBe(true);
    expect(buttonOf(fixture, TEXTS.back).disabled).toBe(true);
    await click(fixture, buttonOf(fixture, TEXTS.close));
    expect(fixture.componentInstance.closes()).toBe(0);
  });

  it('a failed save moves focus to its alert', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));
    doubles.api.fail(
      'POST',
      '/api/providers',
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    expect(alertOf(fixture)).toBe(
      `${TEXTS.guidedNothingSaved} Internal error.`,
    );
    expect(document.activeElement).toBe(
      flowOf(fixture).querySelector('[role="alert"]'),
    );
  });

  it('a failed default for a keyless AI says it is saved and not the default, and does not mention a key', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'ollama');
    await click(fixture, buttonOf(fixture, TEXTS.next));
    doubles.api.respond('POST', '/api/providers', readView(OLLAMA));
    doubles.api.fail(
      'POST',
      '/api/providers/app-default',
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    expect(alertOf(fixture)).toBe(
      TEXTS.guidedDefaultFailed(false, 'Internal error.'),
    );
    expect(alertOf(fixture)).not.toContain('key');
  });

  it('a retry whose update fails says so, with the server’s message', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'ollama');
    await click(fixture, buttonOf(fixture, TEXTS.next));
    doubles.api.respond('POST', '/api/providers', readView(OLLAMA));
    doubles.api.fail(
      'POST',
      '/api/providers/app-default',
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    doubles.api.fail(
      'POST',
      '/api/providers/ollama/update',
      new ApiError(409, 'PLATFORM_INTERNAL', 'The server refused the update.'),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));
    expect(alertOf(fixture)).toBe(
      TEXTS.guidedNotUpdated('The server refused the update.'),
    );
  });

  it('a corrected key goes out on the retry: the key that failed is not the key that was saved', async () => {
    const doubles = createShellTestDoubles();
    installProvidersServer(doubles.api, {
      providers: [],
      presets: PROVIDER_PRESETS,
      appDefault: null,
    });
    const fixture = await render(doubles);
    await chooseCard(fixture, 'openrouter');
    await type(fixture, field(fixture, 'key'), WRONG_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));

    doubles.api.respond('POST', '/api/providers', readView(OPENROUTER));
    doubles.api.fail(
      'POST',
      '/api/providers/key/set',
      new ApiError(500, 'PLATFORM_INTERNAL', 'Internal error.'),
    );
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));
    expect(alertOf(fixture)).toBe(TEXTS.guidedKeyFailed('Internal error.'));

    // Back to step 2 with the corrected key, on to step 3, and save again.
    await click(fixture, buttonOf(fixture, TEXTS.back));
    await type(fixture, field(fixture, 'key'), OPENROUTER_KEY);
    await click(fixture, buttonOf(fixture, TEXTS.next));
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
    await click(fixture, buttonOf(fixture, TEXTS.saveAndUse));

    const writes = writesOf(doubles, before);
    expect(writes.map((write) => write.path)).toEqual([
      '/api/providers/openrouter/update',
      '/api/providers/key/set',
      '/api/providers/app-default',
    ]);
    expect(writes[1]?.body).toEqual({
      providerId: 'openrouter',
      key: OPENROUTER_KEY,
    });
    expect(fixture.componentInstance.saves()).toEqual([
      { providerId: 'openrouter', useAsDefault: true },
    ]);
  });
});
