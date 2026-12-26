/** Data model, spec §7. */

export type Locale = 'it' | 'en';

/** A chosen color scheme; absent in settings, the system's is followed. */
export type Theme = 'light' | 'dark';

export type Settings = {
  locale: Locale;
  /** Seconds; 0 means no limit. */
  defaultDurationSec: number;
  /** Chosen on the about page; absent: follow `prefers-color-scheme`. */
  theme?: Theme;
  /** M5, opt-in: a Telegram bot that archives sessions. Stays on this device. */
  telegram?: { token: string; chatId: string; chatName?: string };
  /** M5: "Flusso di coscienza" sessions (no deleting, sent at time-up), when a bot is linked. */
  getto?: boolean;
};

export type Draft = {
  id: string;
  startedAt: number;
  durationSec: number; // 0: no limit
  extensions: number;
  text: string;
  /** Last autosave, epoch ms: ends the session clock when a draft is recovered. */
  updatedAt: number;
  /** A "Flusso di coscienza" session (M5): sent to the archive when recovered. */
  getto?: boolean;
};

/**
 * What survives a session: settings only. No part of the text is kept, and
 * the next session opens on a blank sheet (spec §7).
 */
export type AppState = {
  settings: Settings;
};
