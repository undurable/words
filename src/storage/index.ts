import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { isOutboxItem, type OutboxItem } from '../lib/outbox';
import type { AppState, Draft, Settings } from '../types';

/**
 * Local-first storage in IndexedDB (spec §3, §7).
 *
 * - `state`: what survives a session (next line, kept seeds, settings, flags).
 * - `draft`: the session in progress, autosaved while writing and deleted
 *   once the session is closed.
 * - `outbox`: sessions waiting for the linked archive (M5), deleted as they
 *   are sent. Session text is never kept anywhere else.
 */

export type Flags = {
  /** The install invitation was shown (spec §13): never again. */
  installInviteSeen: boolean;
  /** `navigator.storage.persist()` was asked once. */
  persistRequested: boolean;
  /** The daily reminder was offered (spec §10, M2): never again. */
  reminderAsked: boolean;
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
  nextLine: null,
  seeds: [],
  settings: DEFAULT_SETTINGS,
  flags: { installInviteSeen: false, persistRequested: false, reminderAsked: false },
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

function readLegacy(): Partial<AppState> | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return raw ? (JSON.parse(raw) as Partial<AppState>) : null;
  } catch {
    return null;
  }
}

function normalize(value: Partial<Stored> | undefined): Stored {
  const base = emptyState();
  if (!value) return base;
  return {
    nextLine: typeof value.nextLine === 'string' ? value.nextLine : null,
    // Seeds from before M3 have no renewedAt: count decay from creation.
    seeds: Array.isArray(value.seeds) ? value.seeds.map((s) => ({ ...s, renewedAt: s.renewedAt ?? s.createdAt })) : [],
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

export async function saveOutbox(items: OutboxItem[]): Promise<void> {
  const database = await db();
  if (items.length === 0) await database.delete('kv', 'outbox');
  else await database.put('kv', items, 'outbox');
}

/** Dev reset: forget everything. */
export async function clearAll(): Promise<void> {
  await (await db()).clear('kv');
}
