import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from '@playwright/test';

// SHL-26's e2e check at 390 by 844: the project Home is the page a switch opens, its Continue writing button
// opens the writing view, the chapters are a row of chips, the assistant opens as a sheet and closes, and
// neither page scrolls sideways. Unit line: SHL-26, the phone criteria (A.3) and the e2e spec.
test.use({ viewport: { width: 390, height: 844 } });

const PROJECT = 'studio-phone';
const TITLE = 'Studio phone';
const CH1 =
  '---\ntitle: Zebra Anthem\nstatus: draft\n---\n\n# One\n\nThe rain began at noon.\n';
const CH2 = '# Two\n\nThe road was long and the light was thin.\n';

test.afterAll(async () => {
  await rm(join(process.env.SCRIBA_E2E_LIBRARY!, PROJECT), {
    recursive: true,
    force: true,
  });
});

/** Visible, enabled, and fully inside the viewport after it is scrolled into view. */
async function expectReachable(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  await expect(locator).toBeEnabled();
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeInViewport({ ratio: 1 });
}

/** The document is no wider than the phone: nothing scrolls sideways. */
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

/** Seeds a nonfiction book with two chapters, one of them with front matter. */
async function seed(project: string): Promise<void> {
  await mkdir(join(project, 'drafts'), { recursive: true });
  await writeFile(
    join(project, 'project.yaml'),
    `schemaVersion: 1\ntitle: ${TITLE}\ngenrePack: nonfiction\n`,
  );
  await writeFile(join(project, 'drafts', 'ch1.md'), CH1);
  await writeFile(join(project, 'drafts', 'ch2.md'), CH2);
}

/** Makes the project active, as its row's Open button does. The switch opens the project's Home. */
async function activate(page: Page): Promise<void> {
  await page.goto('/projects');
  await expect(
    page.getByRole('heading', { name: 'Your books', exact: true }),
  ).toBeVisible();
  const row = page.locator('li').filter({
    has: page.locator('code', { hasText: new RegExp(`^${PROJECT}$`) }),
  });
  // The row shows Open now once the active project is read, and until then it has an Open button. An earlier test
  // of this file may have made the project active already, and then it has no Open button.
  const switchButton = row.getByRole('button', { name: /^Open / });
  await expect(switchButton.or(row.getByText('Open now'))).toBeVisible();
  if (await switchButton.isVisible()) {
    await expectReachable(switchButton);
    await switchButton.click();
  } else {
    await page.goto(`/projects/${PROJECT}/home`);
  }
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/home$`));
}

test('SHL-26 phone: Home, the writing view and the assistant sheet at 390 by 844', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  await seed(join(process.env.SCRIBA_E2E_LIBRARY!, PROJECT));
  await signIn(page);
  await activate(page);

  await test.step('Home says what to do next', async () => {
    await expect(
      page.getByRole('heading', { name: TITLE, exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/· 2 chapters/)).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'What to do next', exact: true }),
    ).toBeVisible();
    // The five steps are links, and steps 4 and 5 are never done.
    await expect(page.locator('ol li a.step')).toHaveCount(5);
    await expect(
      page.getByRole('link', { name: /Connect your AI model/ }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Export your book/ }),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  await test.step('Continue writing opens the writing view on a phone', async () => {
    const continueWriting = page.getByRole('link', {
      name: 'Continue writing',
      exact: true,
    });
    await expectReachable(continueWriting);
    await continueWriting.click();
    await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/write$`));

    // The phone opens a chapter for reading: Edit this page is offered, and Focus is not.
    await expect(
      page.getByRole('link', { name: 'Edit this page', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Focus', exact: true }),
    ).toHaveCount(0);

    const chapters = page.getByRole('navigation', {
      name: 'Chapters',
      exact: true,
    });
    await expect(chapters.locator('a[aria-current="page"]')).toContainText(
      'One',
    );
    await expect(page.getByText('The rain began at noon.')).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  await test.step('a chapter chip opens that chapter', async () => {
    const chapters = page.getByRole('navigation', {
      name: 'Chapters',
      exact: true,
    });
    const second = chapters.getByRole('link', { name: /Two/ });
    await expectReachable(second);
    await second.click();
    await expect(page).toHaveURL(/\/write\?path=drafts(%2F|\/)ch2\.md$/);
    await expect(
      page.getByText('The road was long and the light was thin.'),
    ).toBeVisible();
    await expect(second).toHaveAttribute('aria-current', 'page');
    await expectNoSidewaysScroll(page);
  });

  await test.step('Ask opens the assistant as a sheet, and Escape closes it', async () => {
    const ask = page.getByRole('button', { name: 'Ask', exact: true });
    await expectReachable(ask);
    await ask.click();

    const sheet = page.getByRole('dialog', { name: 'Assistant', exact: true });
    await expect(sheet).toBeVisible();
    await expect(
      sheet.getByRole('button', { name: 'Close', exact: true }),
    ).toBeFocused();
    await expectNoSidewaysScroll(page);

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(ask).toBeFocused();
  });

  await test.step('Close and the backdrop each close the sheet', async () => {
    const ask = page.getByRole('button', { name: 'Ask', exact: true });
    const sheet = page.getByRole('dialog', { name: 'Assistant', exact: true });

    await ask.click();
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toBeHidden();

    await ask.click();
    await expect(sheet).toBeVisible();
    // The backdrop covers the page above the sheet, below the top bar.
    await page.mouse.click(195, 85);
    await expect(sheet).toBeHidden();
  });

  expect(errors).toEqual([]);
});

/** Whether the element at the centre of `locator` is `locator` or inside it: nothing covers it. */
async function isUncovered(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const top = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    return top !== null && element.contains(top);
  });
}

/** Whether nothing covers the element at its top, middle and bottom edges: each point's top element is it or inside it. */
async function isFullyUncovered(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2;
    return [box.top + 2, box.top + box.height / 2, box.bottom - 2].every(
      (y) => {
        const top = document.elementFromPoint(x, y);
        return top !== null && element.contains(top);
      },
    );
  });
}

test('phone editing: Edit this page opens the chapter in the editor, and the typed text reaches the file', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const project = join(process.env.SCRIBA_E2E_LIBRARY!, PROJECT);
  await seed(project);
  await signIn(page);
  await activate(page);
  await page.goto(`/projects/${PROJECT}/write?path=drafts%2Fch2.md`);

  await page.getByRole('link', { name: 'Edit this page', exact: true }).click();
  const source = page.getByRole('textbox', {
    name: 'Markdown source for drafts/ch2.md',
    exact: true,
  });
  await expectReachable(source);
  await source.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('Typed on a phone.');
  await expect
    .poll(() => readFile(join(project, 'drafts', 'ch2.md'), 'utf8'), {
      timeout: 10_000,
    })
    .toBe(`${CH2}Typed on a phone.`);

  const preview = page
    .getByRole('group', { name: 'Edit or preview', exact: true })
    .getByRole('button', { name: 'Preview', exact: true });
  await expectReachable(preview);
  await preview.click();
  await expect(
    page.locator('app-editor-layout app-markdown-preview'),
  ).toContainText('Typed on a phone.');
  await expectNoSidewaysScroll(page);
  expect(errors).toEqual([]);
});

test.describe('a landscape phone (844 by 390, touch)', () => {
  test.use({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });

  // The landscape phone is a phone by its device class, so the sheet is the phone's sheet: it is in view,
  // nothing covers its Close button, and Escape closes it. Unit line: SHL-26 item 1 (writing-page W14a).
  test('the assistant sheet opens in view on a landscape phone, and Escape closes it', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await seed(join(process.env.SCRIBA_E2E_LIBRARY!, PROJECT));
    await signIn(page);
    await activate(page);

    const continueWriting = page.getByRole('link', {
      name: 'Continue writing',
      exact: true,
    });
    await expectReachable(continueWriting);
    await continueWriting.click();
    await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}/write$`));
    await expect(
      page.getByRole('link', { name: 'Edit this page', exact: true }),
    ).toBeVisible();

    const ask = page.getByRole('button', { name: 'Ask', exact: true });
    await expectReachable(ask);
    await ask.click();

    const sheet = page.getByRole('dialog', { name: 'Assistant', exact: true });
    await expect(sheet).toBeVisible();
    const close = sheet.getByRole('button', { name: 'Close', exact: true });
    await expectReachable(close);
    expect(await isUncovered(close)).toBe(true);
    // On a short screen the chat's New conversation row is not under the composer, at its top, middle or bottom.
    const newConversation = sheet.getByRole('button', {
      name: 'New conversation',
      exact: true,
    });
    await expect(newConversation).toBeVisible();
    expect(await isFullyUncovered(newConversation)).toBe(true);
    await expectNoSidewaysScroll(page);

    // While the sheet is open the page behind it does not scroll.
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      'hidden',
    );

    // A tap on plain text in the sheet moves focus to the page: focus comes back to the sheet, and Escape still
    // closes it.
    await sheet.getByRole('heading', { name: 'Assistant', exact: true }).tap();
    await expect(sheet).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe(
      'hidden',
    );
  });
});
