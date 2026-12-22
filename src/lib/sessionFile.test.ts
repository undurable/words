import { describe, expect, it } from 'vitest';
import { buildSessionFile, sessionFileName } from './sessionFile';

const startedAt = new Date(2026, 11, 20, 7, 5).getTime(); // local time
const labels = { nextLine: 'Domani riparti da qui', seed: 'La frase che resta' };

describe('sessionFileName', () => {
  it('uses the local date and time of the session start', () => {
    expect(sessionFileName(startedAt)).toBe('undurable-words-2026-12-20-0705.md');
  });
});

describe('buildSessionFile', () => {
  const base = {
    startedAt,
    scaffold: 'Marta apre il cassetto.',
    text: '  ## Il biglietto\nTrova un **biglietto**.\n- Lo legge due volte.  ',
  };
  const close = { nextLine: 'Il biglietto è firmato.', labels, seed: null };

  it('writes Markdown in order, keeping the user\'s own Markdown', () => {
    const file = buildSessionFile({ ...base, close: { ...close, seed: 'Trova un **biglietto**.' } });
    expect(file.name).toBe('undurable-words-2026-12-20-0705.md');
    expect(file.type).toBe('text/markdown;charset=utf-8');
    expect(file.content).toBe(
      [
        '# Undurable Words · 2026-12-20',
        '',
        '> Marta apre il cassetto.',
        '',
        '## Il biglietto\nTrova un **biglietto**.\n- Lo legge due volte.',
        '',
        '---',
        '',
        '**Domani riparti da qui:** Il biglietto è firmato.',
        '',
        '**La frase che resta:** Trova un **biglietto**.',
        '',
      ].join('\n'),
    );
  });

  it('leaves out the seed when nothing was kept', () => {
    const file = buildSessionFile({ ...base, close });
    expect(file.content).not.toContain('La frase che resta');
    expect(file.content.endsWith('**Domani riparti da qui:** Il biglietto è firmato.\n')).toBe(true);
  });

  it('leaves out the scaffold when the sheet was blank', () => {
    const file = buildSessionFile({ ...base, scaffold: '', close });
    expect(file.content.startsWith('# Undurable Words · 2026-12-20\n\n## Il biglietto')).toBe(true);
  });

  it('has only the text when exported while writing', () => {
    expect(buildSessionFile({ ...base, scaffold: '', text: 'Una riga.' }).content).toBe('# Undurable Words · 2026-12-20\n\nUna riga.\n');
  });

  it('normalizes line endings to \\n', () => {
    const file = buildSessionFile({ ...base, text: 'uno\r\ndue\rtre' });
    expect(file.content).toContain('uno\ndue\ntre');
    expect(file.content).not.toContain('\r');
  });
});
