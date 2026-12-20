import type { Locale } from '../types';

/**
 * Abbreviations after which `Intl.Segmenter` wrongly ends a sentence.
 * Lowercase, without the final dot.
 */
const ABBREVIATIONS: Record<Locale, readonly string[]> = {
  it: ['dott', 'dr', 'sig', 'sigg', 'sig.ra', 'sig.na', 'prof', 'prof.ssa', 'ing', 'avv', 'arch', 'geom', 'on', 'pag', 'pagg', 'cap', 'es', 'ecc', 'cfr', 'vs', 'n', 'nn', 'art', 'p.es'],
  en: ['mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'jr', 'sr', 'vs', 'etc', 'e.g', 'i.e', 'cf', 'no', 'p', 'pp', 'fig'],
};

function endsWithAbbreviation(segment: string, locale: Locale): boolean {
  const match = /(?:^|[\s«"“'(])([\p{L}.]+)\.$/u.exec(segment.trimEnd());
  if (!match) return false;
  return ABBREVIATIONS[locale].includes(match[1]!.toLowerCase());
}

function startsLowercase(segment: string): boolean {
  const first = /\p{L}/u.exec(segment);
  return first !== null && first[0] !== first[0].toUpperCase();
}

function rawSegments(text: string, locale: Locale): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(locale, { granularity: 'sentence' });
    // Unicode does not end a sentence at "…", but writers (and phone
    // keyboards, which turn "..." into "…") do when a capital follows.
    return Array.from(segmenter.segment(text), (s) => s.segment).flatMap((s) =>
      s.split(/(?<=…\s+)(?=[\p{Lu}«“"])/u),
    );
  }
  return text.match(/[^.!?…\n]+[.!?…]*\s*/g) ?? [];
}

/**
 * Splits session text into sentences (spec §4, Seed).
 *
 * Uses `Intl.Segmenter`, adds a break after "…" before a capital, then
 * repairs two common false breaks:
 * after a known abbreviation ("il dott. Rossi"), and before a fragment
 * that starts lowercase (dialogue such as "«Vieni?» disse.").
 * Fragments of one character are dropped, as in the prototype.
 */
export function splitSentences(text: string, locale: Locale): string[] {
  const merged: string[] = [];
  for (const segment of rawSegments(text, locale)) {
    const prev = merged[merged.length - 1];
    const prevHasNewline = prev !== undefined && /\n\s*$/.test(prev);
    if (prev !== undefined && !prevHasNewline && (endsWithAbbreviation(prev, locale) || startsLowercase(segment))) {
      merged[merged.length - 1] = prev + segment;
    } else {
      merged.push(segment);
    }
  }
  return merged.map((s) => s.trim()).filter((s) => s.length > 1);
}

/** Number of words in a text. */
export function countWords(text: string): number {
  return text.trim().match(/\S+/g)?.length ?? 0;
}
