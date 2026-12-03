import { describe, expect, it } from 'vitest';
import { chapterTitleOf, fallbackTitleOf, headingOf } from './chapter-title';

describe('chapter titles', () => {
  it('T1 the title is the first level-one heading, after front matter', () => {
    const text =
      '---\ntitle: Zebra Anthem\nstatus: draft\n---\n\n# The Storm\n\nRain.\n';
    expect(headingOf(text)).toBe('The Storm');
    expect(chapterTitleOf(text, 'drafts/ch01.md')).toBe('The Storm');
  });

  it('T2 a level-one heading inside a code fence is not the title', () => {
    const text = '```\n# Not a title\n```\n\n# Real title\n';
    expect(headingOf(text)).toBe('Real title');
  });

  it('T3 a closing ... fence ends the front matter, and a BOM is ignored', () => {
    expect(headingOf('﻿---\nstatus: draft\n...\n\n# Opening\n')).toBe(
      'Opening',
    );
  });

  it('T4 level-two headings and headings without a space are not titles', () => {
    expect(headingOf('## Sub\n\n#Tight\n\n# Title\n')).toBe('Title');
    expect(headingOf('## Sub only\n')).toBeUndefined();
  });

  it('T5 closing marks and attributes are dropped from the title', () => {
    expect(headingOf('# The Storm ##\n')).toBe('The Storm');
    expect(headingOf('# The Storm {#storm}\n')).toBe('The Storm');
  });

  it('T6 without a heading, the file name gives the title', () => {
    expect(chapterTitleOf('Just prose.\n', 'drafts/the-storm.md')).toBe(
      'The storm',
    );
    expect(fallbackTitleOf('drafts/ch_01.md')).toBe('Ch 01');
    expect(fallbackTitleOf('drafts/nested/ark.MD')).toBe('Ark');
  });

  it('T7 an empty heading does not count, and the file name is used', () => {
    expect(headingOf('#   \n\nText\n')).toBeUndefined();
    expect(chapterTitleOf('#   \n', 'drafts/ch02.md')).toBe('Ch02');
  });

  it('T8 a leading --- that is a scene break does not hide the heading after it', () => {
    const text = '---\n# Opening\n\nSome prose.\n\n---\n\nMore prose.\n';
    expect(headingOf(text)).toBe('Opening');
    expect(chapterTitleOf(text, 'drafts/ch01.md')).toBe('Opening');
  });

  it('T9 a heading underlined with === is the title', () => {
    expect(headingOf('Setext title\n============\n\nBody.\n')).toBe(
      'Setext title',
    );
  });

  it('T10 an HTML comment and a fenced block hold no title', () => {
    const text = '<!-- # Hidden -->\n\n```md\n# Fenced\n```\n\n# Shown\n';
    expect(headingOf(text)).toBe('Shown');
  });

  it('T11 the title is plain text: its markup and its entities are not shown', () => {
    expect(
      headingOf('# *The* [Storm](https://example.com) `x` &amp; more\n'),
    ).toBe('The Storm x & more');
  });

  it('T12 a heading inside a quote or a list is not the title', () => {
    expect(headingOf('> # Quoted\n\n- # Listed\n\n# Real\n')).toBe('Real');
  });
});
