import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

// SHL-26's tablet check in portrait, at 768 by 1024 and at 600 by 960: the writing view keeps a reading column of
// at least 420 px, the chapters are a row above it, the assistant sits below it, and nothing scrolls sideways.
// Unit line: SHL-26 item 3 (the writing view's rules below 1040 px).

const MIN_READING_WIDTH = 420;
const CH1 = '# One\n\nThe rain began at noon.\n';
const CH2 = '# Two\n\nThe road was long and the light was thin.\n';

const SIZES = [
  { width: 768, height: 1024, project: 'studio-tablet-768' },
  { width: 600, height: 960, project: 'studio-tablet-600' },
] as const;

test.afterAll(async () => {
  for (const { project } of SIZES) {
    await rm(join(process.env.SCRIBA_E2E_LIBRARY!, project), {
      recursive: true,
      force: true,
    });
  }
});

/** The document is no wider than the viewport: nothing scrolls sideways. */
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
async function seed(project: string): Promise<void> {
  const dir = join(process.env.SCRIBA_E2E_LIBRARY!, project);
  await mkdir(join(dir, 'drafts'), { recursive: true });
  await writeFile(
    join(dir, 'project.yaml'),
    `schemaVersion: 1\ntitle: ${project}\ngenrePack: nonfiction\n`,
  );
  await writeFile(join(dir, 'drafts', 'ch1.md'), CH1);
  await writeFile(join(dir, 'drafts', 'ch2.md'), CH2);
}

/** Makes the project active, as its row's Switch button does. The switch opens the project's Home. */
async function activate(page: Page, project: string): Promise<void> {
  await page.goto('/projects');
  await expect(
    page.getByRole('heading', { name: 'Projects', exact: true }),
  ).toBeVisible();
  const row = page.locator('li').filter({
    has: page.locator('code', { hasText: new RegExp(`^${project}$`) }),
  });
  const switchButton = row.getByRole('button', {
    name: 'Switch',
    exact: true,
  });
  await expect(switchButton).toBeVisible();
  await switchButton.click();
  await expect(page).toHaveURL(new RegExp(`/projects/${project}/home$`));
}

for (const { width, height, project } of SIZES) {
  test.describe(`a tablet in portrait (${width} by ${height})`, () => {
    test.use({ viewport: { width, height } });

    test('the reading keeps its width, the chapters are a row above it, and the assistant sits below it', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));

      await seed(project);
      await signIn(page);
      await activate(page, project);

      const continueWriting = page.getByRole('link', {
        name: 'Continue writing',
        exact: true,
      });
      await expect(continueWriting).toBeVisible();
      await continueWriting.click();
      await expect(page).toHaveURL(new RegExp(`/projects/${project}/write$`));

      const reading = page.locator('section.reading');
      const outline = page.getByRole('navigation', {
        name: 'Chapters',
        exact: true,
      });
      const assistant = page.getByRole('complementary', {
        name: 'Assistant',
        exact: true,
      });
      await expect(page.getByText('The rain began at noon.')).toBeVisible();
      await expect(assistant).toBeVisible();

      const readingBox = await reading.boundingBox();
      const outlineBox = await outline.boundingBox();
      const assistantBox = await assistant.boundingBox();
      expect(readingBox).not.toBeNull();
      expect(outlineBox).not.toBeNull();
      expect(assistantBox).not.toBeNull();
      if (!readingBox || !outlineBox || !assistantBox) return;

      // The reading column is wide enough to read, the chapters are above it, and the assistant is below it.
      expect(readingBox.width).toBeGreaterThanOrEqual(MIN_READING_WIDTH);
      expect(outlineBox.y + outlineBox.height).toBeLessThanOrEqual(
        readingBox.y + 1,
      );
      expect(assistantBox.y).toBeGreaterThanOrEqual(
        readingBox.y + readingBox.height - 1,
      );
      await expectNoSidewaysScroll(page);

      // A chapter chip is a pill 44 px tall or less, wider than it is tall, with its number and title apart.
      const chip = outline.getByRole('link', { name: /One/ });
      const chipBox = await chip.boundingBox();
      const numberBox = await chip.locator('.num').boundingBox();
      const titleBox = await chip.locator('.name').boundingBox();
      if (!chipBox || !numberBox || !titleBox) {
        throw new Error('The first chapter chip is not in view.');
      }
      expect(chipBox.height).toBeLessThanOrEqual(44);
      expect(chipBox.width).toBeGreaterThan(chipBox.height);
      expect(
        titleBox.x - (numberBox.x + numberBox.width),
      ).toBeGreaterThanOrEqual(4);

      // A chapter chip opens its chapter.
      await outline.getByRole('link', { name: /Two/ }).click();
      await expect(page).toHaveURL(/\/write\?path=drafts(%2F|\/)ch2\.md$/);
      await expect(
        page.getByText('The road was long and the light was thin.'),
      ).toBeVisible();
      await expectNoSidewaysScroll(page);

      expect(errors).toEqual([]);
    });
  });
}
