import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

// SHL-26's computer check at 1280 by 800: the writing view has the outline, the reading and the assistant as three
// columns, and the assistant is a column that scrolls within the window's height (the page does not scroll for it).
// Unit line: SHL-26 item 7 (the assistant column's own scroll).

const PROJECT = 'studio-desktop';
const CH1 = '# One\n\nThe rain began at noon.\n';
const CH2 = '# Two\n\nThe road was long and the light was thin.\n';

test.use({ viewport: { width: 1280, height: 800 } });

test.afterAll(async () => {
  await rm(join(process.env.SCRIBA_E2E_LIBRARY!, PROJECT), {
    recursive: true,
    force: true,
  });
});

/** The document is no wider than the window: nothing scrolls sideways. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Signs in with the handshake URL the API wrote to the temp library. */
async function signIn(page: Page): Promise<void> {
  const library = process.env.SCRIBA_E2E_LIBRARY!;
  const setupUrl = (
    await readFile(join(library, '.scriba', 'setup-url'), 'utf8')
  ).trim();
  await page.goto(setupUrl);
}

/** Seeds a nonfiction book with two chapters. */
async function seed(): Promise<void> {
  const dir = join(process.env.SCRIBA_E2E_LIBRARY!, PROJECT);
  await mkdir(join(dir, 'drafts'), { recursive: true });
  await writeFile(
    join(dir, 'project.yaml'),
    `schemaVersion: 1\ntitle: ${PROJECT}\ngenrePack: nonfiction\n`,
  );
  await writeFile(join(dir, 'drafts', 'ch1.md'), CH1);
  await writeFile(join(dir, 'drafts', 'ch2.md'), CH2);
}

/** Makes the project active, as its row's Switch button does, or opens its Home when it already is. */
async function activate(page: Page): Promise<void> {
  await page.goto('/projects');
  await expect(
    page.getByRole('heading', { name: 'Projects', exact: true }),
  ).toBeVisible();
  const row = page.locator('li').filter({
    has: page.locator('code', { hasText: new RegExp(`^${PROJECT}$`) }),
  });
  const switchButton = row.getByRole('button', {
    name: 'Switch',
    exact: true,
  });
  await expect(switchButton.or(row.getByText(/\bActive\b/))).toBeVisible();
  if (await switchButton.isVisible()) {
    await switchButton.click();
  } else {
    await page.goto(`/projects/${PROJECT}/home`);
  }
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/home$`));
}

test('SHL-26 computer: the assistant is a column that scrolls in the window height, and nothing scrolls sideways', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  await seed();
  await signIn(page);
  await activate(page);

  const continueWriting = page.getByRole('link', {
    name: 'Continue writing',
    exact: true,
  });
  await expect(continueWriting).toBeVisible();
  await continueWriting.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/write$`));

  const assistant = page.getByRole('complementary', {
    name: 'Assistant',
    exact: true,
  });
  await expect(assistant).toBeVisible();
  await expect(page.getByText('The rain began at noon.')).toBeVisible();

  // The column is no taller than the window less the top bar, and it scrolls itself when its messages are longer.
  const style = await assistant.evaluate((element) => {
    const computed = getComputedStyle(element);
    return { overflowY: computed.overflowY, maxHeight: computed.maxHeight };
  });
  expect(style.overflowY).toBe('auto');
  expect(style.maxHeight).toBe(`${800 - 88}px`);

  // The reading has its outline beside it, and the page does not scroll sideways.
  await expect(
    page.getByRole('navigation', { name: 'Chapters', exact: true }),
  ).toBeVisible();
  await expectNoSidewaysScroll(page);

  expect(errors).toEqual([]);
});
