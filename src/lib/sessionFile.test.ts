import { describe, expect, it } from 'vitest';
import { buildSessionFile, sessionFileName } from './sessionFile';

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
