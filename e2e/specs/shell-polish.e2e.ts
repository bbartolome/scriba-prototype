import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// SHL-18's criterion 2 (unit line 21): the documented shortcuts open Go anywhere, move between places and trigger
// save in the editor. Plan: plans/SHL-18.md, section 4, test T2; the places and their order are SHL-25's
// (plans/SHL-25.md). The config's desktop viewport applies. Each run seeds its own library project and rewrites
// its file, so the order of the tests does not matter.

const PROJECT = 'polish-book';
const FILE = 'drafts/ch01.md';
const BEFORE = '# Polish book\n\nSaved text.\n';
const WRITE_PATH = `/api/project-store/projects/${PROJECT}/file/write`;
/** The Go anywhere palette, a dialog in the document body. */
const palette = (page: Page) =>
  page.getByRole('dialog', { name: 'Go anywhere', exact: true });

/** Signs in, seeds the project and its file, activates the project, and opens the editor layout. */
async function openEditor(page: Page): Promise<string> {
  const library = process.env.SCRIBA_E2E_LIBRARY!;
  const setupUrl = (
    await readFile(join(library, '.scriba', 'setup-url'), 'utf8')
  ).trim();
  await page.goto(setupUrl);

  const project = join(library, PROJECT);
  await mkdir(join(project, 'drafts'), { recursive: true });
  await writeFile(
    join(project, 'project.yaml'),
    'schemaVersion: 1\ntitle: Polish book\ngenrePack: nonfiction\n',
  );
  await writeFile(join(project, FILE), BEFORE);

  // The switch page POSTs the activation when its Switch button is clicked (setup, not part of the criterion).
  await page.goto(`/projects/${PROJECT}/switch`);
  const activated = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/project-store/active',
  );
  await page.getByRole('button', { name: 'Switch', exact: true }).click();
  expect((await activated).ok()).toBe(true);

  await page.goto(
    `/core-gate?projectId=${PROJECT}&path=${encodeURIComponent(FILE)}`,
  );
  await expect(
    page.getByRole('textbox', { name: `Markdown source for ${FILE}` }),
  ).toBeVisible();
  return join(project, FILE);
}

test('criterion 2: Documented shortcuts open Go anywhere, move between places and trigger save in the editor.', async ({
  page,
}) => {
  const file = await openEditor(page);

  // The About panel documents the shortcuts: Ctrl+K, Alt+[ and Alt+], and Ctrl+S.
  const shortcuts = page.locator('app-about-panel ul');
  await expect(shortcuts).toContainText('Ctrl+K');
  await expect(shortcuts).toContainText('Alt+[ and Alt+]');
  await expect(shortcuts).toContainText('Ctrl+S');

  // Save: type in the editor and press Ctrl+S before the 1500 ms debounce fires.
  const editor = page.getByRole('textbox', {
    name: `Markdown source for ${FILE}`,
  });
  await editor.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' typed');
  const written = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === WRITE_PATH,
  );
  await page.keyboard.press('Control+s');
  expect((await written).ok()).toBe(true);
  expect(await readFile(file, 'utf8')).toBe(BEFORE + ' typed');

  // Leave the editor, so the shortcuts are sent to the page and not to the editor.
  await page.getByRole('heading', { name: 'Core gate' }).click();

  // Ctrl+K opens Go anywhere, and Escape closes it.
  await page.keyboard.press('Control+k');
  await expect(palette(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(palette(page)).toHaveCount(0);

  // The places are the open book's, then the app's, in route-table order. The Core gate page is not a place,
  // so Alt+[ goes to the last place (About and shortcuts) and Alt+] to the first (Home: what to do next).
  await page.keyboard.press('Alt+BracketLeft');
  await expect(page).toHaveURL(/\/about$/);
  await page.keyboard.press('Alt+BracketRight');
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/home$`));
  await page.keyboard.press('Alt+BracketRight');
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/write$`));
  await page.keyboard.press('Alt+BracketRight');
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/chat$`));
  await page.keyboard.press('Alt+BracketRight');
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/review$`));
  await page.keyboard.press('Alt+BracketLeft');
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/chat$`));
});
