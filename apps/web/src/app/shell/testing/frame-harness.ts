import { ApplicationRef, type Provider } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { APP_ROUTES } from '../../app.routes';
import { ApiError } from '../api-error';
import { ACTIVE_PROJECT_PATH, PROJECTS_PATH } from '../project-store-copies';
import {
  EFFECTIVE_MODEL_PATH,
  PROVIDER_NOT_CONFIGURED,
} from '../providers-copies';
import { stubMatchMedia } from './match-media';
import type { ShellTestDoubles } from './test-doubles';

/** A rendered App with the fakes, and the handles the frame specs use. */
export interface FrameFixture {
  readonly fixture: ComponentFixture<App>;
  readonly doubles: ShellTestDoubles;
  readonly router: Router;
  readonly root: HTMLElement;
  /** Changes the viewport, then waits for the CDK's debounced change to render. */
  resize(width: number, height: number): Promise<void>;
  /** Waits for pending navigations and renders them. */
  settle(): Promise<void>;
}

/** Answers the book reads with no active project. */
export function respondNoBook(doubles: ShellTestDoubles): void {
  doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: null });
}

/** Answers the book reads with one active project, titled `title` (its id when `title` is empty). */
export function respondBook(
  doubles: ShellTestDoubles,
  id: string,
  title: string,
): void {
  doubles.api.respond('GET', ACTIVE_PROJECT_PATH, { active: id });
  doubles.api.respond('GET', PROJECTS_PATH, {
    projects: [{ id, title, active: true, status: 'ok' }],
  });
}

/** Answers the assistant's readiness read as connected: the app default resolves. */
export function respondConnected(doubles: ShellTestDoubles): void {
  doubles.api.respond('GET', EFFECTIVE_MODEL_PATH, {
    choice: { providerId: 'mock', model: 'gemma3' },
    source: 'app',
    contextSize: 8192,
  });
}

/** Answers the assistant's readiness read as not connected: no usable provider. */
export function respondNotConnected(doubles: ShellTestDoubles): void {
  doubles.api.fail(
    'GET',
    EFFECTIVE_MODEL_PATH,
    new ApiError(409, PROVIDER_NOT_CONFIGURED, 'No app default is set.'),
  );
}

/**
 * Opens the Go anywhere palette with Ctrl+K, as a keyboard user does, and waits until it is rendered. The
 * palette's code loads on this first use, so the wait is needed.
 */
export async function openGoAnywhere(): Promise<void> {
  document.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
  await waitForPalette();
}

/**
 * Waits until the Go anywhere palette is in the document. The palette's code loads on the first open, and
 * each turn renders the overlays attached to the ApplicationRef, so the loop ticks while it waits.
 */
export async function waitForPalette(): Promise<void> {
  const deadline = Date.now() + 5000;
  while (
    document.querySelector('[role="dialog"][aria-label="Go anywhere"]') === null
  ) {
    if (Date.now() > deadline) {
      throw new Error('the Go anywhere palette did not open');
    }
    await new Promise((done) => setTimeout(done, 10));
    TestBed.inject(ApplicationRef).tick();
  }
}

/**
 * The labels of the places the open palette lists, in order. The palette is in the document body. Each
 * option holds its icon's ligature first, so only the label span is read.
 */
export function paletteLabels(): string[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[role="option"] > span'),
  ).map((label) => label.textContent?.trim() ?? '');
}

/**
 * Waits one macrotask, which the CDK's debounced breakpoint change needs, then renders. The overlays
 * (the menu and the palette) are attached to the ApplicationRef, so a tick renders them too.
 */
async function flush(fixture: ComponentFixture<App>): Promise<void> {
  await new Promise((done) => setTimeout(done, 10));
  fixture.detectChanges();
  await fixture.whenStable();
  TestBed.inject(ApplicationRef).tick();
}

/**
 * Renders App with the real route table, at the given viewport, on the given fakes. The viewport stub
 * is installed here, before TestBed creates the CDK's matcher. Call `restoreMatchMedia` after each test.
 */
export async function renderFrame(
  doubles: ShellTestDoubles,
  width: number,
  height: number,
  extraProviders: Provider[] = [],
): Promise<FrameFixture> {
  const resize = stubMatchMedia(width, height);
  TestBed.configureTestingModule({
    imports: [App],
    providers: [
      ...doubles.providers,
      ...extraProviders,
      provideRouter(APP_ROUTES),
    ],
  });
  await TestBed.compileComponents();
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  await fixture.whenStable();
  const router = TestBed.inject(Router);
  return {
    fixture,
    doubles,
    router,
    root: fixture.nativeElement as HTMLElement,
    async resize(nextWidth, nextHeight) {
      resize(nextWidth, nextHeight);
      await flush(fixture);
    },
    async settle() {
      await flush(fixture);
    },
  };
}
