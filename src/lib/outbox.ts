/**
 * The outbox (spec §7): sessions waiting to reach the linked archive, for
 * example while offline. It is the only place a session text outlives its
 * `End`, and only until it is sent. An item is never dropped unsent.
 */
import type { SendOutcome } from './telegram';

export type OutboxFile = { name: string; content: string; type: string };

export type OutboxItem = { id: string; file: OutboxFile; createdAt: number; attempts: number };

export type FlushResult = { remaining: OutboxItem[]; sent: number; blocked: SendOutcome | null };

/**
 * Sends the items oldest first. Stops at the first item that cannot go:
 * offline means the others would fail too, and a broken link needs the user.
 */
export async function flush(items: OutboxItem[], send: (item: OutboxItem) => Promise<SendOutcome>): Promise<FlushResult> {
  const queue = [...items].sort((a, b) => a.createdAt - b.createdAt);
  let sent = 0;
  for (let item = queue[0]; item; item = queue[0]) {
    let outcome: SendOutcome;
    try {
      outcome = await send(item);
    } catch {
      outcome = 'retry';
    }
    if (outcome !== 'sent') {
      queue[0] = { ...item, attempts: item.attempts + 1 };
      return { remaining: queue, sent, blocked: outcome };
    }
    queue.shift();
    sent += 1;
  }
  return { remaining: [], sent, blocked: null };
}

/**
 * The outbox after a flush of `flushed` left `remaining`: what was sent goes,
 * failed attempts are counted, and items queued meanwhile stay.
 */
export function settle(current: OutboxItem[], flushed: OutboxItem[], remaining: OutboxItem[]): OutboxItem[] {
  const left = new Map(remaining.map((i) => [i.id, i]));
  const sent = new Set(flushed.filter((i) => !left.has(i.id)).map((i) => i.id));
  return current.filter((i) => !sent.has(i.id)).map((i) => left.get(i.id) ?? i);
}

export function isOutboxItem(value: unknown): value is OutboxItem {
  const v = value as OutboxItem;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.id === 'string' &&
    typeof v.createdAt === 'number' &&
    typeof v.attempts === 'number' &&
    typeof v.file?.name === 'string' &&
    typeof v.file?.content === 'string' &&
    typeof v.file?.type === 'string'
  );
}
