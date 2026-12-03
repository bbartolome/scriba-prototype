import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PageFrame } from './page-frame';

@Component({
  imports: [PageFrame],
  template: `
    <app-page-frame
      heading="Writing tools"
      help="Jobs the assistant knows how to do."
    >
      <p>Page content</p>
    </app-page-frame>
  `,
})
class FrameHost {}

describe('PageFrame', () => {
  it('shows one heading, then its help line, then the page content', () => {
    const fixture = TestBed.createComponent(FrameHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('h1')).toHaveLength(1);
    expect(root.querySelector('h1')?.textContent?.trim()).toBe(
      'Writing tools',
    );
    expect(root.querySelector('h1 + p')?.textContent?.trim()).toBe(
      'Jobs the assistant knows how to do.',
    );
    expect(root.querySelector('h1 + p + p')?.textContent?.trim()).toBe(
      'Page content',
    );
  });
});
