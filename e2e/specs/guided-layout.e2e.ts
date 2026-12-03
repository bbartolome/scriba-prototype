import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

// SHL-28 rework, layout and focus: the Writing tools editor beside its preview from 900 px, an opened or saved
// tool brought into view with its detail focused, the picker's kind cards in a row on a landscape phone, and the
// 16 px fields of a phone (the landscape phone included, as the device class in styles.css counts it).
const NEW_TOOL = 'rework_tool';
const BOOK = 'guided-book';
const FIXTURE = fileURLToPath(
  new URL(
    '../../apps/api/test/fixtures/packs/core/tools/cold_open.yaml',
    import.meta.url,
  ),
);

function library(): string {
  return process.env.SCRIBA_E2E_LIBRARY!;
}

function userToolFile(name: string): string {
  return join(library(), '.scriba', 'packs', 'user', 'tools', `${name}.yaml`);
}

/** Signs in as the other e2e specs do: the handshake URL the API wrote to the temp library. */
async function signIn(page: Page): Promise<void> {
  const setupUrl = (
    await readFile(join(library(), '.scriba', 'setup-url'), 'utf8')
  ).trim();
  await page.goto(setupUrl);
}

/** Makes one book and activates it, so the chat page has a project to open. */
async function activateBook(page: Page): Promise<void> {
  const project = join(library(), BOOK);
  await mkdir(project, { recursive: true });
  await writeFile(
    join(project, 'project.yaml'),
    'schemaVersion: 1\ntitle: Guided book\ngenrePack: nonfiction\n',
  );
  await page.goto(`/projects/${BOOK}/switch`);
  const activated = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/project-store/active',
  );
  await page.getByRole('button', { name: 'Switch', exact: true }).click();
  expect((await activated).ok()).toBe(true);
}

// journey.e2e lists the library's books and expects only its own, so this spec's book does not stay behind.
test.afterAll(async () => {
  await rm(join(library(), BOOK), { recursive: true, force: true });
});

test.describe('Writing tools at 1280 by 800', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    // One user tool already exists, so Your own is a group on the page and starts closed.
    const userTools = join(library(), '.scriba', 'packs', 'user', 'tools');
    await mkdir(userTools, { recursive: true });
    await copyFile(FIXTURE, userToolFile('cold_open'));
  });

  test.afterEach(async () => {
    await rm(userToolFile(NEW_TOOL), { force: true });
    await rm(userToolFile('cold_open'), { force: true });
  });

  test('L1 the editor and its live preview sit side by side in a detail wider than the 760 px column', async ({
    page,
  }) => {
    await page.goto('/tools');
    await page
      .locator('section[data-group="core"] li[data-origin="core"] [data-open]')
      .first()
      .click();
    await page.locator('button[data-tab="source"]').click();

    const split = page
      .locator('section[aria-label="Tool detail"] .split')
      .first();
    await expect(split).toBeVisible();
    const columns = await split.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
    );
    expect(columns).toBe(2);
    const tops = await split.evaluate((el) =>
      Array.from(el.children).map((child) =>
        Math.round(child.getBoundingClientRect().top),
      ),
    );
    expect(tops).toHaveLength(2);
    expect(Math.abs(tops[0] - tops[1])).toBeLessThanOrEqual(2);
    const frameWidth = await page
      .locator('app-page-frame')
      .first()
      .evaluate((el) => el.getBoundingClientRect().width);
    expect(frameWidth).toBeGreaterThan(760);
  });

  test('L2 an opened tool brings its detail into view and takes the focus', async ({
    page,
  }) => {
    await page.goto('/tools');
    await page
      .locator('section[data-group="core"] li[data-origin="core"] [data-open]')
      .first()
      .click();
    const detail = page.locator('section[aria-label="Tool detail"]');
    await expect(detail).toBeFocused();
    await expect(detail).toBeInViewport({ ratio: 0.1 });
  });

  test('L3 a saved new tool opens its group, and its detail takes the focus', async ({
    page,
  }) => {
    await page.goto('/tools');
    // Your own is closed until the author opens it (D7); the tool saved there must not be hidden in it.
    const yourOwn = page.locator('section[data-group="user"] details');
    await expect(yourOwn).toBeVisible();
    await expect(yourOwn).not.toHaveAttribute('open');

    await page.locator('[data-new]').click();
    await page.locator('input[data-name]').fill(NEW_TOOL);
    await page.locator('[data-create]').click();
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname ===
          `/api/tool-registry/tools/${NEW_TOOL}/save`,
    );
    await page.locator('section[aria-label="Tool detail"] [data-save]').click();
    expect((await saved).status()).toBe(200);

    await expect(yourOwn).toHaveAttribute('open');
    const savedRow = page.locator(
      `li[data-tool="${NEW_TOOL}"][data-origin="user"]`,
    );
    await expect(savedRow).toBeVisible();
    await expect(
      page.locator('section[aria-label="Tool detail"]'),
    ).toBeFocused();
  });
});

test.describe('a landscape phone (844 by 390)', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test('L4 the kind-of-book cards lay the radio beside the title, and the title field is 16 px', async ({
    page,
  }) => {
    await page.goto('/projects');
    const card = page.locator('label.choice').first();
    await expect(card).toBeVisible();
    expect(
      await card.evaluate((el) => getComputedStyle(el).flexDirection),
    ).toBe('row');
    // The radio sits to the left of the words and level with the first line of them, not above them.
    const radio = await card.locator('input[type="radio"]').boundingBox();
    const words = await card.locator('strong').boundingBox();
    if (!radio || !words) throw new Error('the card has no boxes');
    expect(radio.x).toBeLessThan(words.x);
    expect(
      Math.abs(radio.y + radio.height / 2 - (words.y + words.height / 2)),
    ).toBeLessThan(12);
    // The new-book form comes first on the page; the sample form has a Title field of its own.
    expect(
      await page
        .getByRole('textbox', { name: 'Title', exact: true })
        .first()
        .evaluate((el) => getComputedStyle(el).fontSize),
    ).toBe('16px');
  });

  test('L5 a settings field is 16 px on a landscape phone (the global phone rule reaches it)', async ({
    page,
  }) => {
    await page.goto('/settings');
    const field = page.locator('input[name="authorName"]');
    await expect(field).toBeVisible();
    expect(await field.evaluate((el) => getComputedStyle(el).fontSize)).toBe(
      '16px',
    );
  });

  test('L6 the chat message box is 16 px on a landscape phone', async ({
    page,
  }) => {
    await activateBook(page);
    await page.goto(`/projects/${BOOK}/chat`);
    const box = page.getByRole('textbox', { name: 'Intent', exact: true });
    await expect(box).toBeVisible();
    expect(await box.evaluate((el) => getComputedStyle(el).fontSize)).toBe(
      '16px',
    );
  });
});
