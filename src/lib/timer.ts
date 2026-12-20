/**
 * Remaining time is always derived from the clock (spec §6), so a
 * suspended tab or a throttled timer cannot make it drift.
 */

export type TimerRun = { startedAt: number; durationSec: number };

export function remainingMs(run: TimerRun, now: number): number {
  return Math.max(0, run.startedAt + run.durationSec * 1000 - now);
}

/** Fraction of the run left, from 1 (just started) to 0 (time up). */
export function remainingFraction(run: TimerRun, now: number): number {
  if (run.durationSec <= 0) return 0;
  return Math.min(1, remainingMs(run, now) / (run.durationSec * 1000));
}

export function isTimeUp(run: TimerRun, now: number): boolean {
  return remainingMs(run, now) === 0;
}
