import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error';
import { ACTIVE_PROJECT_PATH } from './project-store-copies';
import { restoreMatchMedia } from './testing/match-media';
import {
  renderFrame,
  respondBook,
  respondConnected,
  respondNoBook,
} from './testing/frame-harness';
import { createShellTestDoubles } from './testing/test-doubles';

afterEach(() => {
  restoreMatchMedia();
});

/** Lazy routes load in a moment, so a navigation waits up to five seconds. */
const LOAD_WAIT = { timeout: 5000 };

/** Dispatches a cancelable keydown on `target` and returns it, so a test can read `defaultPrevented`. */
function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function topBar(root: HTMLElement): HTMLElement {
  const bar = root.querySelector<HTMLElement>('app-frame header');
  if (!bar) throw new Error('no top bar');
  return bar;
}

/** The home link: the frame's `a.home`, whatever its target is (the landing, or the book's Home). */
function homeOf(root: HTMLElement): HTMLAnchorElement {
  const home = root.querySelector<HTMLAnchorElement>('app-frame a.home');
  if (!home) throw new Error('no home link');
  return home;
}

/** The book's name in the home button: its `.book` span, since the button also holds the home icon. */
function homeText(root: HTMLElement): string {
  return homeOf(root).querySelector('.book')?.textContent?.trim() ?? '';
}

describe('app frame: one top bar on every screen', () => {
  it('F1 on a phone shows the gear, the home button, the search icon and the connection status', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844);

    const bar = topBar(frame.root);
    expect(
      bar.querySelector('button[aria-label="Studio setup"]'),
    ).not.toBeNull();
    expect(homeOf(frame.root)).not.toBeNull();
    expect(
      bar.querySelector('button[aria-label="Go anywhere"]'),
    ).not.toBeNull();
    expect(bar.querySelector('button.go')).toBeNull();
    expect(bar.querySelector('app-connection-status')).not.toBeNull();
    expect(frame.root.querySelector('nav')).toBeNull();
  });

  it('F2 on a desktop shows the labelled Go anywhere button, and no bottom bar, rail or side nav', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);

    const go = topBar(frame.root).querySelector<HTMLButtonElement>('button.go');
    expect(go?.querySelector('span')?.textContent?.trim()).toBe(
      'Go anywhere… (Ctrl+K)',
    );
    expect(frame.root.querySelector('nav')).toBeNull();
    expect(frame.root.querySelector('mat-toolbar')).toBeNull();
  });

  it('F3 the home button names the book, and falls back to Scriba when no book is open', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    expect(homeText(frame.root)).toBe('Scriba');
  });

  it('F4 the home button names the active book by its title', async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b1', 'The Long Book');
    const frame = await renderFrame(doubles, 1280, 800);
    expect(homeText(frame.root)).toBe('The Long Book');
  });

  it('F4b the home button falls back to the book id when the book has no title', async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b2', '');
    const frame = await renderFrame(doubles, 1280, 800);
    expect(homeText(frame.root)).toBe('b2');
  });

  it('F5 the home button follows a project switch, and a reconcile tick reads the book again', async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b1', 'First');
    const frame = await renderFrame(doubles, 390, 844);
    expect(homeText(frame.root)).toBe('First');

    respondBook(doubles, 'b2', 'Second');
    doubles.events.push({
      module: 'project-store',
      type: 'project-switched',
      data: { from: 'b1', to: 'b2' },
    });
    await frame.settle();
    expect(homeText(frame.root)).toBe('Second');

    respondBook(doubles, 'b3', 'Third');
    doubles.events.tick('reopen');
    await frame.settle();
    expect(homeText(frame.root)).toBe('Third');
  });

  it('F6 a failed book read shows the fallback name, not a stale title', async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b1', 'First');
    const frame = await renderFrame(doubles, 390, 844);
    expect(homeText(frame.root)).toBe('First');

    doubles.api.fail(
      'GET',
      ACTIVE_PROJECT_PATH,
      new ApiError(0, 'CLIENT_NETWORK', 'Could not reach the server.'),
    );
    doubles.events.tick('reopen');
    await frame.settle();
    expect(homeText(frame.root)).toBe('Scriba');
  });

  it('F7 with no book open, the home link goes to the landing path', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    expect(homeOf(frame.root).getAttribute('href')).toBe('/');
  });

  it("F7b with a book open, the home link goes to the book's Home (SHL-26)", async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b1', 'First');
    const frame = await renderFrame(doubles, 390, 844);
    await vi.waitFor(() => {
      expect(homeOf(frame.root).getAttribute('href')).toBe('/projects/b1/home');
    }, LOAD_WAIT);
  });
});

describe('app frame: Alt+[ and Alt+] move between the places', () => {
  it('F8 Alt+] goes to the next place, wraps at the end, and moves focus to the page', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await frame.router.navigateByUrl('/providers');
    await frame.settle();

    press(document, { code: 'BracketRight', altKey: true });
    await vi.waitFor(
      () => expect(frame.router.url).toBe('/settings'),
      LOAD_WAIT,
    );
    await frame.settle();
    expect(document.activeElement?.tagName).toBe('MAIN');
  });

  it('F9 Alt+[ from the first place wraps to the last place, the About page', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await frame.router.navigateByUrl('/projects');
    await frame.settle();

    press(document, { code: 'BracketLeft', altKey: true });
    await vi.waitFor(() => expect(frame.router.url).toBe('/about'), LOAD_WAIT);
  });

  it('F10 the places include the open book, so with a book active Alt+[ from Your books goes to Story maps', async () => {
    const doubles = createShellTestDoubles();
    respondBook(doubles, 'b1', 'Book');
    const frame = await renderFrame(doubles, 1280, 800);
    await frame.router.navigateByUrl('/projects');
    await frame.settle();

    press(document, { code: 'BracketLeft', altKey: true });
    await vi.waitFor(
      () => expect(frame.router.url).toBe('/projects/b1/graphs'),
      LOAD_WAIT,
    );
  });

  it('F11 does not act from a field, an editable area, or with another modifier', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);
    await frame.router.navigateByUrl('/projects');
    await frame.settle();

    const field = document.createElement('textarea');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    frame.fixture.nativeElement.append(field, editable);
    for (const target of [field, editable]) {
      const event = press(target, { code: 'BracketRight', altKey: true });
      expect(event.defaultPrevented).toBe(false);
    }

    const others: KeyboardEventInit[] = [
      { code: 'BracketRight' },
      { code: 'BracketRight', altKey: true, ctrlKey: true },
      { code: 'BracketRight', altKey: true, metaKey: true },
      { code: 'BracketRight', altKey: true, shiftKey: true },
    ];
    for (const init of others) {
      const event = press(document, init);
      expect(event.defaultPrevented).toBe(false);
    }

    await frame.settle();
    expect(frame.router.url).toBe('/projects');
  });
});

/** The palette is a dialog in the document body, outside the fixture. */
function paletteOf(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    '[role="dialog"][aria-label="Go anywhere"]',
  );
}

describe('app frame: keys an editor already used', () => {
  it('F13 a Ctrl+K that a field or editor already handled does not open the palette', async () => {
    const doubles = createShellTestDoubles();
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 1280, 800);

    // CodeMirror takes Ctrl+K (it deletes to the end of the line) and calls preventDefault before the
    // event reaches the document, where the frame listens.
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    editor.addEventListener('keydown', (event) => event.preventDefault());
    frame.fixture.nativeElement.append(editor);
    const handled = press(editor, { key: 'k', ctrlKey: true });
    expect(handled.defaultPrevented).toBe(true);
    await new Promise((done) => setTimeout(done, 50));
    await frame.settle();
    expect(paletteOf()).toBeNull();

    // The same key, not handled before, opens the palette.
    press(document, { key: 'k', ctrlKey: true });
    await vi.waitFor(() => expect(paletteOf()).not.toBeNull(), LOAD_WAIT);
    const field = document.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    );
    if (!field) throw new Error('no palette field');
    press(field, { key: 'Escape', keyCode: 27 });
    await vi.waitFor(() => expect(paletteOf()).toBeNull());
  });
});

describe('app frame: device classes', () => {
  it('F12 the frame keeps one top bar when the device changes', async () => {
    const doubles = createShellTestDoubles();
    respondConnected(doubles);
    respondNoBook(doubles);
    const frame = await renderFrame(doubles, 390, 844);
    expect(topBar(frame.root).querySelector('button.search')).not.toBeNull();

    await frame.resize(1280, 800);
    expect(topBar(frame.root).querySelector('button.go')).not.toBeNull();
    expect(frame.root.querySelectorAll('app-frame').length).toBe(1);
  });
});
