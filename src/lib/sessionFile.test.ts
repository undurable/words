import { describe, expect, it } from 'vitest';
import { asPlainText, buildSessionFile, firstWordsSlug, sessionFileName, withFirstWords } from './sessionFile';

const startedAt = new Date(2026, 11, 20, 7, 5).getTime(); // local time

describe('sessionFileName', () => {
  it('uses the local date and time of the session start', () => {
    expect(sessionFileName(startedAt)).toBe('undurable-words-2026-12-20-0705.md');
  });
});

describe('buildSessionFile', () => {
  const base = {
    startedAt,
    text: '  ## Il biglietto\nTrova un **biglietto**.\n- Lo legge due volte.  ',
  };

  it('writes a title and the text, keeping the user\'s own Markdown', () => {
    const file = buildSessionFile(base);
    expect(file.name).toBe('undurable-words-2026-12-20-0705.md');
    expect(file.type).toBe('text/markdown;charset=utf-8');
    expect(file.content).toBe('# Undurable Words · 2026-12-20\n\n## Il biglietto\nTrova un **biglietto**.\n- Lo legge due volte.\n');
  });

  it('normalizes line endings to \\n', () => {
    const file = buildSessionFile({ ...base, text: 'uno\r\ndue\rtre' });
    expect(file.content).toContain('uno\ndue\ntre');
    expect(file.content).not.toContain('\r');
  });
});

describe('firstWordsSlug', () => {
  it('takes the first six words, without Markdown or punctuation', () => {
    expect(firstWordsSlug('## Il **mare**, di sera\n\n- è blu e calmo')).toBe('il-mare-di-sera-è-blu');
    expect(firstWordsSlug("Perché l'ho scritto?")).toBe('perché-l-ho-scritto');
  });

  it('stays within 32 characters, on whole words', () => {
    expect(firstWordsSlug('Improvvisamente qualcuno attraversò')).toBe('improvvisamente-qualcuno');
    expect(firstWordsSlug('a'.repeat(50))).toBe('a'.repeat(32));
  });

  it('is empty when there are no words', () => {
    expect(firstWordsSlug(' … — *** ')).toBe('');
  });
});

describe('withFirstWords', () => {
  it('adds the words of the text, not of the heading, and keeps the content', () => {
    const file = buildSessionFile({ startedAt, text: 'Il biglietto.' });
    expect(withFirstWords(file)).toEqual({ ...file, name: 'undurable-words-2026-12-20-0705-il-biglietto.md' });
  });

  it('keeps the plain name when the text has no words', () => {
    expect(withFirstWords(buildSessionFile({ startedAt, text: '…' })).name).toBe('undurable-words-2026-12-20-0705.md');
  });
});

describe('asPlainText', () => {
  it('changes the extension and the type, never the content', () => {
    const file = buildSessionFile({ startedAt, text: 'Un **testo**.' });
    expect(asPlainText(file)).toEqual({ name: 'undurable-words-2026-12-20-0705.txt', content: file.content, type: 'text/plain;charset=utf-8' });
  });
});
