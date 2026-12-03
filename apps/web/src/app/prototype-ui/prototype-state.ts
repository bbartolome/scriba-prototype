// PROTOTYPE, throwaway. Variant selection and the read-only data the three shells share.
import { Location } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';

export const VARIANTS = [
  { key: 'current', name: 'Today' },
  { key: 'A', name: 'Studio (grouped sidebar)' },
  { key: 'B', name: 'Desk (home + stages)' },
  { key: 'C', name: 'Page (writing first)' },
  { key: 'D', name: 'Combined (your picks)' },
] as const;

export interface Chapter {
  path: string;
  title: string;
  words: number;
  status: string;
  part: string;
}

const readVariant = (url: string) =>
  new URL(url, 'http://x').searchParams.get('variant') ?? undefined;

export const humanTitle = (path: string) => {
  const name = (path.split('/').pop() ?? path)
    .replace(/\.md$/, '')
    .replace(/-/g, ' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
};

@Injectable({ providedIn: 'root' })
export class PrototypeState {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  readonly variant = signal(readVariant(window.location.href));
  readonly url = signal(window.location.pathname);

  readonly projects = signal<{ id: string; title: string; active: boolean }[]>(
    [],
  );
  readonly chapters = signal<Chapter[]>([]);
  readonly words = signal(0);
  readonly pending = signal(0);
  readonly modelReady = signal(true);

  readonly project = computed(() => {
    const id = /^\/projects\/([^/]+)/.exec(this.url())?.[1];
    const all = this.projects();
    return all.find((p) => p.id === id) ?? all.find((p) => p.active);
  });

  constructor() {
    this.router.events.subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;
      const wanted = readVariant(event.urlAfterRedirects);
      if (wanted) this.variant.set(wanted);
      else this.writeUrl();
      this.url.set(event.urlAfterRedirects.split(/[?#]/)[0] ?? '/');
      void this.refresh();
    });
  }

  select(key: string) {
    this.variant.set(key);
    this.writeUrl();
  }

  /** The link target of a project page, or the project list when there is no project. */
  link(page: string): string {
    const id = this.project()?.id;
    return id ? `/projects/${id}/${page}` : '/projects';
  }

  private writeUrl() {
    const key = this.variant();
    if (!key) return;
    const url = new URL(window.location.href);
    url.searchParams.set('variant', key);
    this.location.replaceState(url.pathname, url.search);
  }

  async refresh() {
    const get = async <T>(path: string): Promise<T | undefined> => {
      const res = await fetch(path).catch(() => undefined);
      return res?.ok ? ((await res.json()) as T) : undefined;
    };
    const list = await get<{
      projects: { id: string; title: string; active: boolean }[];
    }>('/api/project-store/projects');
    this.projects.set(list?.projects ?? []);
    // A blank model means "automatic", so readiness is whether the effective provider answers.
    const effective = await fetch('/api/providers/effective-model').catch(
      () => undefined,
    );
    if (effective) this.modelReady.set(effective.ok);
    const id = this.project()?.id;
    if (!id) return;
    const manuscript = await get<{
      entries: Omit<Chapter, 'title'>[];
      totals: { manuscript: number };
    }>('/api/compile-export/manuscript');
    this.chapters.set(
      (manuscript?.entries ?? []).map((e) => ({
        ...e,
        title: humanTitle(e.path),
      })),
    );
    this.words.set(manuscript?.totals.manuscript ?? 0);
    const open = await get<{ changes: unknown[] }>(
      `/api/project-store/projects/${encodeURIComponent(id)}/pending`,
    );
    this.pending.set(open?.changes.length ?? 0);
  }

  async chapterText(path: string): Promise<string> {
    const id = this.project()?.id;
    if (!id) return '';
    const res = await fetch(
      `/api/project-store/projects/${encodeURIComponent(id)}/file?path=${encodeURIComponent(path)}`,
    );
    return res.ok ? ((await res.json()) as { content: string }).content : '';
  }
}
