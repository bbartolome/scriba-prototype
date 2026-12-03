import { describe, expect, it } from 'vitest';
import { stripFrontMatter } from './front-matter';

describe('front matter', () => {
  it('F1 a YAML block between --- marks is hidden, and the text after it is kept', () => {
    expect(
      stripFrontMatter('---\ntitle: Zebra\nstatus: draft\n---\n\n# One\n'),
    ).toBe('# One\n');
  });

  it('F2 a closing ... ends the block, and a byte-order mark is dropped', () => {
    expect(stripFrontMatter('﻿---\nstatus: draft\n...\n\nText\n')).toBe(
      'Text\n',
    );
  });

  it('F3 a scene break with prose between it and the next --- is not front matter', () => {
    const text = '---\nThe rain came.\n---\n\nNext.\n';
    expect(stripFrontMatter(text)).toBe(text);
  });

  it('F4 a block that holds only a heading is not front matter', () => {
    const text = '---\n# Title\n---\n\nText\n';
    expect(stripFrontMatter(text)).toBe(text);
  });

  it('F5 the continuation lines of a list value belong to the block', () => {
    expect(stripFrontMatter('---\ntags:\n  - a\n  - b\n---\n# One\n')).toBe(
      '# One\n',
    );
  });

  it('F6 text without a leading block is unchanged', () => {
    const text = '# One\n\n---\n\nTwo\n';
    expect(stripFrontMatter(text)).toBe(text);
  });
});
