import { describe, expect, it } from 'vitest';
import type { Seed } from '../types';
import { buildSeedsExport, mergeSeeds, parseSeedsExport, SeedsFileError, seedsFileName } from './seedsFile';

const now = new Date(2026, 11, 20, 10, 0).getTime();
const a: Seed = { id: 'a', text: 'Prima.', createdAt: 1, renewedAt: 1, sourceSessionId: 's1' };
const b: Seed = { id: 'b', text: 'Seconda.', createdAt: 2, renewedAt: 5, sourceSessionId: 's2' };
let n = 0;
const newId = () => `new-${++n}`;

describe('seedsFileName', () => {
  it('uses the local date', () => {
    expect(seedsFileName(now)).toBe('undurable-words-semi-2026-12-20.json');
  });
});

describe('export and parse', () => {
  it('round-trips seeds', () => {
    expect(parseSeedsExport(buildSeedsExport([a, b], now), now, newId)).toEqual([a, b]);
  });

  it('fills missing optional fields', () => {
    const json = JSON.stringify({ format: 'undurable-words/seeds', version: 1, seeds: [{ text: 'Sola.' }] });
    const [seed] = parseSeedsExport(json, now, newId);
    expect(seed).toMatchObject({ text: 'Sola.', createdAt: now, renewedAt: now, sourceSessionId: 'import' });
    expect(seed!.id).toMatch(/^new-/);
  });

  it('rejects files that are not a seeds export', () => {
    expect(() => parseSeedsExport('nope', now, newId)).toThrow(SeedsFileError);
    expect(() => parseSeedsExport('{"seeds":[]}', now, newId)).toThrow(SeedsFileError);
    expect(() => parseSeedsExport('{"format":"undurable-words/seeds","seeds":[{"text":" "}]}', now, newId)).toThrow(SeedsFileError);
  });
});

describe('mergeSeeds', () => {
  it('adds new seeds and counts them', () => {
    const { seeds, added } = mergeSeeds([a], [b]);
    expect(added).toBe(1);
    expect(seeds.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('keeps existing seeds, with the most recent renewal', () => {
    const { seeds, added } = mergeSeeds([b], [{ ...b, text: 'altro', renewedAt: 9 }, a]);
    expect(added).toBe(1);
    expect(seeds.find((s) => s.id === 'b')).toEqual({ ...b, renewedAt: 9 });
  });

  it('does nothing when importing the same seeds again', () => {
    expect(mergeSeeds([a, b], [a, b])).toEqual({ seeds: [a, b], added: 0 });
  });
});
