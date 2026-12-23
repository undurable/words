import { fadeOpacity } from './fade';

/**
 * A small, line-based Markdown reader for live styling while writing.
 *
 * Supported: **bold**, *italic* / _italic_, # / ## / ### headings,
 * - * + bullets, 1. 1) numbered items, > quotes. Nothing else: the text
 * itself never changes, markers stay visible (styled muted), and the
 * download keeps the raw Markdown.
 */

export type Block = 'p' | 'h1' | 'h2' | 'h3' | 'ul' | 'ol' | 'quote';

export type Run = { text: string; bold: boolean; italic: boolean; mark: boolean };

export type MdLine = { block: Block; runs: Run[] };

const BLOCKS: [RegExp, (m: RegExpExecArray) => Block][] = [
  [/^(#{1,3}) /, (m) => `h${m[1]!.length}` as Block],
  [/^[-*+] /, () => 'ul'],
  [/^\d{1,3}[.)] /, () => 'ol'],
  [/^> ?/, () => 'quote'],
];

type Inline = { re: RegExp; marker: number; bold: boolean };

const INLINE: Inline[] = [
  { re: /\*\*(?=\S)([^\n]*?\S)\*\*/u, marker: 2, bold: true },
  { re: /\*(?=[^\s*])([^*\n]*?[^\s*])\*/u, marker: 1, bold: false },
  // Underscores only at word edges, so snake_case stays plain.
  { re: /(?<![\p{L}\p{N}_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])/u, marker: 1, bold: false },
];

/** Inline emphasis. Only closed pairs are styled. */
export function parseInline(text: string, bold = false, italic = false): Run[] {
  const out: Run[] = [];
  let rest = text;
  while (rest.length > 0) {
    let best: { p: Inline; m: RegExpExecArray } | null = null;
    for (const p of INLINE) {
      const m = p.re.exec(rest);
      if (m && (best === null || m.index < best.m.index)) best = { p, m };
    }
    if (!best) {
      out.push({ text: rest, bold, italic, mark: false });
      break;
    }
    const { p, m } = best;
    if (m.index > 0) out.push({ text: rest.slice(0, m.index), bold, italic, mark: false });
    const marker = m[0].slice(0, p.marker);
    const b = bold || p.bold;
    const i = italic || !p.bold;
    out.push({ text: marker, bold: b, italic: i, mark: true });
    out.push(...parseInline(m[1]!, b, i));
    out.push({ text: marker, bold: b, italic: i, mark: true });
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

export function parseLine(line: string): MdLine {
  for (const [re, block] of BLOCKS) {
    const m = re.exec(line);
    if (m) {
      return {
        block: block(m),
        runs: [{ text: m[0], bold: false, italic: false, mark: true }, ...parseInline(line.slice(m[0].length))],
      };
    }
  }
  return { block: 'p', runs: parseInline(line) };
}

export function parseMarkdown(text: string): MdLine[] {
  return text.split('\n').map(parseLine);
}

export type FadedRun = Run & { opacity: number };
export type FadedLine = { block: Block; runs: FadedRun[] };

/**
 * Index of the word the caret is in or touches; the word after it when the
 * caret follows a space; the last word when it is past them all.
 */
export function wordAt(text: string, offset: number): number {
  const total = text.match(/\S+/g)?.length ?? 0;
  const before = text.slice(0, offset);
  const count = before.match(/\S+/g)?.length ?? 0;
  const inWord = count > 0 && /\S$/.test(before);
  return Math.max(0, Math.min(total - 1, inWord ? count - 1 : count));
}

/**
 * Markdown lines with the word fade of spec §4 applied: each piece of a
 * run gets the opacity of the word it belongs to, counted over the whole
 * text, so a word split by markers ("**pro**nto") fades as one. Distance is
 * counted from the word at `focus` (a text offset, the caret), which is the
 * last word when the caret is at the end.
 */
export function fadeMarkdown(text: string, focus = text.length): FadedLine[] {
  const lines = parseMarkdown(text);
  const center = wordAt(text, focus);
  let word = -1;
  let afterSpace = true;
  let current = 1;
  return lines.map((line) => {
    afterSpace = true; // a newline separates words
    const runs: FadedRun[] = [];
    for (const run of line.runs) {
      for (const piece of run.text.split(/(\s+)/)) {
        if (piece === '') continue;
        if (/^\s+$/.test(piece)) {
          afterSpace = true;
        } else {
          if (afterSpace) {
            word++;
            current = fadeOpacity(Math.abs(center - word));
          }
          afterSpace = false;
        }
        const last = runs[runs.length - 1];
        if (last && last.opacity === current && last.bold === run.bold && last.italic === run.italic && last.mark === run.mark) {
          last.text += piece;
        } else {
          runs.push({ ...run, text: piece, opacity: current });
        }
      }
    }
    return { block: line.block, runs };
  });
}
