// The folder name a book gets from its title when its author names no folder (P11): ASCII letters and
// digits, lower-cased, runs of anything else as one hyphen, at most 64 characters, no trailing hyphen.
// Undefined when nothing is left, so the author must name the folder. The API saves a book under this
// name and the web app shows it before the save, so both read this one function.
export function slugFromTitle(title: string): string | undefined {
  const slug = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
  return slug === '' ? undefined : slug;
}
