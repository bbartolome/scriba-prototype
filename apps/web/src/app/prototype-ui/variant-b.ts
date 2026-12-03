// PROTOTYPE, throwaway. B "Desk": a home dashboard and Plan / Write / Publish stages. No sidebar.
import { Component, computed, inject, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { ThemeToggle } from '../shell/theme-toggle';
import { PrototypeState } from './prototype-state';

const STAGES = [
  { key: 'plan', label: '1 · Plan', pages: [['graphs', 'Story maps']] },
  {
    key: 'write',
    label: '2 · Write',
    pages: [
      ['files', 'Pages'],
      ['chat', 'Assistant'],
      ['review', 'Suggestions'],
    ],
  },
  {
    key: 'publish',
    label: '3 · Publish',
    pages: [['manuscript', 'Manuscript & export']],
  },
] as const;

@Component({
  selector: 'proto-variant-b',
  imports: [MatIcon, RouterLink, RouterLinkActive, RouterOutlet, ThemeToggle],
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      padding-bottom: 100px;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
      padding: 12px 24px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    button.plain,
    .bar a {
      background: none;
      border: 0;
      font: inherit;
      color: inherit;
      text-decoration: none;
      cursor: pointer;
      padding: 8px 14px;
      border-radius: 8px;
    }
    .stages {
      display: flex;
      gap: 4px;
      margin: 0 auto;
      background: var(--mat-sys-surface-container);
      padding: 4px;
      border-radius: 12px;
    }
    .stages .on {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .sub {
      display: flex;
      gap: 4px;
      justify-content: center;
      padding: 8px;
    }
    .sub a {
      padding: 6px 14px;
      border-radius: 999px;
      color: inherit;
      text-decoration: none;
    }
    .sub a.on {
      background: var(--mat-sys-secondary-container);
      font-weight: 600;
    }
    .wrap {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px 16px;
    }
    .hero {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      align-items: center;
      justify-content: space-between;
      padding: 32px;
      border-radius: 24px;
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .hero h1 {
      margin: 4px 0;
      font-size: 34px;
    }
    .go {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      padding: 14px 24px;
      border-radius: 999px;
      text-decoration: none;
      font-weight: 600;
    }
    .cols {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 16px;
      margin-top: 16px;
    }
    section {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 16px;
      padding: 16px 20px;
    }
    section h2 {
      font-size: 16px;
      margin: 0 0 8px;
    }
    .row {
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 10px 0;
      border-top: 1px solid var(--mat-sys-outline-variant);
      color: inherit;
      text-decoration: none;
    }
    .row span:last-child {
      margin-left: auto;
      color: var(--mat-sys-on-surface-variant);
    }
    .gear {
      position: relative;
    }
    summary {
      list-style: none;
      cursor: pointer;
    }
    .gear div {
      position: absolute;
      right: 0;
      z-index: 5;
      background: var(--mat-sys-surface-container-high);
      border-radius: 12px;
      padding: 8px;
      display: grid;
      min-width: 180px;
      box-shadow: 0 8px 24px #0004;
    }
  `,
  template: `
    <div class="bar">
      <button class="plain" (click)="home.set(true)">
        <b>Scriba</b> · {{ state.project()?.title ?? 'No book open' }}
      </button>
      <div class="stages" role="tablist">
        <button class="plain" [class.on]="showHome()" (click)="home.set(true)">
          Home
        </button>
        @for (s of stages; track s.key) {
          <button
            class="plain"
            [class.on]="!showHome() && stage()?.key === s.key"
            (click)="open(s.pages[0][0])"
          >
            {{ s.label }}
          </button>
        }
      </div>
      <details class="gear">
        <summary aria-label="Library and settings">
          <mat-icon>settings</mat-icon>
        </summary>
        <div>
          <a routerLink="/projects" (click)="home.set(false)">All books</a>
          <a routerLink="/tools" (click)="home.set(false)">Writing tools</a>
          <a routerLink="/providers" (click)="home.set(false)">AI models</a>
          <a routerLink="/settings" (click)="home.set(false)">Settings</a>
          <app-theme-toggle />
        </div>
      </details>
    </div>

    @if (showHome()) {
      <div class="wrap">
        <div class="hero">
          <div>
            <small
              >{{ state.words() }} words ·
              {{ state.chapters().length }} chapters</small
            >
            <h1>{{ state.chapters()[0]?.title ?? 'Start your first page' }}</h1>
            <div>Pick up where the story begins.</div>
          </div>
          <a
            class="go"
            [routerLink]="state.link('files')"
            (click)="home.set(false)"
            >Continue writing →</a
          >
        </div>
        <div class="cols">
          <section>
            <h2>What to do next</h2>
            @if (!state.modelReady()) {
              <a class="row" routerLink="/providers" (click)="home.set(false)"
                ><mat-icon>bolt</mat-icon><span>Choose an AI model</span
                ><span>Required for the assistant</span></a
              >
            }
            <a
              class="row"
              [routerLink]="state.link('chat')"
              (click)="home.set(false)"
              ><mat-icon>forum</mat-icon
              ><span>Brainstorm with the assistant</span><span>→</span></a
            >
            <a
              class="row"
              [routerLink]="state.link('review')"
              (click)="home.set(false)"
              ><mat-icon>rate_review</mat-icon><span>Review suggestions</span
              ><span>{{ state.pending() || 'none waiting' }}</span></a
            >
            <a
              class="row"
              [routerLink]="state.link('manuscript')"
              (click)="home.set(false)"
              ><mat-icon>download</mat-icon><span>Export the book</span
              ><span>PDF, EPUB, Word</span></a
            >
          </section>
          <section>
            <h2>Chapters</h2>
            @for (c of state.chapters(); track c.path) {
              <a
                class="row"
                [routerLink]="state.link('files')"
                (click)="home.set(false)"
                ><mat-icon>description</mat-icon><span>{{ c.title }}</span
                ><span>{{ c.words }} words · {{ c.status }}</span></a
              >
            } @empty {
              <p>No chapters yet.</p>
            }
          </section>
        </div>
      </div>
    } @else if (stage(); as s) {
      <nav class="sub">
        @for (p of s.pages; track p[0]) {
          <a [routerLink]="state.link(p[0])" routerLinkActive="on">{{
            p[1]
          }}</a>
        }
      </nav>
    }
    <div class="wrap hosted" [hidden]="showHome()"><router-outlet /></div>
  `,
})
export class VariantB {
  protected readonly state = inject(PrototypeState);
  private readonly router = inject(Router);
  protected readonly stages = STAGES;
  protected readonly home = signal(true);
  protected readonly showHome = computed(
    () => this.home() && this.state.url().startsWith('/projects/'),
  );
  protected readonly stage = computed(() => {
    const page = this.state.url().split('/')[3];
    return STAGES.find((s) => s.pages.some((p) => p[0] === page));
  });

  protected open(page: string) {
    this.home.set(false);
    void this.router.navigateByUrl(this.state.link(page));
  }
}
