import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXTRA_PLACES, type Place } from './places';
import { restoreMatchMedia } from './testing/match-media';
import {
  type FrameFixture,
  paletteLabels,
  renderFrame,
  respondBook,
  respondConnected,
  respondNoBook,
  waitForPalette,
} from './testing/frame-harness';
import { createShellTestDoubles } from './testing/test-doubles';

/** jsdom has no scrollIntoView. The palette's scroll on each keyboard move is recorded here. */
const scroll = vi.fn();

beforeEach(() => {
  scroll.mockClear();
  Element.prototype.scrollIntoView = scroll;
});

afterEach(() => {
  restoreMatchMedia();
});

/** The palette is a dialog in the document body, outside the fixture. */
function paletteOf(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    '[role="dialog"][aria-label="Go anywhere"]',
  );
}

function fieldOf(): HTMLInputElement {
  const field = document.querySelector<HTMLInputElement>(
    'input[role="combobox"]',
  );
  if (!field) throw new Error('no palette field');
  return field;
}

function optionsOf(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
}

/** The label of each option: its span, since the option also holds the icon's ligature. */
function labelsOf(): string[] {
  return paletteLabels();
}

function selectedLabel(): string | undefined {
  return optionsOf()
    .find((option) => option.getAttribute('aria-selected') === 'true')
    ?.querySelector('span')
    ?.textContent?.trim();
}

/** Lazy routes load in a moment, so a navigation waits up to five seconds. */
const LOAD_WAIT = { timeout: 5000 };

/** Dispatches a cancelable keydown and returns it, so a test can read `defaultPrevented`. */
function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

/**
 * Presses Escape. Material's dialog closes on `keyCode` 27, not on `key`, so the event carries both.
 */
function escape(target: EventTarget): void {
  press(target, { key: 'Escape', keyCode: 27 });
}

/** Opens the palette with Ctrl+K, and waits for it to render (its code loads on the first open). */
async function openWithShortcut(
  frame: FrameFixture,
  init: KeyboardEventInit = { ctrlKey: true },
): Promise<void> {
  press(document, { key: 'k', ...init });
  await waitForPalette();
  await frame.settle();
}

/** A place a feature would add, as a fake provider would. */
function place(
  label: string,
  min: Place['min'] = 'phone',
  href = '/about',
): Place {
  return { label, href, icon: 'article', min };
}

describe('go anywhere: opening and closing', () => {
  it('G1 Ctrl+K opens the palette with the field focused (Cmd+K too), and the event is not used by the browser', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);

    const event = press(document, { key: 'k', ctrlKey: true });
    await waitForPalette();
    await frame.settle();
    expect(event.defaultPrevented).toBe(true);
    expect(paletteOf()).not.toBeNull();
    expect(document.activeElement).toBe(fieldOf());

    escape(fieldOf());
    await frame.settle();
    await vi.waitFor(() => expect(paletteOf()).toBeNull());

    await openWithShortcut(frame, { metaKey: true });
    expect(paletteOf()).not.toBeNull();
  });

  it('G2 a second Ctrl+K while the palette is open does not open another', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);

    await openWithShortcut(frame);

    expect(
      document.querySelectorAll('[role="dialog"][aria-label="Go anywhere"]')
        .length,
    ).toBe(1);
  });

  it('G3 Ctrl+Shift+K is not the palette shortcut', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);

    const event = press(document, { key: 'K', ctrlKey: true, shiftKey: true });
    await frame.settle();

    expect(event.defaultPrevented).toBe(false);
    await vi.waitFor(() => expect(paletteOf()).toBeNull());
  });

  it('G4 Escape closes the palette and returns focus to the button that opened it', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    const button = frame.root.querySelector<HTMLButtonElement>(
      'button[aria-label="Go anywhere"]',
    );
    if (!button) throw new Error('no search button');
    button.focus();
    button.click();
    await waitForPalette();
    await frame.settle();
    expect(paletteOf()).not.toBeNull();

    escape(fieldOf());
    await frame.settle();

    await vi.waitFor(() => expect(paletteOf()).toBeNull());
    expect(document.activeElement).toBe(button);
  });

  it('G5 a touch screen does not focus the field when the palette opens', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    const stub = window.matchMedia.bind(window);
    window.matchMedia = ((query: string) =>
      query === '(pointer: coarse)'
        ? { matches: true, media: query }
        : stub(query)) as unknown as typeof window.matchMedia;

    await openWithShortcut(frame);

    expect(paletteOf()).not.toBeNull();
    expect(document.activeElement).not.toBe(fieldOf());
  });
});

describe('go anywhere: the places', () => {
  it('G6 without a book, the places are the app places, and never the Core gate', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);

    expect(labelsOf()).toEqual([
      'Your books',
      'Writing tools',
      'AI models',
      'Settings',
      'About and shortcuts',
    ]);
  });

  it('G7 with a book open, its places come first, in the order of the route table', async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b1', 'Book One');
    respondConnected(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);

    expect(labelsOf()).toEqual([
      'Home: what to do next',
      'Read my chapters',
      'Ask the assistant',
      'Review suggestions',
      'Edit pages and notes',
      'Arrange and export the book',
      'Story maps',
      'Your books',
      'Writing tools',
      'AI models',
      'Settings',
      'About and shortcuts',
    ]);
  });

  it('G8 the field filters by every word, ignoring case, and says Nothing matches when no place fits', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);

    fieldOf().value = 'WRITING';
    fieldOf().dispatchEvent(new Event('input'));
    await frame.settle();
    expect(labelsOf()).toEqual(['Writing tools']);

    fieldOf().value = 'about and';
    fieldOf().dispatchEvent(new Event('input'));
    await frame.settle();
    expect(labelsOf()).toEqual(['About and shortcuts']);

    fieldOf().value = 'zzz';
    fieldOf().dispatchEvent(new Event('input'));
    await frame.settle();
    expect(optionsOf()).toEqual([]);
    expect(paletteOf()?.textContent).toContain('Nothing matches.');
  });

  it('G9 the phone and the desktop share one list, and a place is gated by its device class', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844, [
      {
        provide: EXTRA_PLACES,
        useValue: signal([place('Desk only', 'desktop')]).asReadonly(),
      },
    ]);
    await openWithShortcut(frame);
    expect(labelsOf()).not.toContain('Desk only');
    escape(fieldOf());
    await frame.settle();

    await frame.resize(1280, 800);
    await openWithShortcut(frame);
    expect(labelsOf()).toContain('Desk only');
  });
});

describe('go anywhere: keyboard use', () => {
  it('G10 arrow keys move the highlight and wrap, and Enter goes to the highlighted place and closes', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);
    expect(selectedLabel()).toBe('Your books');

    press(fieldOf(), { key: 'ArrowDown' });
    await frame.settle();
    expect(selectedLabel()).toBe('Writing tools');
    expect(fieldOf().getAttribute('aria-activedescendant')).toBe(
      optionsOf()[1]?.id,
    );

    press(fieldOf(), { key: 'Enter' });
    await vi.waitFor(() => expect(frame.router.url).toBe('/tools'), LOAD_WAIT);
    await frame.settle();
    await vi.waitFor(() => expect(paletteOf()).toBeNull());
  });

  it('G11 ArrowUp from the first place wraps to the last', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);

    press(fieldOf(), { key: 'ArrowUp' });
    await frame.settle();

    expect(selectedLabel()).toBe('About and shortcuts');
  });

  it('G12 choosing a place with the mouse goes to it and closes', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);

    optionsOf()
      .find((option) => option.textContent?.includes('Settings'))
      ?.click();
    await vi.waitFor(
      () => expect(frame.router.url).toBe('/settings'),
      LOAD_WAIT,
    );
    await frame.settle();

    await vi.waitFor(() => expect(paletteOf()).toBeNull());
  });
});

describe('go anywhere: the extension point', () => {
  it('G13 a place that a feature provides as a signal is listed and goes to its URL', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const chapters = signal<readonly Place[]>([
      place('Chapter: Opening', 'phone', '/about'),
    ]);
    const frame = await renderFrame(doubles, 1280, 800, [
      { provide: EXTRA_PLACES, useValue: chapters.asReadonly() },
    ]);
    await openWithShortcut(frame);
    expect(labelsOf()).toContain('Chapter: Opening');

    fieldOf().value = 'chapter';
    fieldOf().dispatchEvent(new Event('input'));
    await frame.settle();
    expect(labelsOf()).toEqual(['Chapter: Opening']);
    press(fieldOf(), { key: 'Enter' });
    await vi.waitFor(() => expect(frame.router.url).toBe('/about'), LOAD_WAIT);
  });

  it('G14 the palette follows the provided signal while it is open', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const chapters = signal<readonly Place[]>([]);
    const frame = await renderFrame(doubles, 1280, 800, [
      { provide: EXTRA_PLACES, useValue: chapters.asReadonly() },
    ]);
    await openWithShortcut(frame);
    expect(labelsOf()).not.toContain('Chapter: Late');

    chapters.set([place('Chapter: Late')]);
    await frame.settle();

    expect(labelsOf()).toContain('Chapter: Late');
  });
});

describe('go anywhere: the highlight, the scroll and the ARIA', () => {
  it('G15 the highlighted option is scrolled into view on each keyboard move, and not on a pointer move', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    await openWithShortcut(frame);
    const labels = labelsOf();
    scroll.mockClear();

    press(fieldOf(), { key: 'ArrowDown' });
    await frame.settle();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });

    scroll.mockClear();
    optionsOf()[3]?.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true }),
    );
    await frame.settle();
    expect(selectedLabel()).toBe(labels[3]);
    expect(scroll).not.toHaveBeenCalled();
  });

  it('G16 mouseenter does not move the highlight; only a mousemove does', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);
    const before = selectedLabel();

    optionsOf()[2]?.dispatchEvent(
      new MouseEvent('mouseenter', { bubbles: true }),
    );
    await frame.settle();

    expect(selectedLabel()).toBe(before);
  });

  it('G17 the highlight goes back to the first match when the matches change, and aria-controls names a list only when there is one', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await openWithShortcut(frame);
    press(fieldOf(), { key: 'ArrowDown' });
    press(fieldOf(), { key: 'ArrowDown' });
    await frame.settle();
    expect(selectedLabel()).toBe(labelsOf()[2]);

    fieldOf().value = 'a';
    fieldOf().dispatchEvent(new Event('input'));
    await frame.settle();
    expect(selectedLabel()).toBe(labelsOf()[0]);
    const controls = fieldOf().getAttribute('aria-controls');
    expect(controls).not.toBeNull();
    expect(document.getElementById(controls ?? '')).not.toBeNull();

    fieldOf().value = 'zzz';
    fieldOf().dispatchEvent(new Event('input'));
    await frame.settle();
    expect(fieldOf().hasAttribute('aria-controls')).toBe(false);
    expect(fieldOf().hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('G18 the option for the open page is marked aria-current, and no other', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await frame.router.navigateByUrl('/settings');
    await vi.waitFor(
      () => expect(frame.router.url).toBe('/settings'),
      LOAD_WAIT,
    );
    await frame.settle();

    await openWithShortcut(frame);

    const marked = optionsOf().filter(
      (option) => option.getAttribute('aria-current') === 'page',
    );
    expect(
      marked.map((option) => option.querySelector('span')?.textContent?.trim()),
    ).toEqual(['Settings']);
  });
});
