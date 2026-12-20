import { describe, expect, it } from 'vitest';
import { isTimeUp, remainingFraction, remainingMs } from './timer';

const run = { startedAt: 1_000_000, durationSec: 600 };

describe('timer', () => {
  it('is full at the start', () => {
    expect(remainingMs(run, run.startedAt)).toBe(600_000);
    expect(remainingFraction(run, run.startedAt)).toBe(1);
  });

  it('shrinks linearly with the clock', () => {
    expect(remainingFraction(run, run.startedAt + 300_000)).toBe(0.5);
  });

  it('is up after a suspended clock jumps past the end', () => {
    // The tab slept for an hour: no ticks, only the clock moved.
    const later = run.startedAt + 3_600_000;
    expect(remainingMs(run, later)).toBe(0);
    expect(remainingFraction(run, later)).toBe(0);
    expect(isTimeUp(run, later)).toBe(true);
  });

  it('is not up one millisecond before the end', () => {
    expect(isTimeUp(run, run.startedAt + 599_999)).toBe(false);
  });

  it('clamps a clock set backwards', () => {
    expect(remainingFraction(run, run.startedAt - 10_000)).toBe(1);
  });
});
