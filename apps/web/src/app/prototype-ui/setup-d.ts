// PROTOTYPE, throwaway. D's guided setup pages. Reads are real, and so is "Test connection"
// (POST /api/providers/test writes nothing). Every save, create and switch-off is a stub.
// Advice behind the layout: visible hint under each field, plain names, advanced settings folded away,
// a clear status with a next action. Hints were checked against the API code on 2026-12-03.
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { humanTitle, PrototypeState } from './prototype-state';

interface Preset {
  id: string;
  label: string;
  baseURL: string;
  keyRequired: boolean;
}
interface Tool {
  name: string;
  origin: string;
  description: string;
  output: string;
  enabled: boolean;
}
interface TestResult {
  ok: boolean;
  modelCount?: number;
  error?: { message: string; hint?: string };
}

const CHOICES: Record<string, { icon: string; about: string }> = {
  ollama: {
    icon: 'computer',
    about:
      'Runs on your own computer. Free and private. The Ollama app must be running.',
  },
  'lm-studio': {
    icon: 'computer',
    about:
      'Runs on your own computer. Start LM Studio’s local server and load a model.',
  },
  openai: {
    icon: 'cloud',
    about: 'Online service. Needs an API key and account credit.',
  },
  openrouter: {
    icon: 'cloud',
    about: 'Online service with many models. Needs an API key.',
  },
  custom: {
    icon: 'dns',
    about: 'Any other server that speaks the OpenAI format.',
  },
};

const TUNING = [
  {
    key: 'temperature',
    label: 'Creativity (temperature)',
    value: 0.7,
    hint: 'Lower is more predictable. Higher is more surprising.',
  },
  {
    key: 'maxTokens',
    label: 'Longest reply (max tokens)',
    value: 4096,
    hint: 'Caps the length of one answer. A token is roughly part of a word.',
  },
  {
    key: 'contextSize',
    label: 'Memory budget (context length)',
    value: 64000,
    hint: 'How much Scriba assumes the model can read. It trims old chat to fit; the number is not sent to the model.',
  },
  {
    key: 'timeout',
    label: 'Patience (timeout, milliseconds)',
    value: 120000,
    hint: 'How long to wait for the next part of a reply. 120000 is two minutes. 0 means five minutes.',
  },
  {
    key: 'retries',
    label: 'Retries',
    value: 2,
    hint: 'Extra attempts after a temporary failure, before a reply starts.',
  },
] as const;

const OUTPUT: Record<string, string> = {
  draft: 'Writes a draft',
  entity: 'Creates a character, place or note',
  graph: 'Builds a story map',
  claims: 'Reports only, changes no files',
  check: 'Reports only, changes no files',
};

@Component({
  selector: 'proto-setup',
  imports: [MatIcon, RouterLink],
  styles: `
    :host {
      display: grid;
      gap: 16px;
    }
    section,
    details.card {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 16px;
      padding: 16px;
    }
    h2 {
      font-size: 17px;
      margin: 0 0 4px;
    }
    p {
      margin: 4px 0;
      line-height: 1.5;
    }
    .hint {
      display: block;
      color: var(--mat-sys-on-surface-variant);
      font-size: 13px;
      line-height: 1.45;
      margin-top: 4px;
    }
    .status {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      border-radius: 16px;
      padding: 16px;
    }
    .status.ok {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .status.bad {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    .status mat-icon {
      flex: none;
    }
    button {
      font: inherit;
      color: inherit;
      cursor: pointer;
      background: none;
      border: 0;
      text-align: left;
    }
    .choice {
      display: flex;
      gap: 12px;
      width: 100%;
      padding: 14px;
      border-radius: 14px;
      border: 1px solid var(--mat-sys-outline-variant);
      margin-top: 8px;
    }
    .choice.on {
      border: 2px solid var(--mat-sys-primary);
      background: var(--mat-sys-secondary-container);
    }
    .choice mat-icon {
      flex: none;
    }
    label {
      display: block;
      margin-top: 14px;
      font-weight: 600;
    }
    input,
    select {
      box-sizing: border-box;
      width: 100%;
      margin-top: 6px;
      padding: 12px;
      font-size: 16px;
      font-family: inherit;
      color: inherit;
      background: var(--mat-sys-surface);
      border: 1px solid var(--mat-sys-outline);
      border-radius: 10px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
      align-items: center;
    }
    .solid {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      border-radius: 999px;
      padding: 12px 20px;
      font-weight: 600;
    }
    .pill {
      border: 1px solid var(--mat-sys-outline);
      border-radius: 999px;
      padding: 10px 16px;
      text-decoration: none;
      color: inherit;
    }
    summary {
      cursor: pointer;
      font-weight: 600;
      padding: 4px 0;
    }
    .item {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      padding: 12px 0;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .item > div {
      flex: 1;
      min-width: 0;
    }
    .badge {
      flex: none;
      font-size: 12px;
      padding: 3px 10px;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-highest);
    }
    .badge.on {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .note {
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .stub:empty {
      display: none;
    }
  `,
  template: `
    @switch (page()) {
      @case ('providers') {
        <div
          class="status"
          [class.ok]="state.modelReady()"
          [class.bad]="!state.modelReady()"
          role="status"
        >
          <mat-icon>{{
            state.modelReady() ? 'check_circle' : 'error'
          }}</mat-icon>
          <div>
            <b>{{
              state.modelReady()
                ? 'The assistant is connected'
                : 'The assistant is not connected yet'
            }}</b>
            <p>
              {{
                state.modelReady()
                  ? 'You can ask it for help.'
                  : 'Scriba cannot reach your current AI service. Follow the three steps below.'
              }}
            </p>
            <button class="pill" (click)="state.refresh()">Check again</button>
          </div>
        </div>
        <section>
          <h2>1. Where does your AI run?</h2>
          <p class="hint">
            Not sure? If you installed Ollama or LM Studio, pick that. Otherwise
            pick an online service you have an account with.
          </p>
          @for (p of choices(); track p.id) {
            <button
              class="choice"
              [class.on]="picked() === p.id"
              [attr.aria-pressed]="picked() === p.id"
              (click)="pick(p)"
            >
              <mat-icon>{{ info(p.id).icon }}</mat-icon
              ><span
                ><b>{{ p.label }}</b
                ><span class="hint">{{ info(p.id).about }}</span></span
              >
            </button>
          }
        </section>
        @if (preset(); as p) {
          <section>
            <h2>2. Connect to {{ p.label }}</h2>
            <label
              >Server address
              <input
                type="url"
                [value]="address()"
                (input)="
                  address.set($any($event.target).value); result.set(undefined)
                "
                placeholder="https://example.com/v1"
            /></label>
            <span class="hint"
              >Where Scriba sends requests.
              {{
                p.id === 'custom'
                  ? 'It usually ends in /v1.'
                  : 'Already filled in. Change it only if your server is somewhere else.'
              }}
              @if (p.baseURL.includes('host.docker.internal')) {
                “host.docker.internal” means the computer that runs Scriba.
              }
            </span>
            @if (p.keyRequired || p.id === 'custom') {
              <label
                >API key{{ p.keyRequired ? '' : ' (if your server needs one)' }}
                <input
                  type="password"
                  autocomplete="off"
                  [value]="apiKey()"
                  (input)="
                    apiKey.set($any($event.target).value); result.set(undefined)
                  "
              /></label>
              <span class="hint"
                >A password from your account at the service. When saved, Scriba
                keeps it in a private file and shows only the last 4
                characters.</span
              >
              <p class="note">
                This preview connection is not encrypted. Do not type a real key
                here.
              </p>
            }
            <div class="row">
              <button
                class="solid"
                [disabled]="testing() || !address()"
                (click)="test()"
              >
                {{ testing() ? 'Testing…' : 'Test connection' }}
              </button>
            </div>
            <span class="hint"
              >Tries these settings without saving them. It sends one tiny
              “Hello”, which an online service may bill.</span
            >
            @if (result(); as r) {
              <div
                class="status"
                [class.ok]="r.ok"
                [class.bad]="!r.ok"
                role="status"
                style="margin-top: 12px"
              >
                <mat-icon>{{ r.ok ? 'check_circle' : 'error' }}</mat-icon>
                <div>
                  <b>{{ r.ok ? 'It works' : 'Could not connect' }}</b>
                  <p>
                    {{
                      r.ok
                        ? r.modelCount + ' models available.'
                        : (r.error?.hint ?? r.error?.message)
                    }}
                  </p>
                </div>
              </div>
            }
          </section>
          <section>
            <h2>3. Choose a model and save</h2>
            <label
              >Model name (optional)<input
                [value]="model()"
                (input)="model.set($any($event.target).value)"
                placeholder="Automatic"
            /></label>
            <span class="hint"
              >Leave empty for Automatic: Scriba uses the first model the
              service lists.</span
            >
            <details style="margin-top: 14px">
              <summary>Advanced settings (the defaults are fine)</summary>
              @for (t of tuning; track t.key) {
                <label
                  >{{ t.label }}<input type="number" [value]="t.value" /></label
                ><span class="hint">{{ t.hint }}</span>
              }
            </details>
            <div class="row">
              <button
                class="solid"
                (click)="
                  stub.set(
                    'Prototype: nothing was saved. Use the full form below to save for real.'
                  )
                "
              >
                Save and use this
              </button>
            </div>
            <p class="stub" role="status">{{ stub() }}</p>
          </section>
        }
      }
      @case ('tools') {
        <section>
          <h2>What is a writing tool?</h2>
          <p>
            A ready-made job the assistant can do, such as opening a scene or
            building a character. You don’t need to set anything up: the ones
            switched on are ready to use in chat.
          </p>
          <p class="hint">
            Your book gets the Core tools, the tools for its kind (fiction or
            nonfiction), and your own.
          </p>
        </section>
        @for (group of toolGroups(); track group.origin) {
          <details class="card" [open]="group.open">
            <summary>{{ group.title }} ({{ group.tools.length }})</summary>
            @for (t of group.tools; track t.name) {
              <div class="item">
                <div>
                  <b>{{ title(t.name) }}</b
                  ><span class="hint">{{ t.description }}</span
                  ><span class="hint"
                    ><i>{{ output(t.output) }}</i></span
                  >
                </div>
                <span class="badge" [class.on]="t.enabled">{{
                  t.enabled ? 'On' : 'Off'
                }}</span>
              </div>
            }
          </details>
        } @empty {
          <p>Loading tools…</p>
        }
      }
      @case ('projects') {
        <section>
          <h2>Your books</h2>
          @for (b of state.projects(); track b.id) {
            <div class="item">
              <div>
                <b>{{ b.title }}</b
                ><span class="hint">Folder: {{ b.id }}</span>
              </div>
              @if (b.active) {
                <span class="badge on">Open now</span>
              } @else {
                <a class="pill" [routerLink]="['/projects', b.id, 'switch']"
                  >Open</a
                >
              }
            </div>
          } @empty {
            <p>No books yet. Start one below, or try a sample.</p>
          }
        </section>
        <section>
          <h2>Start a new book</h2>
          <label
            >Title<input
              [value]="bookTitle()"
              (input)="bookTitle.set($any($event.target).value)"
              placeholder="The Lighthouse"
          /></label>
          <span class="hint">The only thing you have to fill in.</span>
          <label>Kind of book</label>
          @for (k of kinds; track k.id) {
            <button
              class="choice"
              [class.on]="kind() === k.id"
              [attr.aria-pressed]="kind() === k.id"
              (click)="kind.set(k.id)"
            >
              <mat-icon>{{ k.icon }}</mat-icon
              ><span
                ><b>{{ k.label }}</b
                ><span class="hint">{{ k.about }}</span></span
              >
            </button>
          }
          @if (folder()) {
            <span class="hint"
              >It will be saved in a folder called “{{ folder() }}”.</span
            >
          }
          <div class="row">
            <button
              class="solid"
              [disabled]="!bookTitle().trim()"
              (click)="stub.set('Prototype: no book was created.')"
            >
              Create book
            </button>
          </div>
          <p class="stub" role="status">{{ stub() }}</p>
        </section>
        <section>
          <h2>Or explore a sample</h2>
          <p class="hint">A small finished example to poke around in.</p>
          @for (s of samples(); track s.id) {
            <div class="item">
              <div>
                <b>{{ s.title }}</b
                ><span class="hint">{{ s.description }}</span>
              </div>
              <button
                class="pill"
                (click)="stub.set('Prototype: no sample was created.')"
              >
                Try it
              </button>
            </div>
          }
        </section>
      }
      @case ('settings') {
        <section>
          <h2>About you</h2>
          <label
            >Author name (optional)<input
              autocomplete="name"
              [value]="author()"
          /></label>
          <span class="hint"
            >Printed as the author when you export a book that doesn’t name
            one.</span
          >
          <div class="row">
            <button
              class="solid"
              (click)="stub.set('Prototype: nothing was saved.')"
            >
              Save name
            </button>
          </div>
          <p class="stub" role="status">{{ stub() }}</p>
        </section>
        <section>
          <h2>Using Scriba from other devices</h2>
          <p>
            Optional. Scriba uses <b>Tailscale</b>, a private network app, to
            let your phone or laptop reach it.
          </p>
          <div class="item">
            <div>
              <b>Tailscale</b
              ><span class="hint">{{
                tailscale()
                  ? 'Running on this install.'
                  : 'Not available on this install.'
              }}</span>
            </div>
            <span class="badge" [class.on]="tailscale()">{{
              tailscale() ? 'On' : 'Off'
            }}</span>
          </div>
          <div class="item">
            <div>
              <b>Only allow approved accounts</b
              ><span class="hint"
                >When on, only listed Tailscale logins can connect remotely. The
                computer running Scriba is never blocked. With nobody listed,
                remote devices can be locked out.</span
              >
            </div>
            <span class="badge" [class.on]="allowlist()">{{
              allowlist() ? 'On' : 'Off'
            }}</span>
          </div>
        </section>
        <details class="card">
          <summary>Locked out, or a link leaked?</summary>
          <p>
            On the computer that runs Scriba, the setup link is printed at each
            start. The full recovery steps are in the full form below.
          </p>
        </details>
        <details class="card">
          <summary>This browser and version</summary>
          <p class="hint">
            “Sign out this browser” (in the full form) signs out only this
            browser.
          </p>
          <p class="hint">Scriba {{ version() }}</p>
        </details>
      }
    }
  `,
})
export class SetupD {
  readonly page = input.required<string>();
  protected readonly state = inject(PrototypeState);
  protected readonly tuning = TUNING;
  protected readonly kinds = [
    {
      id: 'fiction',
      icon: 'auto_stories',
      label: 'Fiction',
      about: 'Stories and novels, with tools for characters and scenes.',
    },
    {
      id: 'nonfiction',
      icon: 'school',
      label: 'Nonfiction',
      about: 'Arguments, research and sources.',
    },
  ];
  private readonly presets = signal<Preset[]>([]);
  private readonly tools = signal<Tool[]>([]);
  protected readonly samples = signal<
    { id: string; title: string; description: string }[]
  >([]);
  protected readonly tailscale = signal(false);
  protected readonly allowlist = signal(false);
  protected readonly version = signal('');
  protected readonly author = signal('');
  protected readonly picked = signal('');
  protected readonly address = signal('');
  protected readonly apiKey = signal('');
  protected readonly model = signal('');
  protected readonly testing = signal(false);
  protected readonly result = signal<TestResult | undefined>(undefined);
  protected readonly stub = signal('');
  protected readonly bookTitle = signal('');
  protected readonly kind = signal('fiction');
  protected readonly folder = computed(() =>
    this.bookTitle()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64),
  );
  protected readonly choices = computed<Preset[]>(() => [
    ...this.presets(),
    { id: 'custom', label: 'Another server', baseURL: '', keyRequired: false },
  ]);
  protected readonly preset = computed(() =>
    this.choices().find((p) => p.id === this.picked()),
  );
  protected readonly toolGroups = computed(() => {
    const names: Record<string, string> = {
      core: 'Core tools',
      fiction: 'Fiction tools',
      nonfiction: 'Nonfiction tools',
      user: 'Your own tools',
    };
    const origins = [...new Set(this.tools().map((t) => t.origin))].sort(
      (a, b) => Number(b === 'core') - Number(a === 'core'),
    );
    return origins.map((origin) => ({
      origin,
      title: names[origin] ?? origin,
      open: origin === 'core',
      tools: this.tools().filter((t) => t.origin === origin),
    }));
  });

  constructor() {
    effect(() => {
      const page = this.page();
      untracked(() => {
        this.stub.set('');
        void this.load(page);
      });
    });
  }

  protected info(id: string) {
    return CHOICES[id] ?? CHOICES['custom']!;
  }
  protected title(name: string) {
    return humanTitle(name.replace(/_/g, '-'));
  }
  protected output(kind: string) {
    return OUTPUT[kind] ?? kind;
  }

  protected pick(p: Preset) {
    this.picked.set(p.id);
    this.address.set(p.baseURL);
    this.apiKey.set('');
    this.result.set(undefined);
    this.stub.set('');
  }

  protected async test() {
    this.testing.set(true);
    this.result.set(undefined);
    const draft = {
      kind: 'openai-compatible',
      baseURL: this.address(),
      model: this.model(),
      ...Object.fromEntries(TUNING.map((t) => [t.key, t.value])),
      timeout: 15000,
      retries: 0,
    };
    const res = await fetch('/api/providers/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        draft,
        ...(this.apiKey() ? { key: this.apiKey() } : {}),
      }),
    }).catch(() => undefined);
    this.result.set(
      res?.ok
        ? ((await res.json()) as TestResult)
        : {
            ok: false,
            error: {
              message:
                'Check that the address is complete, for example https://example.com/v1.',
            },
          },
    );
    this.testing.set(false);
  }

  private async load(page: string) {
    const get = async <T>(path: string): Promise<T | undefined> => {
      const res = await fetch(path).catch(() => undefined);
      return res?.ok ? ((await res.json()) as T) : undefined;
    };
    if (page === 'providers')
      this.presets.set(
        (await get<{ presets: Preset[] }>('/api/providers/presets'))?.presets ??
          [],
      );
    if (page === 'tools')
      this.tools.set(
        (await get<{ tools: Tool[] }>('/api/tool-registry/tools'))?.tools ?? [],
      );
    if (page === 'projects')
      this.samples.set(
        (await get<{ id: string; title: string; description: string }[]>(
          '/api/project-store/samples',
        )) ?? [],
      );
    if (page === 'settings') {
      this.author.set(
        (await get<{ authorName?: string }>('/api/setup-auth/preferences'))
          ?.authorName ?? '',
      );
      this.tailscale.set(
        (await get<{ available: boolean }>('/api/setup-auth/tailscale/status'))
          ?.available ?? false,
      );
      this.allowlist.set(
        (await get<{ enabled: boolean }>('/api/setup-auth/allowlist'))
          ?.enabled ?? false,
      );
      this.version.set(
        (await get<{ version: string }>('/api/platform/version'))?.version ??
          '',
      );
    }
  }
}
