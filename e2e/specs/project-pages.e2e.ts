import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { e2eOrigin } from '../harness/origin.js';

// SHL-29's e2e checks: the project pages (Files, Manuscript, Review, Story maps and an empty book) on a phone
// (390 by 844) and a landscape phone (844 by 390). Every control is at least 44 px tall and every field is 16 px; the
// diff of a long suggestion wraps; a tap on a file shows it first, focused; the empty book's first chapter is written
// by the assistant (the mock scenario write-first-chapter) and accepted in Review. Plan: plans/SHL-29.md, section 3.
// SHL_29_SHOTS names a directory for the screenshots of the last test group; it is unset in a normal run.

const PHONE = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };
const DESKTOP = { width: 1280, height: 800 };
const TOUCH_PX = 44;
const SHOTS = process.env.SHL_29_SHOTS;

const PROJECTS = [
  'shl29-files-portrait',
  'shl29-files-landscape',
  'shl29-manuscript-portrait',
  'shl29-manuscript-landscape',
  'shl29-review-portrait',
  'shl29-review-landscape',
  'shl29-graphs-portrait',
  'shl29-graphs-landscape',
  'shl29-first',
  'shl29-shots',
  'shl29-shots-empty',
];

const CH1 =
  '---\ntitle: Zebra Anthem\nstatus: draft\n---\n\n# One\n\nThe rain began at noon.\n';
const OUTLINE = '# Outline\n\nThe rain began at noon.\n';
const GRAPH = 'chapter-canvas';
const GRAPH_JSON = `${JSON.stringify(
  {
    schemaVersion: 1,
    view: 'recipe',
    name: 'Chapter canvas',
    nodes: [
      {
        id: 'chapter-notes',
        kind: 'input',
        position: { x: 80, y: 120 },
        params: { type: 'text', label: 'Chapter notes' },
      },
      { id: 'draft', kind: 'output', position: { x: 480, y: 120 } },
    ],
    edges: [],
  },
  null,
  2,
)}\n`;

// A paragraph of prose with no break: the length that used to scroll sideways through a phone's diff.
const PROSE = `${'The keeper climbed the stairs every evening, counted the steps aloud, and trimmed the wick before the light went out over the water. '.repeat(
  4,
)}`;

test.afterAll(async () => {
  for (const id of PROJECTS) {
    await rm(join(library(), id), { recursive: true, force: true });
  }
});

function library(): string {
  return process.env.SCRIBA_E2E_LIBRARY!;
}

/** Signs in with the handshake URL the API wrote to the temp library. */
async function signIn(page: Page): Promise<void> {
  const setupUrl = (
    await readFile(join(library(), '.scriba', 'setup-url'), 'utf8')
  ).trim();
  await page.goto(setupUrl);
}

/** Writes a project folder: its project.yaml, a drafts folder (as a new book has), and the given files. */
async function seedBook(
  id: string,
  title: string,
  files: Record<string, string> = {},
): Promise<string> {
  const folder = join(library(), id);
  await mkdir(join(folder, 'drafts'), { recursive: true });
  await writeFile(
    join(folder, 'project.yaml'),
    `schemaVersion: 1\ntitle: ${title}\ngenrePack: nonfiction\n`,
  );
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), text);
  }
  return folder;
}

/** Makes the project active through its row on Your books, as the Shell's switch does. */
async function activate(page: Page, id: string): Promise<void> {
  await page.goto('/projects');
  await expect(
    page.getByRole('heading', { name: 'Your books', exact: true }),
  ).toBeVisible();
  const row = page.locator('li').filter({
    has: page.locator('code', { hasText: new RegExp(`^${id}$`) }),
  });
  // The row shows Open now once the project is active, and an Open button until then.
  const open = row.getByRole('button', { name: /^Open / });
  await expect(open.or(row.getByText('Open now'))).toBeVisible();
  if (await open.isVisible()) {
    await open.click();
  } else {
    await page.goto(`/projects/${id}/home`);
  }
  await expect(page).toHaveURL(new RegExp(`/projects/${id}/home$`));
}

/** The document is no wider than the viewport: nothing scrolls sideways. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Visible, enabled, and fully inside the viewport after it is scrolled into view. */
async function expectReachable(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  await expect(locator).toBeEnabled();
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeInViewport({ ratio: 1 });
}

interface Control {
  readonly label: string;
  readonly height: number;
  readonly fontSize: number;
  readonly field: boolean;
}

/**
 * Every visible control under a page's host: buttons, Material link buttons, button toggles, selects, textareas and
 * text fields, with their height and font size. A canvas node (inside vflow) is not a page control, and a toggle's own
 * button is measured through its toggle.
 */
function controlsOf(page: Page, host: string): Promise<Control[]> {
  return page.evaluate((selector) => {
    const root = document.querySelector(selector);
    if (!root) return [];
    const fields =
      'select, textarea, input:not([type=checkbox]):not([type=radio]):not([type=range])';
    const found: Control[] = [];
    for (const element of root.querySelectorAll<HTMLElement>(
      `button, a.mat-mdc-button-base, mat-button-toggle, ${fields}`,
    )) {
      // A canvas node is not a page control; a toggle's own button is measured through its toggle.
      if (element.closest('vflow')) continue;
      if (
        element.tagName === 'BUTTON' &&
        element.closest('mat-button-toggle')
      ) {
        continue;
      }
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const label =
        element.getAttribute('aria-label') ||
        element.textContent?.trim() ||
        element.id ||
        element.tagName.toLowerCase();
      found.push({
        label,
        height: Math.round(box.height),
        fontSize: parseFloat(getComputedStyle(element).fontSize),
        field: /^(SELECT|TEXTAREA|INPUT)$/.test(element.tagName),
      });
    }
    return found;
  }, host);
}

/** The controls shorter than the touch target, or the fields smaller than 16 px, as readable lines. */
function misses(controls: readonly Control[], checkFont: boolean): string[] {
  return controls.flatMap((control) => {
    const lines: string[] = [];
    if (control.height < TOUCH_PX) {
      lines.push(`${control.label}: ${control.height} px tall`);
    }
    // The 16 px rule is for fields: a button's label is Material's 14 px label size.
    if (checkFont && control.field && control.fontSize < 16) {
      lines.push(`${control.label}: ${control.fontSize} px text`);
    }
    return lines;
  });
}

function hashOf(text: string): string {
  return `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`;
}

/** A pending change of one draft: a valid pendingChangeSchema record, open, with no conflict. */
function pendingRecord(
  projectId: string,
  id: string,
  path: string,
  base: string,
  proposed: string,
): Record<string, unknown> {
  const now = '2026-11-14T09:00:00Z';
  return {
    id,
    projectId,
    targetPath: path,
    kind: 'modify',
    diff: '',
    capturedBase: { hash: hashOf(base), content: base },
    proposed,
    origin: { kind: 'agent-run', runId: 'run-prose' },
    status: 'pending',
    conflict: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Errors of the page, collected for the whole test. */
function collectErrors(page: Page): Error[] {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  return errors;
}

for (const [name, viewport] of [
  ['390 by 844', PHONE],
  ['844 by 390, a landscape phone', LANDSCAPE],
] as const) {
  test.describe(`on a phone at ${name}`, () => {
    test.use({ viewport });

    test('Files: every control is 44 px and every field 16 px; a tap on a file shows it first and focused', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors = collectErrors(page);
      const id = `shl29-files-${viewport.width === PHONE.width ? 'portrait' : 'landscape'}`;
      await seedBook(id, 'Files phone', {
        'drafts/ch1.md': CH1,
        'sources/outline.md': OUTLINE,
      });
      await signIn(page);
      await activate(page, id);
      await page.goto(`/projects/${id}/files`);
      const tree = page.locator('ul[aria-label="Project files"]');
      await expect(
        tree.getByRole('link', { name: 'outline.md' }),
      ).toBeVisible();

      expect(misses(await controlsOf(page, 'app-files-page'), true)).toEqual(
        [],
      );
      const rowHeights = await tree
        .locator('a')
        .evaluateAll((links) =>
          links.map((link) => Math.round(link.getBoundingClientRect().height)),
        );
      expect(rowHeights.length).toBeGreaterThan(0);
      expect(Math.min(...rowHeights)).toBeGreaterThanOrEqual(TOUCH_PX);
      await expectNoSidewaysScroll(page);

      // The tap: the file is above the list, focused, and on screen. Reading only, with no editor on a phone.
      await tree.getByRole('link', { name: 'outline.md', exact: true }).click();
      const preview = page.locator('app-files-page section.preview');
      await expect(preview).toHaveClass(/open/);
      await expect(preview).toBeFocused();
      await expect(preview).toBeInViewport();
      await expect(
        page.getByText(
          'Reading only on a phone. Edit on a tablet or computer.',
        ),
      ).toBeVisible();
      await expect(page.locator('app-editor-layout')).toHaveCount(0);
      await expect(
        page.getByRole('heading', { name: 'Outline' }),
      ).toBeVisible();
      await expectNoSidewaysScroll(page);

      // The way back: All files closes the file, and the focus returns to the list.
      const back = page.getByRole('link', { name: 'All files', exact: true });
      await expectReachable(back);
      await back.click();
      await expect(preview).not.toHaveClass(/open/);
      await expect(tree).toBeFocused();

      // An open draft shows its version history, and that reads above the list (SHL-29 rework): the file, its
      // history, then the list.
      await tree.getByRole('link', { name: 'ch1.md', exact: true }).click();
      const history = page.locator('app-files-page app-version-history');
      await expect(
        history.getByRole('heading', { name: 'Version history', exact: true }),
      ).toBeVisible();
      const top = async (locator: Locator): Promise<number> =>
        (await locator.boundingBox())?.y ?? Number.NaN;
      // In landscape the three share a row, so the order is checked as the tops: none is below the list's top.
      expect(await top(preview)).toBeLessThanOrEqual(await top(history));
      expect(await top(history)).toBeLessThanOrEqual(await top(tree));
      expect(errors).toEqual([]);
    });

    test('Manuscript: every control is 44 px and every field 16 px', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors = collectErrors(page);
      const id = `shl29-manuscript-${viewport.width === PHONE.width ? 'portrait' : 'landscape'}`;
      await seedBook(id, 'Manuscript phone', {
        'drafts/ch1.md': CH1,
        'drafts/ch2.md': '# Two\n\nThe road was long.\n',
      });
      await signIn(page);
      await activate(page, id);
      await page.goto(`/projects/${id}/manuscript`);
      await expect(
        page.getByRole('heading', { name: 'Manuscript', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Run preflight', exact: true }),
      ).toBeVisible();

      expect(
        misses(await controlsOf(page, 'app-manuscript-page'), true),
      ).toEqual([]);
      await expectNoSidewaysScroll(page);
      expect(errors).toEqual([]);
    });

    test('Review: every control is 44 px; a long suggestion wraps; the heading has a title and a date, and no raw id', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors = collectErrors(page);
      const id = `shl29-review-${viewport.width === PHONE.width ? 'portrait' : 'landscape'}`;
      const base = `${PROSE}\n`;
      const proposed = `${PROSE.replace('keeper', 'lighthouse keeper')}\n`;
      const folder = await seedBook(id, 'Review phone', {
        'drafts/ch1.md': base,
      });
      await mkdir(join(folder, '.scriba', 'pending'), { recursive: true });
      await writeFile(
        join(folder, '.scriba', 'pending', '20261114T090000000Z-000001.json'),
        JSON.stringify(
          pendingRecord(
            id,
            '20261114T090000000Z-000001',
            'drafts/ch1.md',
            base,
            proposed,
          ),
        ),
      );
      await signIn(page);
      await activate(page, id);
      await page.goto(`/projects/${id}/review`);

      const group = page.locator('app-review-page section').first();
      const heading = group.locator('h3');
      await expect(heading).toContainText('Assistant suggestions');
      await expect(heading.locator('time')).toHaveAttribute(
        'datetime',
        '2026-11-14T09:00:00Z',
      );
      await expect(heading).not.toContainText('run-prose');
      await expect(group.locator('.source small')).toHaveText('Run run-prose');

      await group.getByRole('button', { name: 'Open', exact: true }).click();
      await expect(
        page.locator('app-review-page .cm-content.cm-lineWrapping').first(),
      ).toBeVisible();
      expect(misses(await controlsOf(page, 'app-review-page'), false)).toEqual(
        [],
      );

      // Every line of the diff wraps inside its scroller: no scroller is wider than its box.
      const overflow = await page
        .locator('app-review-page .cm-scroller')
        .evaluateAll((scrollers) =>
          scrollers.map(
            (scroller) => scroller.scrollWidth - scroller.clientWidth,
          ),
        );
      expect(overflow.length).toBeGreaterThan(0);
      for (const px of overflow) expect(px).toBeLessThanOrEqual(1);
      await expectNoSidewaysScroll(page);

      await expectReachable(
        group.getByRole('button', { name: 'Accept', exact: true }),
      );
      expect(errors).toEqual([]);
    });

    test('Story maps: the list and the larger-screen page keep 44 px controls', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors = collectErrors(page);
      const id = `shl29-graphs-${viewport.width === PHONE.width ? 'portrait' : 'landscape'}`;
      const folder = await seedBook(id, 'Story maps phone');
      await mkdir(join(folder, 'graphs'), { recursive: true });
      await writeFile(join(folder, 'graphs', `${GRAPH}.json`), GRAPH_JSON);
      await signIn(page);
      await activate(page, id);

      // On a phone the list is read only: the story maps are listed, and the create form is for a larger screen.
      await page.goto(`/projects/${id}/graphs`);
      const row = page.locator('app-graph-list-page a').first();
      await expectReachable(row);
      expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(
        TOUCH_PX,
      );
      await expect(
        page.getByRole('button', { name: 'Create', exact: true }),
      ).toHaveCount(0);
      expect(
        misses(await controlsOf(page, 'app-graph-list-page'), true),
      ).toEqual([]);
      await expectNoSidewaysScroll(page);

      // The canvas needs a tablet or larger: on a phone the URL shows the larger-screen page, whose link is a button.
      await page.goto(`/projects/${id}/graphs/${GRAPH}`);
      await expect(
        page.getByRole('heading', { name: 'This page needs a larger screen' }),
      ).toBeVisible();
      expect(misses(await controlsOf(page, 'app-larger-screen'), true)).toEqual(
        [],
      );
      await expectNoSidewaysScroll(page);
      expect(errors).toEqual([]);
    });
  });
}

// The screenshots of the review (SHL_29_SHOTS): files, manuscript, review with a suggestion open, the story maps list,
// the canvas, and an empty book's Home and writing view, in light and dark, at a phone and a desktop. Each image is a
// full page.
for (const scheme of ['light', 'dark'] as const) {
  for (const [size, viewport] of [
    ['390x844', PHONE],
    ['1280x800', DESKTOP],
  ] as const) {
    test.describe(`screenshots ${scheme} ${size}`, () => {
      test.use({ viewport, colorScheme: scheme });
      test.skip(!SHOTS, 'SHL_29_SHOTS is unset: no screenshots');

      test('the project pages and the empty book', async ({ page }) => {
        test.setTimeout(240_000);
        const id = 'shl29-shots';
        const folder = await seedBook(id, 'The Lamp Keepers', {
          'drafts/arrival.md': `# Arrival\n\n${PROSE}\n`,
          'drafts/tides.md': '# Tides\n\nThe water came in twice a day.\n',
          'sources/outline.md': OUTLINE,
        });
        await mkdir(join(folder, 'graphs'), { recursive: true });
        await writeFile(join(folder, 'graphs', `${GRAPH}.json`), GRAPH_JSON);
        const base = `# Arrival\n\n${PROSE}\n`;
        const proposed = `# Arrival\n\n${PROSE.replace('keeper', 'lighthouse keeper')}\n`;
        await mkdir(join(folder, '.scriba', 'pending'), { recursive: true });
        await writeFile(
          join(folder, '.scriba', 'pending', '20261114T090000000Z-000001.json'),
          JSON.stringify(
            pendingRecord(
              id,
              '20261114T090000000Z-000001',
              'drafts/arrival.md',
              base,
              proposed,
            ),
          ),
        );
        await seedBook('shl29-shots-empty', 'The Empty Book');
        await signIn(page);
        const shot = (name: string) =>
          // Animations are finished first, so a control's check mark is not caught mid-transition.
          page.screenshot({
            path: join(SHOTS!, `${name}-${size}-${scheme}.png`),
            fullPage: true,
            animations: 'disabled',
          });

        await activate(page, id);
        await page.goto(`/projects/${id}/files?path=drafts%2Farrival.md`);
        await expect(
          page.getByRole('heading', { name: 'Files' }),
        ).toBeVisible();
        await expect(
          page.locator('app-markdown-preview h1').first(),
        ).toBeVisible();
        await shot('files');

        await page.goto(`/projects/${id}/manuscript`);
        await expect(
          page.getByRole('heading', { name: 'Manuscript', exact: true }),
        ).toBeVisible();
        await shot('manuscript');

        await page.goto(`/projects/${id}/review`);
        await page
          .locator('app-review-page section')
          .first()
          .getByRole('button', { name: 'Open', exact: true })
          .click();
        await expect(
          page.locator('app-review-page .cm-content').first(),
        ).toBeVisible();
        await shot('review-open');

        await page.goto(`/projects/${id}/graphs`);
        // Create is for a tablet or larger, so the story map row is the wait at both sizes.
        await expect(
          page.locator('app-graph-list-page a').first(),
        ).toBeVisible();
        await shot('story-maps');

        // The canvas's palette, controls and canvas, as a user sees them (SHL-29 rework). A phone has no canvas page
        // (the story maps are for a tablet or larger), so the shot is at the desktop size only.
        if (size === '1280x800') {
          await page.goto(`/projects/${id}/graphs/${GRAPH}`);
          await expect(
            page.locator('[data-node="chapter-notes"]'),
          ).toBeVisible();
          await shot('canvas');
        }

        await activate(page, 'shl29-shots-empty');
        await expect(
          page.getByText('Your book has no chapters yet.', { exact: false }),
        ).toBeVisible();
        // No model is connected here, so the readiness check settles on the AI models line before the shot.
        // The check can take several seconds, so this wait is longer than the default.
        await expect(
          page.getByText('The assistant needs an AI model first.'),
        ).toBeVisible({ timeout: 20_000 });
        await shot('empty-home');
        await page.goto(`/projects/shl29-shots-empty/write`);
        await expect(
          page.getByText('This book has no chapters to read yet.'),
        ).toBeVisible();
        await shot('empty-writing');
      });
    });
  }
}

// Runs last: this test makes a mock model the app default, which stays on the API for the rest of the run, and the
// screenshots above need the assistant not connected.
test.describe('an empty book, on a phone', () => {
  test.use({ viewport: PHONE });

  test('Home and the writing view say what to do; the assistant writes the first chapter, accepted in Review', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    const id = 'shl29-first';
    const folder = await seedBook(id, 'First book');
    await signIn(page);
    await activate(page, id);

    // Home: the next step is the assistant's first chapter, accepted in Review, not the files page.
    await expect(
      page.getByText('Your book has no chapters yet.', { exact: false }),
    ).toBeVisible();
    await expect(
      page
        .locator('app-home-page')
        .getByRole('link', { name: 'Edit pages and notes' }),
    ).toHaveCount(0);
    const ask = page.getByRole('link', { name: 'Ask for the first chapter' });
    await expectReachable(ask);
    await expect(ask).toHaveAttribute(
      'href',
      `/projects/${id}/write?ask=first-chapter`,
    );
    expect(misses(await controlsOf(page, 'app-home-page'), true)).toEqual([]);

    // A model at the mock scenario, made the app default, as the journey spec does (it never reaches a real model).
    const mock = process.env.SCRIBA_E2E_MOCK_URL!;
    const created = await page.request.post('/api/providers', {
      headers: { origin: e2eOrigin },
      data: {
        label: 'Mock first chapter',
        kind: 'openai-compatible',
        baseURL: `${mock}/scenario/write-first-chapter/v1`,
        model: 'mock-model',
        temperature: 0.7,
        contextSize: 64000,
        maxTokens: 4096,
        timeout: 120000,
        retries: 2,
      },
    });
    expect(created.status()).toBe(201);
    const { id: providerId } = (await created.json()) as { id: string };
    const defaulted = await page.request.post('/api/providers/app-default', {
      headers: { origin: e2eOrigin },
      data: { providerId, model: 'mock-model' },
    });
    expect(defaulted.status()).toBe(200);

    // Home's link: the request is in the message box when the writing view opens, and the author sends it. The page
    // is loaded again first, so Home reads the model that was just made the default.
    await page.goto(`/projects/${id}`);
    await page.getByRole('link', { name: 'Ask for the first chapter' }).click();
    const intent = page.getByRole('textbox', { name: 'Intent', exact: true });
    await expect(intent).toHaveValue(
      /^Write the first chapter of "First book" as a new Markdown file in the drafts folder/,
    );
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(
      page.getByRole('region', { name: 'Messages', exact: true }),
    ).toContainText('I wrote the first chapter.', { timeout: 30_000 });

    // The agent proposed a new file in drafts/, which nothing saves until it is accepted.
    await expect
      .poll(
        async () => {
          const reply = await page.request.get(
            `/api/project-store/projects/${id}/pending`,
          );
          const body = (await reply.json()) as {
            changes: {
              targetPath: string;
              kind: string;
              capturedBase: unknown;
            }[];
          };
          return body.changes.map((change) => ({
            path: change.targetPath,
            kind: change.kind,
            base: change.capturedBase,
          }));
        },
        { timeout: 30_000 },
      )
      .toEqual([{ path: 'drafts/chapter-one.md', kind: 'create', base: null }]);
    expect(existsSync(join(folder, 'drafts', 'chapter-one.md'))).toBe(false);

    // Review: accept it, and the file is written.
    await page.goto(`/projects/${id}/review`);
    const row = page.locator('li').filter({
      has: page.locator('code', { hasText: /^drafts\/chapter-one\.md$/ }),
    });
    await row.getByRole('button', { name: 'Open', exact: true }).click();
    await row.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(
      page.getByText('No open changes.', { exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => existsSync(join(folder, 'drafts', 'chapter-one.md')))
      .toBe(true);
    expect(
      await readFile(join(folder, 'drafts', 'chapter-one.md'), 'utf8'),
    ).toContain('The lamp was lit at dusk');

    // Home now counts the chapter.
    await page.goto(`/projects/${id}/home`);
    await expect(page.getByText(/· 1 chapter/)).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
});
