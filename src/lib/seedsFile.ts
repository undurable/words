import type { Seed } from '../types';

/**
 * JSON export and import of seeds (spec §10, M4). Only seeds: never
 * session text, settings or flags. Sync stays out of scope.
 */

export const SEEDS_FORMAT = 'undurable-words/seeds';
export const SEEDS_VERSION = 1;

export type SeedsExport = {
  format: typeof SEEDS_FORMAT;
  version: typeof SEEDS_VERSION;
  exportedAt: string;
  seeds: Seed[];
};

const pad = (n: number) => String(n).padStart(2, '0');

export function seedsFileName(now: number): string {
  const d = new Date(now);
  return `undurable-words-semi-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

export function buildSeedsExport(seeds: Seed[], now: number): string {
  const data: SeedsExport = { format: SEEDS_FORMAT, version: SEEDS_VERSION, exportedAt: new Date(now).toISOString(), seeds };
  return JSON.stringify(data, null, 2) + '\n';
}

export class SeedsFileError extends Error {}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Reads an export. Tolerates missing optional fields; rejects anything that
 * is not a seeds export, or a seed without text.
 */
export function parseSeedsExport(json: string, now: number, newId: () => string): Seed[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new SeedsFileError('not JSON');
  }
  if (typeof data !== 'object' || data === null || (data as { format?: unknown }).format !== SEEDS_FORMAT) {
    throw new SeedsFileError('not a seeds export');
  }
  const list = (data as { seeds?: unknown }).seeds;
  if (!Array.isArray(list)) throw new SeedsFileError('no seeds');
  return list.map((raw) => {
    const s = raw as Partial<Record<keyof Seed, unknown>>;
    if (typeof s?.text !== 'string' || s.text.trim() === '') throw new SeedsFileError('seed without text');
    const createdAt = isFiniteNumber(s.createdAt) ? s.createdAt : now;
    return {
      id: typeof s.id === 'string' && s.id ? s.id : newId(),
      text: s.text,
      createdAt,
      renewedAt: isFiniteNumber(s.renewedAt) ? s.renewedAt : createdAt,
      sourceSessionId: typeof s.sourceSessionId === 'string' ? s.sourceSessionId : 'import',
    };
  });
}

/**
 * Adds imported seeds to the current ones, by id. A seed already present
 * keeps the most recent renewal. Returns the merged list, oldest first, and
 * how many seeds are new.
 */
export function mergeSeeds(current: Seed[], incoming: Seed[]): { seeds: Seed[]; added: number } {
  const byId = new Map(current.map((s) => [s.id, s]));
  let added = 0;
  for (const s of incoming) {
    const existing = byId.get(s.id);
    if (!existing) {
      byId.set(s.id, s);
      added++;
    } else if (s.renewedAt > existing.renewedAt) {
      byId.set(s.id, { ...existing, renewedAt: s.renewedAt });
    }
  }
  const seeds = [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
  return { seeds, added };
}
