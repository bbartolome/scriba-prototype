import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Locator } from '@playwright/test';

// PST-09's criterion 2 (unit line 30): at 390 by 844, every action of the book picker is reachable and
// the page does not scroll sideways. SHL-28 moved the picker to "Your books" (a guided new-book form, then
// the sample list); the criterion still holds. Plan: plans/PST-09.md, section 3 step 7 (test E2).
test.use({ viewport: { width: 390, height: 844 } });

/** Visible, enabled, and fully inside the viewport after it is scrolled into view. */
async function expectReachable(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  await expect(locator).toBeEnabled();
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeInViewport({ ratio: 1 });
}

test('the book picker fits 390 by 844 and every action is reachable', async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  // Signs in as setup-phone.e2e.ts does: the handshake URL the API wrote to the temp library.
  const library = process.env.SCRIBA_E2E_LIBRARY!;
  const setupUrl = (
    await readFile(join(library, '.scriba', 'setup-url'), 'utf8')
  ).trim();
  await page.goto(setupUrl);

  // Its own fixtures, so the run does not depend on the journey's folders: a valid book (ok, not
  // active, so nothing activates it) and a folder with no project.yaml (importable).
  await mkdir(join(library, 'phone-ok'), { recursive: true });
  await writeFile(
    join(library, 'phone-ok', 'project.yaml'),
    'schemaVersion: 1\ntitle: Phone book\ngenrePack: nonfiction\n',
  );
  await mkdir(join(library, 'phone-loose'), { recursive: true });
  await writeFile(join(library, 'phone-loose', 'notes.md'), 'Loose notes.\n');

  await page.goto('/projects');
  // The page heading is the h1; "Your books" is also the h2 of the list, so the level is named.
  await expect(
    page.getByRole('heading', { name: 'Your books', exact: true, level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('This page needs a larger screen')).toHaveCount(
    0,
  );

  const row = (id: string): Locator =>
    page.locator('li').filter({
      has: page.locator('code', { hasText: new RegExp(`^${id}$`) }),
    });
  await expectReachable(
    row('phone-ok').getByRole('button', {
      name: 'Open Phone book',
      exact: true,
    }),
  );
  await expectReachable(
    row('phone-loose').getByRole('button', {
      name: 'Import phone-loose',
      exact: true,
    }),
  );

  // The new-book form: its title, both kinds as choices, and its advanced fields under More options.
  const newBook = page.getByRole('form', {
    name: 'Start a new book',
    exact: true,
  });
  await expectReachable(
    newBook.getByRole('textbox', { name: 'Title', exact: true }),
  );
  await expectReachable(newBook.getByRole('radio', { name: /^Fiction/ }));
  await expectReachable(newBook.getByRole('radio', { name: /^Nonfiction/ }));
  await newBook.getByText('More options', { exact: true }).click();
  await expectReachable(
    newBook.getByRole('textbox', {
      name: 'Folder name (optional)',
      exact: true,
    }),
  );
  await expectReachable(
    newBook.getByRole('textbox', {
      name: 'Genre pack (advanced)',
      exact: true,
    }),
  );
  await expectReachable(
    newBook.getByRole('button', { name: 'Create book', exact: true }),
  );
  // Nothing is submitted: the form is only filled in and inspected.

  const sample = page.getByRole('region', { name: 'Nonfiction', exact: true });
  const startSample = sample.getByRole('button', {
    name: 'Start from this sample: Nonfiction',
    exact: true,
  });
  await expectReachable(startSample);
  await startSample.click();
  await expectReachable(
    sample.getByRole('textbox', { name: 'Folder name', exact: true }),
  );
  await expectReachable(
    sample.getByRole('textbox', { name: 'Title', exact: true }),
  );
  await expectReachable(
    sample.getByRole('button', { name: 'Create from sample', exact: true }),
  );
  // Nothing is submitted: the form is only opened.

  const documentFits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(documentFits).toBe(true);
  expect(errors).toEqual([]);
});
