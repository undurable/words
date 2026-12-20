import { describe, expect, it } from 'vitest';
import { createTranslate, prompts, statsLine } from './strings';

describe('createTranslate', () => {
  it('returns the Italian copy by default table', () => {
    expect(createTranslate('it')('toast.noDelete')).toBe('Qui non si cancella. Vai avanti.');
  });

  it('fills placeholders and leaves unknown ones', () => {
    const t = createTranslate('it');
    expect(t('end.downloadedNote', { file: 'a.txt' })).toBe('a.txt è sul tuo dispositivo. Qui il testo sparisce con «Fatto».');
    expect(t('time.sec', {})).toBe('{s} s');
  });
});

describe('statsLine', () => {
  const t = createTranslate('it');
  it('uses the singular for one word', () => {
    expect(statsLine(t, 'it', 1, 5)).toBe('1 parola in 5 s. Il resto è sfumato.');
  });
  it('formats minutes and seconds', () => {
    expect(statsLine(t, 'it', 212, 605)).toBe('212 parole in 10 min 5 s. Il resto è sfumato.');
  });
});

describe('prompts', () => {
  it('has the same number of prompts in every locale', () => {
    expect(prompts('en')).toHaveLength(prompts('it').length);
  });
});
