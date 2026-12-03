import { NEVER } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error';
import { EFFECTIVE_MODEL_PATH } from './providers-copies';
import { restoreMatchMedia } from './testing/match-media';
import {
  type FrameFixture,
  renderFrame,
  respondBook,
  respondConnected,
  respondNoBook,
  respondNotConnected,
} from './testing/frame-harness';
import {
  createShellTestDoubles,
  type ShellTestDoubles,
} from './testing/test-doubles';

afterEach(() => {
  restoreMatchMedia();
});

const GEAR = 'button[aria-label="Studio setup"]';

/** The Studio setup menu, which the overlay renders outside the fixture, in the document body. */
function menuOf(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="menu"]');
}

function itemsOf(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  );
}

/** The label of each item: its `.label` span, since the item also holds the icon's ligature. */
function itemLabelsOf(): Array<string | undefined> {
  return itemsOf().map((item) =>
    item.querySelector('.label')?.textContent?.trim(),
  );
}

/** Lazy routes load in a moment, so a navigation waits up to five seconds. */
const LOAD_WAIT = { timeout: 5000 };

function gearOf(frame: FrameFixture): HTMLButtonElement {
  const gear = frame.root.querySelector<HTMLButtonElement>(GEAR);
  if (!gear) throw new Error('no gear');
  return gear;
}

/** Opens the menu by its gear, and waits for the overlay to render. */
async function openMenu(frame: FrameFixture): Promise<void> {
  gearOf(frame).click();
  await frame.settle();
}

function press(target: EventTarget, init: KeyboardEventInit): void {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
  );
}

/** A frame rendered with the assistant's readiness answered by `answer`, at a phone size. */
async function renderWith(
  answer: (doubles: ShellTestDoubles) => void,
): Promise<FrameFixture> {
  const doubles = createShellTestDoubles();
  respondNoBook(doubles);
  answer(doubles);
  return renderFrame(doubles, 390, 844);
}

describe('studio setup menu: contents and opening', () => {
  it('M1 the gear opens a menu titled Studio setup with the setup places in order, and the theme toggle', async () => {
    const frame = await renderWith(respondConnected);
    expect(gearOf(frame).getAttribute('aria-expanded')).toBe('false');

    await openMenu(frame);

    expect(gearOf(frame).getAttribute('aria-expanded')).toBe('true');
    const menu = menuOf();
    expect(menu).not.toBeNull();
    const titleId = menu?.getAttribute('aria-labelledby') ?? '';
    expect(document.getElementById(titleId)?.textContent?.trim()).toBe(
      'Studio setup',
    );
    expect(itemLabelsOf()).toEqual([
      'AI models',
      'Writing tools',
      'Your books',
      'Settings',
      'About and shortcuts',
    ]);
    expect(
      document.querySelector('[role="radiogroup"][aria-label="Theme"]'),
    ).not.toBeNull();
  });

  it('M2 the menu offers no developer entry: the Core gate is not in the menu', async () => {
    const frame = await renderWith(respondConnected);
    await openMenu(frame);
    const labels = itemsOf().map((item) => item.textContent ?? '');
    expect(labels.some((label) => label.includes('Core gate'))).toBe(false);
  });

  it('M3 Escape closes the menu and returns focus to the gear', async () => {
    const frame = await renderWith(respondConnected);
    await openMenu(frame);
    itemsOf()[0]?.focus();

    press(itemsOf()[0] as HTMLElement, { key: 'Escape' });
    await frame.settle();

    expect(menuOf()).toBeNull();
    expect(gearOf(frame).getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(gearOf(frame));
  });

  it('M4 a click outside the menu closes it', async () => {
    const frame = await renderWith(respondConnected);
    await openMenu(frame);

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    await frame.settle();

    expect(menuOf()).toBeNull();
  });

  it('M5 arrow keys, Home and End move focus among the items, and the ends do not wrap', async () => {
    const frame = await renderWith(respondConnected);
    await openMenu(frame);
    const [first, second, , , last] = itemsOf();
    first?.focus();

    press(first as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(second);
    press(second as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(last);
    press(last as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(last);
    press(last as HTMLElement, { key: 'Home' });
    expect(document.activeElement).toBe(first);
  });

  it('M6 choosing an item goes to its page and closes the menu', async () => {
    const frame = await renderWith(respondConnected);
    await openMenu(frame);
    const writingTools = itemsOf().find(
      (item) =>
        item.querySelector('.label')?.textContent?.trim() === 'Writing tools',
    ) as HTMLElement;

    writingTools.click();
    await vi.waitFor(() => expect(frame.router.url).toBe('/tools'), LOAD_WAIT);
    await frame.settle();

    expect(menuOf()).toBeNull();
  });
});

describe('studio setup menu: the assistant dot', () => {
  it('M7 connected: no dot, no description on the gear, and no note on AI models', async () => {
    const frame = await renderWith(respondConnected);
    await frame.settle();

    expect(gearOf(frame).querySelector('.dot')).toBeNull();
    expect(gearOf(frame).hasAttribute('aria-describedby')).toBe(false);
    await openMenu(frame);
    expect(menuOf()?.textContent).not.toContain('Not connected yet');
  });

  it('M8 not connected: a dot, a text description on the gear, and Not connected yet on AI models', async () => {
    const frame = await renderWith(respondNotConnected);
    await frame.settle();

    expect(gearOf(frame).querySelector('.dot')).not.toBeNull();
    const describedBy = gearOf(frame).getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent?.trim()).toBe(
      'AI assistant not connected yet',
    );

    await openMenu(frame);
    const aiModels = itemsOf().find((item) =>
      item.textContent?.includes('AI models'),
    );
    expect(aiModels?.textContent).toContain('Not connected yet');
    const others = itemsOf().filter((item) => item !== aiModels);
    for (const item of others) {
      expect(item.textContent).not.toContain('Not connected yet');
    }
  });

  it.each<[string, (doubles: ShellTestDoubles) => void]>([
    [
      'the read is still pending',
      (doubles) => {
        const answer = doubles.api.get.bind(doubles.api);
        vi.spyOn(doubles.api, 'get').mockImplementation(
          (path, schema, params) =>
            path === EFFECTIVE_MODEL_PATH
              ? NEVER
              : answer(path, schema, params),
        );
      },
    ],
    [
      'the network fails',
      (doubles) =>
        doubles.api.fail(
          'GET',
          EFFECTIVE_MODEL_PATH,
          new ApiError(0, 'CLIENT_NETWORK', 'Could not reach the server.'),
        ),
    ],
    [
      'the provider is unreachable',
      (doubles) =>
        doubles.api.fail(
          'GET',
          EFFECTIVE_MODEL_PATH,
          new ApiError(
            502,
            'PROVIDER_UNREACHABLE',
            'The provider did not answer.',
          ),
        ),
    ],
  ])('M9 claims no dot while %s', async (_case, answer) => {
    const frame = await renderWith(answer);
    await frame.settle();

    expect(gearOf(frame).querySelector('.dot')).toBeNull();
    expect(gearOf(frame).hasAttribute('aria-describedby')).toBe(false);
  });

  it('M10 the readiness is read again on each navigation, so a dot clears once the assistant connects', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    respondNotConnected(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    await frame.settle();
    expect(gearOf(frame).querySelector('.dot')).not.toBeNull();

    respondConnected(doubles);
    await frame.router.navigateByUrl('/about');
    await frame.settle();

    expect(gearOf(frame).querySelector('.dot')).toBeNull();
  });

  it('M11 a read that fails after a not-connected answer claims nothing', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    respondNotConnected(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    await frame.settle();
    expect(gearOf(frame).querySelector('.dot')).not.toBeNull();

    doubles.api.fail(
      'GET',
      EFFECTIVE_MODEL_PATH,
      new ApiError(0, 'CLIENT_NETWORK', 'Could not reach the server.'),
    );
    await frame.router.navigateByUrl('/about');
    await frame.settle();

    expect(gearOf(frame).querySelector('.dot')).toBeNull();
  });

  it('M12 the dot does not depend on a book being open', async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b1', 'Book');
    respondNotConnected(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    await frame.settle();
    expect(gearOf(frame).querySelector('.dot')).not.toBeNull();
  });
});
