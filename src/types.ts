/** Data model, spec §7. */

export type Locale = 'it' | 'en';

export type Settings = {
  locale: Locale;
  /** Seconds; 0 means no limit. */
  defaultDurationSec: number;
  reminderTime?: string; // 'HH:mm'
  /** M3, opt-in: seeds not revisited shrink over days. */
  seedDecay?: boolean;
  /** M5, opt-in: a Telegram bot that archives sessions. Stays on this device. */
  telegram?: { token: string; chatId: string };
  /** M5: "Di getto" sessions (no deleting, sent at time-up), when a bot is linked. */
  getto?: boolean;
};

export type Draft = {
  id: string;
  startedAt: number;
  durationSec: number; // 0: no limit
  extensions: number;
  text: string;
  scaffold: string;
  /** Last autosave, epoch ms: ends the session clock when a draft is recovered. */
  updatedAt: number;
  /** A "Di getto" session (M5): sent to the archive when recovered. */
  getto?: boolean;
};

export type Seed = {
  id: string;
  text: string;
  createdAt: number;
  /** Last visit (read or restarted from); decay counts from here. */
  renewedAt: number;
  sourceSessionId: string;
};

export type AppState = {
  nextLine: string | null;
  seeds: Seed[];
  settings: Settings;
};
