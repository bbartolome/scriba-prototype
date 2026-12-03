import { expect, type Locator, type Page } from '@playwright/test';

/** Opens the Studio setup menu from its gear, and waits until the menu shows. */
export async function openStudioMenu(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Studio setup', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'Studio setup', exact: true });
  await expect(menu).toBeVisible();
  return menu;
}

/**
 * Opens the Go anywhere palette: the search icon on a phone, the labelled button elsewhere. Returns its
 * combobox field, which is focused on a pointer device and not on a touch screen.
 */
export async function openGoAnywhere(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /^Go anywhere/ }).click();
  const field = page.getByRole('combobox', {
    name: 'Go anywhere',
    exact: true,
  });
  await expect(field).toBeVisible();
  return field;
}
