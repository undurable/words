import { describe, expect, it } from 'vitest';
import { fadeOpacity } from './fade';

describe('fadeOpacity', () => {
  it('keeps the last 30 words fully opaque', () => {
    expect(fadeOpacity(0)).toBe(1);
    expect(fadeOpacity(29)).toBe(1);
  });

  it('starts fading at distance 30', () => {
    expect(fadeOpacity(30)).toBe(1);
    expect(fadeOpacity(31)).toBeCloseTo(1 - 1 / 70);
    expect(fadeOpacity(65)).toBeCloseTo(0.5);
  });

  it('never goes below the floor', () => {
    expect(fadeOpacity(90)).toBeCloseTo(0.1428, 3);
    expect(fadeOpacity(91)).toBe(0.14);
    expect(fadeOpacity(100)).toBe(0.14);
    expect(fadeOpacity(10_000)).toBe(0.14);
  });
});
