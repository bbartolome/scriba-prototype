import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../app';
import { SseClient } from './sse-client';
import { FakeApiClient } from './testing/test-doubles';
import { API_CLIENT, SSE_CLIENT } from './tokens';

// Renders the whole App; the tests read and click only the DOM and localStorage. The theme toggle is in
// the Studio setup menu, so each test opens that menu first.
async function render(): Promise<ComponentFixture<App>> {
  await TestBed.configureTestingModule({
    imports: [App],
    providers: [
      { provide: SSE_CLIENT, useClass: SseClient },
      { provide: API_CLIENT, useValue: new FakeApiClient() },
      provideRouter([]),
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

/** Opens the Studio setup menu from its gear. The menu is an overlay in the document body. */
async function openSetup(fixture: ComponentFixture<App>): Promise<void> {
  const gear = (
    fixture.nativeElement as HTMLElement
  ).querySelector<HTMLButtonElement>('button[aria-label="Studio setup"]');
  gear?.click();
  await fixture.whenStable();
  tick(fixture);
}

/** Renders the fixture and the overlays attached to the application. */
function tick(fixture: ComponentFixture<App>): void {
  fixture.detectChanges();
  TestBed.inject(ApplicationRef).tick();
}

function radio(name: string): HTMLButtonElement {
  const found = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
  ].find((button) => button.textContent?.trim() === name);
  if (!found) throw new Error(`no ${name} radio`);
  return found;
}

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('theme', () => {
  it('stores a click on Dark, and System clears the stored choice', async () => {
    const fixture = await render();
    await openSetup(fixture);

    radio('Dark').click();
    tick(fixture);
    expect(localStorage.getItem('scriba.theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(radio('Dark').getAttribute('aria-checked')).toBe('true');

    radio('System').click();
    tick(fixture);
    expect(localStorage.getItem('scriba.theme')).toBeNull();
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('applies a light choice stored on this device when the App loads', async () => {
    localStorage.setItem('scriba.theme', 'light');
    const fixture = await render();
    await openSetup(fixture);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(radio('Light').getAttribute('aria-checked')).toBe('true');
  });

  it('treats an invalid stored value as System', async () => {
    localStorage.setItem('scriba.theme', 'blue');
    const fixture = await render();
    await openSetup(fixture);

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(radio('System').getAttribute('aria-checked')).toBe('true');
  });
});
