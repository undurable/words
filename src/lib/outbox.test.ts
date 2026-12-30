import { describe, expect, it } from 'vitest';
import { flush, isOutboxItem, settle, type OutboxItem } from './outbox';
import type { SendOutcome } from './telegram';

const item = (id: string, createdAt: number): OutboxItem => ({
  id,
  createdAt,
  attempts: 0,
  file: { name: `${id}.md`, content: id, type: 'text/markdown' },
});

describe('flush', () => {
  it('sends everything oldest first and empties the outbox', async () => {
    const order: string[] = [];
    const result = await flush([item('b', 2), item('a', 1)], async (i) => {
      order.push(i.id);
      return 'sent';
    });
    expect(order).toEqual(['a', 'b']);
    expect(result).toEqual({ remaining: [], sent: 2, blocked: null });
  });

  it('stops at the first failure and keeps it, counting the attempt', async () => {
    const outcomes: SendOutcome[] = ['sent', 'retry'];
    const result = await flush([item('a', 1), item('b', 2), item('c', 3)], async () => outcomes.shift() ?? 'sent');
    expect(result.sent).toBe(1);
    expect(result.blocked).toBe('retry');
    expect(result.remaining.map((i) => [i.id, i.attempts])).toEqual([
      ['b', 1],
      ['c', 0],
    ]);
  });

  it('never drops an item on a broken link or a thrown error', async () => {
    expect((await flush([item('a', 1)], async () => 'config')).remaining).toHaveLength(1);
    const thrown = await flush([item('a', 1)], async () => {
      throw new Error('offline');
    });
    expect(thrown.blocked).toBe('retry');
    expect(thrown.remaining).toHaveLength(1);
  });
});

describe('settle', () => {
  it('drops what was sent, counts attempts and keeps items queued meanwhile', () => {
    const [a, b, c] = [item('a', 1), item('b', 2), item('c', 3)];
    expect(settle([a, b, c], [a, b], [{ ...b, attempts: 1 }])).toEqual([{ ...b, attempts: 1 }, c]);
    expect(settle([a, c], [a], [])).toEqual([c]);
  });
});

describe('isOutboxItem', () => {
  it('rejects malformed records', () => {
    expect(isOutboxItem(item('a', 1))).toBe(true);
    expect(isOutboxItem({ id: 'a' })).toBe(false);
    expect(isOutboxItem(null)).toBe(false);
  });
});
