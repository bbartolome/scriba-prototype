// PROTOTYPE, throwaway. Three shells on the existing routes, switched by `?variant=A|B|C`.
import { Component, inject, ViewEncapsulation } from '@angular/core';
import {
  FONT_CSS,
  PHONE_CSS,
  HIDE_TITLE_CSS,
  HOSTED_CSS,
} from './prototype.css';
import { PrototypeState, VARIANTS } from './prototype-state';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';
import { VariantD } from './variant-d';

@Component({
  selector: 'proto-switcher',
  host: { '(document:keydown)': 'key($event)' },
  styles: `
    :host {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 100;
      display: flex;
      align-items: center;
      gap: 8px;
      background: #111;
      color: #fff;
      padding: 6px 8px;
      border-radius: 999px;
      box-shadow: 0 6px 24px #0008;
      font:
        13px system-ui,
        sans-serif;
      white-space: nowrap;
    }
    @media (max-width: 600px) {
      :host {
        bottom: 8px;
        font-size: 12px;
      }
      .long {
        display: none;
      }
    }
    button {
      background: #333;
      color: #fff;
      border: 0;
      border-radius: 999px;
      width: 32px;
      height: 32px;
      cursor: pointer;
    }
  `,
  template: `
    <button aria-label="Previous variant" (click)="step(-1)">←</button>
    <span><span class="long">PROTOTYPE </span>{{ label() }}</span>
    <button aria-label="Next variant" (click)="step(1)">→</button>
  `,
})
export class PrototypeSwitcher {
  private readonly state = inject(PrototypeState);

  protected label() {
    const v =
      VARIANTS.find((x) => x.key === this.state.variant()) ?? VARIANTS[0];
    return `${v.key}: ${v.name}`;
  }

  protected step(by: number) {
    const at = Math.max(
      0,
      VARIANTS.findIndex((v) => v.key === this.state.variant()),
    );
    this.state.select(
      VARIANTS[(at + by + VARIANTS.length) % VARIANTS.length]!.key,
    );
  }

  protected key(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (
      event.target instanceof Element &&
      event.target.closest('input,textarea,select,[contenteditable]')
    )
      return;
    if (event.key === 'ArrowLeft') this.step(-1);
    if (event.key === 'ArrowRight') this.step(1);
  }
}

@Component({
  selector: 'proto-root',
  imports: [VariantA, VariantB, VariantC, VariantD],
  encapsulation: ViewEncapsulation.None,
  styles: [HOSTED_CSS, HIDE_TITLE_CSS, FONT_CSS, PHONE_CSS],
  template: `
    @switch (state.variant()) {
      @case ('A') {
        <proto-variant-a />
      }
      @case ('B') {
        <proto-variant-b />
      }
      @case ('D') {
        <proto-variant-d />
      }
      @case ('C') {
        <proto-variant-c />
      }
    }
  `,
})
export class PrototypeRoot {
  protected readonly state = inject(PrototypeState);

  constructor() {
    void this.state.refresh();
  }
}
