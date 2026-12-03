import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openStudioMenu } from '../harness/frame.js';

// SHL-23's criteria 1 and 2 (units/SHL-23-phone-bottom-nav-fit.md lines 29 and 30), as the SHL-25 top bar
// carries them. At 390 by 844, with a long book title, the page does not scroll sideways (N1); the gear, the
// home link and the Go anywhere button stay visible, and the title is cut with an ellipsis and overlaps no button
// (N2). The Studio setup menu lists its items, and the menu and the Go anywhere palette fit the phone (N3).
// Plan: plans/SHL-23.md, sections 4 and 6; plans/SHL-25.md.
test.use({ viewport: { width: 390, height: 844 } });

const PROJECT = 'nav-phone';
const TITLE =
  'Nav phone with a long title that cannot fit beside the three buttons of the top bar';
const MENU_LABELS = [
  'AI models',
  'Writing tools',
  'Your books',
  'Settings',
  'About and shortcuts',
];

test.afterAll(async () => {
  await rm(join(process.env.SCRIBA_E2E_LIBRARY!, PROJECT), {
    recursive: true,
    force: true,
  });
});

/** Signs in, writes the project, and makes it active as its row's Switch button does. */
async function openProject(page: Page): Promise<void> {
  const library = process.env.SCRIBA_E2E_LIBRARY!;
  const setupUrl = (
    await readFile(join(library, '.scriba', 'setup-url'), 'utf8')
  ).trim();
  await page.goto(setupUrl);

  await mkdir(join(library, PROJECT), { recursive: true });
  await writeFile(
    join(library, PROJECT, 'project.yaml'),
    `schemaVersion: 1\ntitle: ${TITLE}\ngenrePack: nonfiction\n`,
  );

  await page.goto('/projects');
  await expect(
    page.getByRole('heading', { name: 'Projects', exact: true }),
  ).toBeVisible();

  const row = page.locator('li').filter({
    has: page.locator('code', { hasText: /^nav-phone$/ }),
  });
  await expect(row).toHaveCount(1);
  const switchButton = row.getByRole('button', {
    name: 'Switch',
    exact: true,
  });
  // The first test leaves the project active on the shared server, so a second test has no Switch.
  if ((await switchButton.count()) > 0) {
    await switchButton.click();
    await expect(page).toHaveURL(/\/projects\/nav-phone\/chat$/);
  } else {
    await page.goto('/projects/nav-phone/chat');
  }
}

test('the top bar shows at 390 by 844 and the page does not scroll sideways', async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  await openProject(page);

  await expect(
    page.getByRole('button', { name: 'Studio setup', exact: true }),
  ).toBeVisible();
  await expect(page.locator('app-frame a[href="/"]')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Go anywhere', exact: true }),
  ).toBeVisible();

  const scroll = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  console.log(`measures N1: ${JSON.stringify(scroll)}`);
  expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.innerWidth);
  expect(errors).toEqual([]);
});

test('the long title is cut with an ellipsis, and no button overlaps the home link', async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  await openProject(page);

  const viewport = page.viewportSize()!;
  const home = page.locator('app-frame a[href="/"]');
  const title = home.locator('.book');
  await expect(title).toHaveText(TITLE);
  const gear = page.getByRole('button', { name: 'Studio setup', exact: true });
  const search = page.getByRole('button', { name: 'Go anywhere', exact: true });

  const style = await title.evaluate((element) => {
    const computed = getComputedStyle(element);
    return { textOverflow: computed.textOverflow, overflow: computed.overflow };
  });
  expect(style).toEqual({ textOverflow: 'ellipsis', overflow: 'hidden' });
  const clip = await title.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(clip.scrollWidth, 'the long title is cut').toBeGreaterThan(
    clip.clientWidth,
  );

  // Left to right the bar holds the gear, the home link and the search button, in that order.
  const gearBox = await gear.boundingBox();
  const homeBox = await home.boundingBox();
  const searchBox = await search.boundingBox();
  const measures = { gear: gearBox, home: homeBox, search: searchBox };
  console.log(`measures N2: ${JSON.stringify({ clip, ...measures })}`);
  for (const [name, box] of Object.entries(measures)) {
    expect(box, `${name} has a box`).not.toBeNull();
    expect(box!.x, `${name} starts inside the viewport`).toBeGreaterThanOrEqual(
      0,
    );
    expect(
      box!.x + box!.width,
      `${name} ends inside the viewport`,
    ).toBeLessThanOrEqual(viewport.width);
  }
  expect(gearBox!.x + gearBox!.width).toBeLessThanOrEqual(homeBox!.x + 0.5);
  expect(homeBox!.x + homeBox!.width).toBeLessThanOrEqual(searchBox!.x + 0.5);
  expect(errors).toEqual([]);
});

test('the Studio setup menu lists its items, and the menu and the palette fit 390 by 844', async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  await openProject(page);

  const menu = await openStudioMenu(page);
  const labels = (await menu.locator('.label').allTextContents()).map((text) =>
    text.trim(),
  );
  expect(labels).toEqual(MENU_LABELS);

  const toggle = page.getByRole('radiogroup', { name: 'Theme', exact: true });
  await expect(toggle).toBeVisible();
  const viewport = page.viewportSize()!;
  for (const [name, locator] of [
    ['menu', menu],
    ['theme toggle', toggle],
  ] as const) {
    const box = await locator.boundingBox();
    expect(box, `${name} has a box`).not.toBeNull();
    expect(box!.x, `${name} starts inside the viewport`).toBeGreaterThanOrEqual(
      0,
    );
    expect(
      box!.x + box!.width,
      `${name} ends inside the viewport`,
    ).toBeLessThanOrEqual(viewport.width);
  }

  const documentFits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(documentFits).toBe(true);

  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  // The Go anywhere palette, opened from its button, fits the phone too. It scales in, so its box is read
  // once the opening animation has ended (the same wait as shell-a11y A1).
  await page.getByRole('button', { name: 'Go anywhere', exact: true }).click();
  const palette = page.getByRole('dialog', {
    name: 'Go anywhere',
    exact: true,
  });
  await expect(palette).toBeVisible();
  await expect(page.locator('.mdc-dialog--opening')).toHaveCount(0);
  const paletteBox = await palette.boundingBox();
  console.log(`measures N3 palette: ${JSON.stringify(paletteBox)}`);
  expect(paletteBox, 'palette has a box').not.toBeNull();
  expect(
    paletteBox!.x,
    'palette starts inside the viewport',
  ).toBeGreaterThanOrEqual(0);
  expect(
    paletteBox!.y,
    'palette starts inside the viewport',
  ).toBeGreaterThanOrEqual(0);
  expect(
    paletteBox!.x + paletteBox!.width,
    'palette ends inside the viewport',
  ).toBeLessThanOrEqual(viewport.width);
  expect(
    paletteBox!.y + paletteBox!.height,
    'palette ends inside the viewport',
  ).toBeLessThanOrEqual(viewport.height);
  const paletteFits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(paletteFits).toBe(true);

  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);
  expect(errors).toEqual([]);
});
