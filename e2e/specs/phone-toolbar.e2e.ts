import { expect, test, type Locator, type Page } from '@playwright/test';
import { openStudioMenu } from '../harness/frame.js';

// SHL-20's one criterion (units/SHL-20-phone-toolbar.md line 32), carried by the SHL-25 top bar: at 390 by 844,
// with the connection label showing, the page does not scroll sideways, and the home link, the connection label
// and the Studio setup gear are each fully inside the viewport. The theme toggle now sits in the Studio setup
// menu, and the menu must fit too. Plan: plans/SHL-20.md, sections 4 and 5; plans/SHL-25.md.
const VIEWPORT = { width: 390, height: 844 };

test.use({ viewport: VIEWPORT });

type Box = { x: number; y: number; width: number; height: number };

// Checks the scroll width and the boxes after a step's label check. The measures are logged, so the
// run output records them (plan section 3, steps 2 and 4).
async function expectFitsViewport(
  page: Page,
  step: string,
  items: Record<string, Locator>,
): Promise<void> {
  const scroll = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  const boxes: Record<string, Box | null> = {};
  for (const [name, locator] of Object.entries(items)) {
    boxes[name] = await locator.boundingBox();
  }
  console.log(`measures ${step}: ${JSON.stringify({ ...scroll, boxes })}`);

  expect(
    scroll.scrollWidth,
    `${step}: the page scrolls sideways`,
  ).toBeLessThanOrEqual(scroll.innerWidth);
  for (const [name, box] of Object.entries(boxes)) {
    expect(box, `${step}: ${name} has a box`).not.toBeNull();
    const { x, y, width, height } = box!;
    expect(
      x,
      `${step}: ${name} starts left of the viewport`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      y,
      `${step}: ${name} starts above the viewport`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      x + width,
      `${step}: ${name} ends right of the viewport`,
    ).toBeLessThanOrEqual(VIEWPORT.width);
    expect(
      y + height,
      `${step}: ${name} ends below the viewport`,
    ).toBeLessThanOrEqual(VIEWPORT.height);
  }
}

test('phone top bar fits 390 by 844 with the connection label showing, and the Studio setup menu fits too', async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  // The home link is named for the open book, so it is found by its place in the top bar.
  const home = page.locator('app-frame a[href="/"]');
  const gear = page.getByRole('button', { name: 'Studio setup', exact: true });
  const label = page.locator('app-connection-status [data-state]');

  await test.step('reconnecting', async () => {
    // An aborted /events leaves the EventSource in CONNECTING, which the client reports as reconnecting.
    await page.route('**/events', (route) => route.abort());
    await page.goto('/core-gate');
    await expect(label).toHaveText('Reconnecting');
    await expect(label).toHaveAttribute('data-state', 'reconnecting');
    await expectFitsViewport(page, 'reconnecting', { home, label, gear });
  });

  await test.step('closed', async () => {
    // A 401 on /events leaves the EventSource in CLOSED, which the client reports as closed. The check
    // runs before the first recovery probe, which comes one second after a closed stream.
    await page.unrouteAll();
    await page.route('**/events', (route) => route.fulfill({ status: 401 }));
    await page.goto('/core-gate');
    await expect(label).toHaveText('Connection lost, retrying');
    await expect(label).toHaveAttribute('data-state', 'closed');
    await expectFitsViewport(page, 'closed', { home, label, gear });
  });

  await test.step('menu', async () => {
    // The theme toggle is in the menu, which opens over the page and must also fit the phone.
    const menu = await openStudioMenu(page);
    const toggle = page.getByRole('radiogroup', { name: 'Theme', exact: true });
    await expect(toggle).toBeVisible();
    await expectFitsViewport(page, 'menu', { menu, toggle });
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });

  expect(errors, 'page errors').toEqual([]);
});
