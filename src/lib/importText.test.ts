import { describe, expect, it } from 'vitest';
import { importedText } from './importText';
import { buildSessionFile } from './sessionFile';

describe('importedText', () => {
  it('keeps the text as written', () => {
    expect(importedText('# Titolo\n\nUna *riga*.')).toBe('# Titolo\n\nUna *riga*.');
  });

  it('drops the BOM, normalizes line endings and trailing blanks', () => {
    expect(importedText('\uFEFFuno\r\ndue\rtre\n\n  \n')).toBe('uno\ndue\ntre');
  });

  it('removes the heading of a file this app exported', () => {
    const file = buildSessionFile({ startedAt: Date.UTC(2026, 11, 25, 9), text: 'Prima.\n\nSeconda.' });
    expect(importedText(file.content)).toBe('Prima.\n\nSeconda.');
  });

  it('keeps any other first heading', () => {
    expect(importedText('# Undurable Words\n\nTesto')).toBe('# Undurable Words\n\nTesto');
  });

  it('gives an empty string for an empty file', () => {
    expect(importedText('')).toBe('');
    expect(importedText('\n\n')).toBe('');
  });
});
