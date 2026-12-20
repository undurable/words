/** Distance (in words) from the last word below which a word stays fully opaque. */
export const FADE_START = 30;
/** Number of words over which opacity falls from 1 to the floor. */
export const FADE_SPAN = 70;
/** Older words never disappear completely. */
export const FADE_FLOOR = 0.14;

/**
 * Opacity of a word at distance `d` from the last word written
 * (the last word has d = 0). Spec §4, Write.
 */
export function fadeOpacity(d: number): number {
  if (d < FADE_START) return 1;
  return Math.max(FADE_FLOOR, 1 - (d - FADE_START) / FADE_SPAN);
}
