// PROTOTYPE, throwaway. A "Studio": a grouped sidebar with plain-language names around the real pages.
import { Component, computed, inject, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ThemeToggle } from '../shell/theme-toggle';
import { PrototypeState } from './prototype-state';

const HELP: Record<string, [string, string]> = {
  chat: [
    'Assistant',
    'Ask for a scene, a rewrite or a critique. Nothing changes your files until you accept it.',
  ],
  files: [
    'Files',
    'Every chapter, character sheet and note in this book. Pick one to read or edit it.',
  ],
  review: [
    'Suggestions',
    'Changes the assistant proposes. Accept or reject each one.',
  ],
  manuscript: [
    'Manuscript',
    'Order your chapters, check them, and export the book.',
  ],
  graphs: [
    'Story maps',
    'See how scenes connect, and reusable writing recipes.',
  ],
  projects: [
    'Your books',
    'Open a book, start a new one, or explore a sample.',
  ],
  tools: ['Writing tools', 'Reusable prompts the assistant can run.'],
  providers: ['AI models', 'Choose which model writes with you.'],
  settings: ['Settings', 'Access, preferences and about.'],
  setup: ['Get set up', 'A few steps before your first session.'],
};

@Component({
  selector: 'proto-variant-a',
  imports: [MatIcon, RouterLink, RouterLinkActive, RouterOutlet, ThemeToggle],
  styles: `
    :host {
      display: grid;
      grid-template-columns: 264px 1fr;
      min-height: 100vh;
    }
    aside {
      background: var(--mat-sys-surface-container);
      padding: 16px 12px 90px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      padding: 0 12px 12px;
    }
    .book {
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 12px;
      border-radius: 12px;
      background: var(--mat-sys-surface);
      border: 1px solid var(--mat-sys-outline-variant);
      color: inherit;
      text-decoration: none;
    }
    .book b {
      display: block;
    }
    .book small {
      color: var(--mat-sys-on-surface-variant);
    }
    h2 {
      font-size: 11px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant);
      margin: 18px 12px 4px;
    }
    nav a {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 999px;
      color: inherit;
      text-decoration: none;
    }
    nav a:hover {
      background: var(--mat-sys-surface-container-highest);
    }
    nav a.on {
      background: var(--mat-sys-secondary-container);
      font-weight: 600;
    }
    .count {
      margin-left: auto;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      border-radius: 999px;
      padding: 0 8px;
      font-size: 12px;
    }
    .foot {
      margin-top: auto;
      padding-top: 16px;
    }
    main {
      min-width: 0;
      padding: 32px 40px 100px;
    }
    header h1 {
      margin: 0;
      font-size: 28px;
    }
    header p {
      margin: 4px 0 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .nudge {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-top: 16px;
      padding: 12px 16px;
      border-radius: 12px;
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }
    .nudge a {
      margin-left: auto;
      font-weight: 600;
      color: inherit;
    }
    .card {
      margin-top: 24px;
      max-width: 1100px;
    }
    .menu {
      display: none;
    }
    @media (max-width: 800px) {
      :host {
        display: block;
      }
      aside {
        padding: 8px 12px;
      }
      aside.closed > :not(.top) {
        display: none;
      }
      .menu {
        display: inline-flex;
      }
      main {
        padding: 16px 16px 100px;
      }
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
  `,
  template: `
    <aside [class.closed]="!open()" (click)="open.set(false)">
      <div class="top">
        <div class="brand">Scriba</div>
        <button
          class="menu"
          aria-label="Menu"
          (click)="$event.stopPropagation(); open.set(!open())"
        >
          <mat-icon>menu</mat-icon>
        </button>
      </div>
      <a class="book" routerLink="/projects">
        <mat-icon>auto_stories</mat-icon>
        <span
          ><b>{{ state.project()?.title ?? 'No book open' }}</b
          ><small>{{
            state.project() ? 'Switch book' : 'Choose a book'
          }}</small></span
        >
      </a>
      <nav aria-label="Main">
        @if (state.project()) {
          @for (group of groups; track group.title) {
            <h2>{{ group.title }}</h2>
            @for (item of group.items; track item.page) {
              <a [routerLink]="state.link(item.page)" routerLinkActive="on">
                <mat-icon>{{ item.icon }}</mat-icon
                >{{ item.label }}
                @if (item.page === 'review' && state.pending()) {
                  <span class="count">{{ state.pending() }}</span>
                }
              </a>
            }
          }
        }
        <h2>Studio setup</h2>
        @for (item of app; track item.page) {
          <a [routerLink]="'/' + item.page" routerLinkActive="on"
            ><mat-icon>{{ item.icon }}</mat-icon
            >{{ item.label }}</a
          >
        }
      </nav>
      <div class="foot"><app-theme-toggle /></div>
    </aside>
    <main>
      @if (help(); as h) {
        <header>
          <h1>{{ h[0] }}</h1>
          <p>{{ h[1] }}</p>
        </header>
      }
      @if (!state.modelReady()) {
        <div class="nudge">
          <mat-icon>bolt</mat-icon
          ><span>The assistant needs a model before it can answer.</span
          ><a routerLink="/providers">Choose a model →</a>
        </div>
      }
      <div class="card hosted hide-title"><router-outlet /></div>
    </main>
  `,
})
export class VariantA {
  protected readonly state = inject(PrototypeState);
  protected readonly open = signal(false);
  protected readonly help = computed(
    () => HELP[this.state.url().split('/').pop() ?? ''],
  );
  protected readonly groups = [
    {
      title: 'Write',
      items: [
        { page: 'manuscript', label: 'Manuscript', icon: 'menu_book' },
        { page: 'files', label: 'Files', icon: 'folder' },
        { page: 'graphs', label: 'Story maps', icon: 'account_tree' },
      ],
    },
    {
      title: 'Collaborate',
      items: [
        { page: 'chat', label: 'Assistant', icon: 'forum' },
        { page: 'review', label: 'Suggestions', icon: 'rate_review' },
      ],
    },
  ];
  protected readonly app = [
    { page: 'tools', label: 'Writing tools', icon: 'build' },
    { page: 'providers', label: 'AI models', icon: 'smart_toy' },
    { page: 'settings', label: 'Settings', icon: 'settings' },
  ];
}
