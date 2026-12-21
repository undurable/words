import { describe, expect, it } from 'vitest';
import { DAY_MS, decayStage, decayedText, firstClause, keywords, plainText, renew } from './decay';

const t0 = new Date(2026, 11, 1).getTime();
const seed = { id: 's', text: 'Marta apre il cassetto, e trova un biglietto scritto a mano.', createdAt: t0, renewedAt: t0, sourceSessionId: 'x' };

describe('decayStage', () => {
  it('never decays when the user has not opted in', () => {
    expect(decayStage(seed, t0 + 100 * DAY_MS, false)).toBe(0);
  });

  it('moves to a clause after 7 days and to keywords after 21, then stops', () => {
    expect(decayStage(seed, t0 + 7 * DAY_MS - 1, true)).toBe(0);
    expect(decayStage(seed, t0 + 7 * DAY_MS, true)).toBe(1);
    expect(decayStage(seed, t0 + 21 * DAY_MS - 1, true)).toBe(1);
    expect(decayStage(seed, t0 + 21 * DAY_MS, true)).toBe(2);
    expect(decayStage(seed, t0 + 1000 * DAY_MS, true)).toBe(2);
  });

  it('starts over from a renewal', () => {
    const renewed = renew(seed, t0 + 30 * DAY_MS);
    expect(decayStage(renewed, t0 + 31 * DAY_MS, true)).toBe(0);
    expect(renewed.text).toBe(seed.text);
  });
});

describe('plainText', () => {
  it('drops Markdown markers', () => {
    expect(plainText('## Il **biglietto** è _vecchio_')).toBe('Il biglietto è vecchio');
    expect(plainText('- una *voce*')).toBe('una voce');
    expect(plainText('nome_utente resta')).toBe('nome_utente resta');
  });
});

describe('firstClause', () => {
  it('cuts at the first comma, semicolon, colon or dash', () => {
    expect(firstClause(seed.text)).toBe('Marta apre il cassetto…');
    expect(firstClause('Non so cosa scrivere; poi scrivo lo stesso.')).toBe('Non so cosa scrivere…');
    expect(firstClause('Una cosa sola — e poi nient’altro davvero.')).toBe('Una cosa sola…');
  });

  it('falls back to the first half of the words', () => {
    expect(firstClause('La cucina è fredda e il caffè non è pronto.')).toBe('La cucina è fredda e…');
  });

  it('keeps very short sentences whole', () => {
    expect(firstClause('Poi lo piega.')).toBe('Poi lo piega.');
  });
});

describe('keywords', () => {
  it('keeps the three longest words in their original order', () => {
    expect(keywords(seed.text)).toBe('cassetto · biglietto · scritto');
  });

  it('strips punctuation and Markdown', () => {
    expect(keywords('«Vieni?» disse **Margherita**, sottovoce.')).toBe('Vieni · Margherita · sottovoce');
  });
});

describe('decayedText', () => {
  it('maps each stage to its form', () => {
    expect(decayedText(seed.text, 0)).toBe(seed.text);
    expect(decayedText(seed.text, 1)).toBe('Marta apre il cassetto…');
    expect(decayedText(seed.text, 2)).toBe('cassetto · biglietto · scritto');
  });
});
