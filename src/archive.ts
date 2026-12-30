/**
 * Sending sessions to the linked archive (M5) through the outbox: a session
 * is first stored, then sent, so closing the app or losing the network never
 * loses it. Flushes run one at a time.
 */
import { flush, type FlushResult } from './lib/outbox';
import { withFirstWords, type SessionFile } from './lib/sessionFile';
import { captionFor, type TelegramConfig } from './lib/telegram';
import { platform } from './platform';
import * as storage from './storage';

export type ArchiveResult = 'sent' | 'queued' | 'config';

let chain: Promise<unknown> = Promise.resolve();

function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.catch(() => {});
  return run;
}

async function flushNow(config: TelegramConfig): Promise<FlushResult> {
  const items = await storage.loadOutbox();
  if (items.length === 0) return { remaining: [], sent: 0, blocked: null };
  const result = await flush(items, (item) => platform.channel.sendFile(config, item.file, captionFor(item.file.content)));
  await storage.saveOutbox(result.remaining);
  return result;
}

/** Retries whatever is waiting. Resolves to the number still waiting. */
export function flushArchive(config: TelegramConfig | undefined): Promise<number> {
  return serial(async () => (config ? (await flushNow(config)).remaining.length : (await storage.loadOutbox()).length)).catch(() => 0);
}

/** Queues the session and tries to send it at once. */
export function archiveSession(config: TelegramConfig, file: SessionFile): Promise<{ result: ArchiveResult; pending: number }> {
  return serial(async () => {
    const id = crypto.randomUUID();
    await storage.saveOutbox([...(await storage.loadOutbox()), { id, file: withFirstWords(file), createdAt: Date.now(), attempts: 0 }]);
    const { remaining, blocked } = await flushNow(config);
    const pending = remaining.length;
    if (!remaining.some((i) => i.id === id)) return { result: 'sent' as const, pending };
    // Offline, or a broken link at the head of the queue: this session waits.
    return { result: blocked === 'config' ? ('config' as const) : ('queued' as const), pending };
  });
}
