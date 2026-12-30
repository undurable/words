/**
 * Sending sessions to the linked archive (M5) through the outbox: a session
 * is first stored, then sent, so closing the app or losing the network never
 * loses it. Flushes run one at a time.
 */
import { flush, settle, type FlushResult, type OutboxItem } from './lib/outbox';
import { withFirstWords, type SessionFile } from './lib/sessionFile';
import { captionFor, type TelegramConfig } from './lib/telegram';
import { platform } from './platform';
import * as storage from './storage';

export type ArchiveResult = 'sent' | 'queued' | 'config' | 'failed';

let chain: Promise<unknown> = Promise.resolve();

function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.catch(() => {});
  return run;
}

/** Resolves to what is left in the outbox, items added while sending included. */
async function flushNow(config: TelegramConfig): Promise<{ left: OutboxItem[]; blocked: FlushResult['blocked'] }> {
  const items = await storage.loadOutbox();
  if (items.length === 0) return { left: [], blocked: null };
  const { remaining, blocked } = await flush(items, (item) => platform.channel.sendFile(config, item.file, captionFor(item.file.content)));
  return { left: await storage.updateOutbox((current) => settle(current, items, remaining)), blocked };
}

/** Retries whatever is waiting. Resolves to the number still waiting. */
export function flushArchive(config: TelegramConfig | undefined): Promise<number> {
  return serial(async () => (config ? (await flushNow(config)).left : await storage.loadOutbox()).length).catch(() => 0);
}

/**
 * Queues the session and tries to send it at once. The queueing does not wait
 * for a flush already running, which can hang on a slow network. `closing` is
 * the id of a session being closed: its draft goes once the text is queued.
 * Never rejects: 'failed' means the text was not stored, and the draft is
 * still there.
 */
export async function archiveSession(config: TelegramConfig, file: SessionFile, closing?: string): Promise<{ result: ArchiveResult; pending?: number }> {
  const id = crypto.randomUUID();
  try {
    await storage.updateOutbox((items) => [...items, { id, file: withFirstWords(file), createdAt: Date.now(), attempts: 0 }], closing);
  } catch {
    return { result: 'failed' };
  }
  try {
    const { left, blocked } = await serial(() => flushNow(config));
    const pending = left.length;
    if (!left.some((i) => i.id === id)) return { result: 'sent', pending };
    // Offline, or a broken link at the head of the queue: this session waits.
    return { result: blocked === 'config' ? 'config' : 'queued', pending };
  } catch {
    // Stored, but the outbox could not be read or updated: the next flush retries.
    return { result: 'queued' };
  }
}
