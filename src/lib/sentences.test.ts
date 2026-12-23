import { describe, expect, it } from 'vitest';
import { countWords, splitSentences } from './sentences';

describe('splitSentences (it)', () => {
  it('splits plain sentences', () => {
    expect(splitSentences('La cucina è fredda. Il caffè non è pronto! Dove vai?', 'it')).toEqual([
      'La cucina è fredda.',
      'Il caffè non è pronto!',
      'Dove vai?',
    ]);
  });

  it('does not break after abbreviations', () => {
    expect(splitSentences('Il dott. Rossi è arrivato. Poi è andato via.', 'it')).toEqual([
      'Il dott. Rossi è arrivato.',
      'Poi è andato via.',
    ]);
    expect(splitSentences('Ho visto il sig. Bianchi, il prof. Verdi ecc. e altri. Fine.', 'it')).toEqual([
      'Ho visto il sig. Bianchi, il prof. Verdi ecc. e altri.',
      'Fine.',
    ]);
  });

  it('handles ellipses', () => {
    expect(splitSentences('Forse… non so. Ma sì.', 'it')).toEqual(['Forse… non so.', 'Ma sì.']);
    expect(splitSentences('Forse... non so. Ma sì.', 'it')).toEqual(['Forse... non so.', 'Ma sì.']);
    expect(splitSentences('Aspetto… Niente.', 'it')).toEqual(['Aspetto…', 'Niente.']);
  });

  it('keeps dialogue tags with their quote', () => {
    expect(splitSentences('«Vieni?» disse. «No.»', 'it')).toEqual(['«Vieni?» disse.', '«No.»']);
  });

  it('splits sentences written without capitals', () => {
    expect(splitSentences('prima frase. seconda frase. «terza.» quarta', 'it')).toEqual([
      'prima frase.',
      'seconda frase.',
      '«terza.»',
      'quarta',
    ]);
  });

  it('treats a newline as a break, also before lowercase', () => {
    expect(splitSentences('prima riga\nseconda riga senza punto', 'it')).toEqual([
      'prima riga',
      'seconda riga senza punto',
    ]);
  });

  it('drops one-character fragments and empty text', () => {
    expect(splitSentences('', 'it')).toEqual([]);
    expect(splitSentences('   ', 'it')).toEqual([]);
    expect(splitSentences('Ciao. A', 'it')).toEqual(['Ciao.']);
  });
});

describe('splitSentences (en)', () => {
  it('does not break after abbreviations', () => {
    expect(splitSentences('Mr. Smith met Dr. Jones. They talked.', 'en')).toEqual([
      'Mr. Smith met Dr. Jones.',
      'They talked.',
    ]);
    expect(splitSentences('I paid e.g. ten dollars. Then I left.', 'en')).toEqual([
      'I paid e.g. ten dollars.',
      'Then I left.',
    ]);
  });

  it('handles ellipses and mixed punctuation', () => {
    expect(splitSentences('Well... I guess. Maybe? Yes!', 'en')).toEqual(['Well...', 'I guess.', 'Maybe?', 'Yes!']);
  });
});

describe('countWords', () => {
  it('counts words separated by any whitespace', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  uno  due\ntre ')).toBe(3);
  });
});
