import type { Seed } from '../types';

/**
 * Undurable decay of kept seeds (spec §10, M3). Opt-in and never punitive:
 * a seed not revisited shows less of itself over time (sentence, then a
 * clause, then keywords) but is never deleted. The full text is kept, so
 * re-reading or restarting from a seed renews it whole.
 */

export const DAY_MS = 86_400_000;
/** Days without a visit before stage 1 (clause) and stage 2 (keywords). */
export const DECAY_DAYS = [7, 21] as const;
export const KEYWORDS = 3;

export type Stage = 0 | 1 | 2;

export function decayStage(seed: Pick<Seed, 'renewedAt'>, now: number, enabled: boolean): Stage {
  if (!enabled) return 0;
  const days = (now - seed.renewedAt) / DAY_MS;
  if (days >= DECAY_DAYS[1]) return 2;
  if (days >= DECAY_DAYS[0]) return 1;
  return 0;
}

/** The seed's text without Markdown markers. */
export function plainText(text: string): string {
  return text
    .replace(/^(#{1,3} |[-*+] |\d{1,3}[.)] |> ?)/, '')
    .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '$1')
    .replace(/(?<![\p{L}\p{N}_])[*_](\S(?:.*?\S)?)[*_](?![\p{L}\p{N}_])/gu, '$1')
    .trim();
}

const words = (s: string) => s.split(/\s+/).filter(Boolean);

/** First clause: up to the first , ; : or dash, else the first half of the words. */
export function firstClause(text: string): string {
  const plain = plainText(text);
  const all = words(plain);
  if (all.length <= 3) return plain;
  const cut = /^(.+?\S)\s*[,;:—–]\s/u.exec(plain);
  if (cut && words(cut[1]!).length >= 2) return `${cut[1]}…`;
  return `${all.slice(0, Math.ceil(all.length / 2)).join(' ')}…`;
}

/** The longest words, in their original order. */
export function keywords(text: string, n = KEYWORDS): string {
  const all = words(plainText(text))
    .map((w, i) => ({ w: w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), i }))
    .filter((x) => x.w.length > 0);
  const top = [...all]
    .sort((a, b) => b.w.length - a.w.length || a.i - b.i)
    .slice(0, n)
    .sort((a, b) => a.i - b.i);
  return top.map((x) => x.w).join(' · ');
}

export function decayedText(text: string, stage: Stage): string {
  if (stage === 2) return keywords(text);
  if (stage === 1) return firstClause(text);
  return text;
}

export function renew<T extends Seed>(seed: T, now: number): T {
  return { ...seed, renewedAt: now };
}
