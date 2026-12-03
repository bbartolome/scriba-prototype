import { describe, expect, it } from 'vitest';
import { slugFromTitle } from '../src/project-store/folder-name';

// The folder name a book gets from its title (P11). The API saves under this name, and the web app shows it
// before the save, so these cases pin the rule both read.
describe('slugFromTitle', () => {
  it('lower-cases a title and joins its words with hyphens', () => {
    expect(slugFromTitle('The Lighthouse')).toBe('the-lighthouse');
    expect(slugFromTitle('Chapter 1: The Start!')).toBe('chapter-1-the-start');
  });

  it('drops accents and trims the hyphens at both ends', () => {
    expect(slugFromTitle('  Café Déjà vu  ')).toBe('cafe-deja-vu');
    expect(slugFromTitle('--Notes--')).toBe('notes');
  });

  it('is undefined when no ASCII letter or digit is left', () => {
    expect(slugFromTitle('')).toBeUndefined();
    expect(slugFromTitle('!!!')).toBeUndefined();
    expect(slugFromTitle('日本語')).toBeUndefined();
  });

  it('keeps at most 64 characters and never ends in a hyphen', () => {
    expect(slugFromTitle('a'.repeat(70))).toBe('a'.repeat(64));
    expect(slugFromTitle(`${'x'.repeat(63)} y`)).toBe('x'.repeat(63));
  });
});
