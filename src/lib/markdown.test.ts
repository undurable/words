import { describe, expect, it } from 'vitest';
import { fadeMarkdown, wordAt, parseInline, parseLine, parseMarkdown, type Run } from './markdown';

const plain = (text: string): Run => ({ text, bold: false, italic: false, mark: false });
const show = (runs: Run[]) =>
  runs.map((r) => (r.mark ? `[${r.text}]` : r.bold && r.italic ? `<bi:${r.text}>` : r.bold ? `<b:${r.text}>` : r.italic ? `<i:${r.text}>` : r.text)).join('');

describe('parseInline', () => {
  it('leaves plain text alone', () => {
    expect(parseInline('Il caffè è pronto.')).toEqual([plain('Il caffè è pronto.')]);
  });

  it('styles bold and italic, keeping markers', () => {
    expect(show(parseInline('Il **caffè** è *pronto*.'))).toBe('Il [**]<b:caffè>[**] è [*]<i:pronto>[*].');
    expect(show(parseInline('un _corsivo_ qui'))).toBe('un [_]<i:corsivo>[_] qui');
  });

  it('nests italic inside bold', () => {
    expect(show(parseInline('**molto *forte* davvero**'))).toBe('[**]<b:molto >[*]<bi:forte>[*]<b: davvero>[**]');
  });

  it('does not style unclosed or spaced markers while typing', () => {
    expect(show(parseInline('Il **caffè'))).toBe('Il **caffè');
    expect(show(parseInline('due * tre * quattro'))).toBe('due * tre * quattro');
    expect(show(parseInline('** spazio **'))).toBe('** spazio **');
  });

  it('keeps snake_case and in-word underscores plain', () => {
    expect(show(parseInline('la variabile nome_utente_x'))).toBe('la variabile nome_utente_x');
  });

  it('keeps every character, in order', () => {
    const text = 'A **b *c* d** _e_ f*';
    expect(parseInline(text).map((r) => r.text).join('')).toBe(text);
  });
});

describe('parseLine', () => {
  it('recognizes headings 1 to 3 only with a space', () => {
    expect(parseLine('# Titolo').block).toBe('h1');
    expect(parseLine('## Sotto').block).toBe('h2');
    expect(parseLine('### Terzo').block).toBe('h3');
    expect(parseLine('#### Quarto').block).toBe('p');
    expect(parseLine('#hashtag').block).toBe('p');
  });

  it('recognizes lists and quotes', () => {
    expect(parseLine('- uno').block).toBe('ul');
    expect(parseLine('* due').block).toBe('ul');
    expect(parseLine('3. tre').block).toBe('ol');
    expect(parseLine('4) quattro').block).toBe('ol');
    expect(parseLine('> citazione').block).toBe('quote');
    expect(parseLine('>senza spazio').block).toBe('quote');
  });

  it('marks the block prefix and parses the rest inline', () => {
    expect(show(parseLine('## Un **titolo**').runs)).toBe('[## ]Un [**]<b:titolo>[**]');
    expect(show(parseLine('- *voce*').runs)).toBe('[- ][*]<i:voce>[*]');
  });
});

describe('parseMarkdown', () => {
  it('splits on newlines, keeping empty lines', () => {
    expect(parseMarkdown('# A\n\nb').map((l) => l.block)).toEqual(['h1', 'p', 'p']);
  });
});

describe('fadeMarkdown', () => {
  it('keeps the whole text', () => {
    const text = '# Titolo\n- **uno** due\n> tre';
    const lines = fadeMarkdown(text);
    expect(lines.map((l) => l.runs.map((r) => r.text).join('')).join('\n')).toBe(text);
  });

  it('fades by word over the whole text, a marked-up word as one', () => {
    const words = Array.from({ length: 100 }, (_, i) => `w${i}`);
    words[0] = '**pro**nto';
    const lines = fadeMarkdown(words.join(' '));
    const first = lines[0]!.runs.filter((r) => /pro|nto|\*\*/.test(r.text) && !r.text.includes('w'));
    expect(new Set(first.map((r) => r.opacity))).toEqual(new Set([0.14])); // d = 99
    const last = lines[0]!.runs[lines[0]!.runs.length - 1]!;
    expect(last.opacity).toBe(1);
  });

  it('counts a newline as a word break', () => {
    const lines = fadeMarkdown('uno\ndue');
    expect(lines).toHaveLength(2);
    expect(lines[1]!.runs[0]!.text).toBe('due');
  });
});

describe('wordAt', () => {
  it('finds the word at the caret', () => {
    expect(wordAt('uno due tre', 11)).toBe(2);
    expect(wordAt('uno due tre ', 12)).toBe(2);
    expect(wordAt('uno due tre', 5)).toBe(1);
    expect(wordAt('uno due tre', 4)).toBe(1);
    expect(wordAt('uno due tre', 3)).toBe(0);
    expect(wordAt('uno due tre', 0)).toBe(0);
    expect(wordAt('', 0)).toBe(0);
  });

  it('fades from the caret when it is not at the end', () => {
    const words = Array.from({ length: 100 }, (_, i) => `w${i}`);
    const text = words.join(' ');
    const atStart = fadeMarkdown(text, 0)[0]!.runs;
    expect(atStart[0]!.opacity).toBe(1);
    expect(atStart[atStart.length - 1]!.opacity).toBe(0.14);
  });
});
