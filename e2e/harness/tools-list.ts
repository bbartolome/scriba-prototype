import type { Page } from '@playwright/test';

/**
 * Opens the "Your own" group of the Writing tools list. Only Core is open when the page loads (SHL-28), so an
 * author's own tools are behind their group's summary. A spec that reaches one of them opens the group first, as
 * an author does.
 */
export async function openYourOwn(page: Page): Promise<void> {
  await page
    .locator('section[data-group] summary', { hasText: 'Your own' })
    .click();
}
