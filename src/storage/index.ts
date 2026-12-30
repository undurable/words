import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { isOutboxItem, type OutboxItem } from '../lib/outbox';
import type { AppState, Draft, Settings } from '../types';

/**
 * Local-first storage in IndexedDB (spec §3, §7).
 *
 * - `state`: what survives a session (settings, flags). Older versions also
 *   kept a next line, dropped on load, and seeds, left as they were.
 * - `draft`: the session in progress, autosaved while writing and deleted
 *   once the session is closed.
 * - `outbox`: sessions waiting for the linked archive (M5), deleted as they
 *   are sent. Session text is never kept anywhere else.
 */

export type Flags = {
  /** `navigator.storage.persist()` was asked once. */
  persistRequested: boolean;
};

export type Stored = AppState & { flags: Flags };

interface Schema extends DBSchema {
  kv: {
    key: 'state' | 'draft' | 'outbox';
    value: Stored | Draft | OutboxItem[];
  };
}

const DB_NAME = 'undurable-words';
const LEGACY_KEY = 'undurable-words:v1'; // M0 kept nextLine and seeds here.

export const DEFAULT_SETTINGS: Settings = { locale: 'it', defaultDurationSec: 600 };

export const emptyState = (): Stored => ({
  settings: DEFAULT_SETTINGS,
  flags: { persistRequested: false },
});

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

function db(): Promise<IDBPDatabase<Schema>> {
  dbPromise ??= openDB<Schema>(DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore('kv');
    },
  });
  return dbPromise;
}

function readLegacy(): Partial<Stored> | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return raw ? (JSON.parse(raw) as Partial<Stored>) : null;
  } catch {
    return null;
  }
}

/**
 * Fields this version no longer reads (seeds, old flags and settings) are
 * carried along untouched, so nothing a user once kept is deleted. The next
 * line is dropped: every session opens on a blank sheet.
 */
function normalize(value: (Partial<Stored> & { nextLine?: unknown }) | undefined): Stored {
  const base = emptyState();
  if (!value) return base;
  const { nextLine: _dropped, ...rest } = value;
  return {
    ...rest,
    settings: { ...base.settings, ...value.settings },
    flags: { ...base.flags, ...value.flags },
  };
}

export async function loadAll(): Promise<{ state: Stored; draft: Draft | null }> {
  const database = await db();
  let state = (await database.get('kv', 'state')) as Stored | undefined;
  if (!state) {
    const legacy = readLegacy();
    if (legacy) {
      state = normalize(legacy);
      await database.put('kv', state, 'state');
      localStorage.removeItem(LEGACY_KEY);
    }
  }
  const draft = ((await database.get('kv', 'draft')) as Draft | undefined) ?? null;
  return { state: normalize(state), draft: draft && draft.text.length > 0 ? draft : null };
}

export async function saveState(state: Stored): Promise<void> {
  await (await db()).put('kv', state, 'state');
}

export async function saveDraft(draft: Draft): Promise<void> {
  await (await db()).put('kv', draft, 'draft');
}

export async function deleteDraft(): Promise<void> {
  await (await db()).delete('kv', 'draft');
}

export async function loadOutbox(): Promise<OutboxItem[]> {
  const value = await (await db()).get('kv', 'outbox');
  return Array.isArray(value) ? value.filter(isOutboxItem) : [];
}

/**
 * Changes the outbox in one transaction, so items added meanwhile are never
 * overwritten. With `closing`, the same transaction deletes that session's
 * draft: the text is always in the draft or in the outbox, never in neither.
 * Resolves to the new outbox; if it rejects, nothing changed.
 */
export async function updateOutbox(change: (items: OutboxItem[]) => OutboxItem[], closing?: string): Promise<OutboxItem[]> {
  const tx = (await db()).transaction('kv', 'readwrite');
  // Awaited below; here only so that a failure is not also reported as unhandled.
  tx.done.catch(() => {});
  try {
    const value = await tx.store.get('outbox');
    const next = change(Array.isArray(value) ? value.filter(isOutboxItem) : []);
    if (next.length === 0) await tx.store.delete('outbox');
    else await tx.store.put(next, 'outbox');
    if (closing !== undefined) {
      const draft = (await tx.store.get('draft')) as Draft | undefined;
      if (draft?.id === closing) await tx.store.delete('draft');
    }
    await tx.done;
    return next;
  } catch (e) {
    try {
      tx.abort();
    } catch {
      // Already aborted.
    }
    throw e;
  }
}

/** Dev reset: forget everything. */
export async function clearAll(): Promise<void> {
  await (await db()).clear('kv');
}
