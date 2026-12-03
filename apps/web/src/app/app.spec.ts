import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { App } from './app';
import { SseClient } from './shell/sse-client';
import { FakeApiClient } from './shell/testing/test-doubles';
import { API_CLIENT, SSE_CLIENT } from './shell/tokens';

describe('App', () => {
  it('renders the top bar, whose home button reads Scriba when no book is open', async () => {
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

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-frame a[href="/"]')?.textContent).toContain(
      'Scriba',
    );
    expect(root.querySelector('h1')).toBeNull();
  });
});
