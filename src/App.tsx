import { useEffect, useState } from 'react';
import { I18nProvider, useI18n } from './i18n/context';
import { statsLine } from './i18n/strings';
import { countWords } from './lib/sentences';
import { buildSessionFile } from './lib/sessionFile';
import { platform } from './platform';
import { End } from './screens/End';
import { Recover } from './screens/Recover';
import { Write, type WriteResult } from './screens/Write';
import * as storage from './storage';
import { archiveSession, flushArchive, type ArchiveResult } from './archive';
import type { SessionFile } from './lib/sessionFile';
import type { TelegramConfig } from './lib/telegram';
import { applyTheme } from './theme';
import type { Draft, Locale, Theme } from './types';

/**
 * Flow (spec §4): Write (with TimeUp inside) → End → Write, plus Recover at
 * launch when a draft exists (spec §6), which leads to End.
 * The session text lives in React state and in the `draft` record only;
 * the draft is deleted as soon as the session is closed.
 */
type Session = WriteResult & {
  id: string;
  /** "Flusso di coscienza" (M5): how the automatic send went. */
  archived?: ArchiveResult | 'sending';
};

type Screen = 'recover' | 'write' | 'end';

type Loaded = { state: storage.Stored; draft: Draft | null };

/** A page emptied by deleting leaves nothing to recover. */
const saveDraft = (draft: Draft) => void (draft.text.trim() ? storage.saveDraft(draft) : storage.deleteDraft()).catch(() => {});

export function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  /** Chosen on the about page; until then, the stored setting. */
  const [chosenLocale, setChosenLocale] = useState<Locale | null>(null);
  /** Chosen on the about page; null: follow the system. */
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    storage
      .loadAll()
      .catch(() => ({ state: storage.emptyState(), draft: null }))
      .then((l) => {
        setTheme(l.state.settings.theme ?? null);
        setLoaded(l);
      });
  }, []);

  useEffect(() => applyTheme(theme), [theme]);

  const locale = chosenLocale ?? loaded?.state.settings.locale ?? storage.DEFAULT_SETTINGS.locale;
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <I18nProvider locale={locale}>
      <div className="app">
        {loaded && <Flow initial={loaded} onLocaleChange={setChosenLocale} theme={theme} onThemeChange={setTheme} />}
      </div>
    </I18nProvider>
  );
}

function Flow({
  initial,
  onLocaleChange,
  theme,
  onThemeChange,
}: {
  initial: Loaded;
  onLocaleChange: (locale: Locale) => void;
  theme: Theme | null;
  onThemeChange: (theme: Theme | null) => void;
}) {
  const { t, locale } = useI18n();
  const [persisted, setPersisted] = useState(initial.state);
  const [draft, setDraft] = useState(initial.draft);
  const [screen, setScreen] = useState<Screen>(initial.draft ? 'recover' : 'write');
  const [session, setSession] = useState<Session | null>(null);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());

  const telegram = persisted.settings.telegram;
  /** Sessions waiting in the outbox (M5). */
  const [pending, setPending] = useState(0);

  // Retry the outbox at launch, when the network returns and when the app
  // comes back to the front. Without a linked bot this makes no request.
  useEffect(() => {
    const retry = () => {
      if (document.visibilityState === 'visible') void flushArchive(telegram).then(setPending);
    };
    retry();
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [telegram]);

  const onArchive = telegram
    ? async (file: SessionFile) => {
        const { result, pending: left } = await archiveSession(telegram, file);
        if (left !== undefined) setPending(left);
        return result;
      }
    : undefined;

  /** On End: a send that works after the automatic one failed also closes the draft. */
  const onArchiveAtEnd = telegram
    ? async (file: SessionFile) => {
        const { result, pending: left } = await archiveSession(telegram, file, session?.id);
        if (left !== undefined) setPending(left);
        setSession((cur) => (cur && cur.id === session?.id && cur.archived === 'failed' ? { ...cur, archived: result } : cur));
        return result;
      }
    : undefined;

  const onLinkArchive = async (config: TelegramConfig) => {
    const result = await platform.channel.sendTest(config, t('archive.hello'));
    if (result.outcome === 'sent') update((p) => ({ ...p, settings: { ...p.settings, telegram: config } }));
    return result;
  };

  /**
   * "Flusso di coscienza": the text goes as it was at time-up, without closing
   * lines. The draft is deleted together with the queueing, not before.
   */
  const autoArchive = (s: Pick<Session, 'id' | 'startedAt' | 'text'>) => {
    if (!telegram || !s.text.trim()) return undefined;
    const file = buildSessionFile({ startedAt: s.startedAt, text: s.text });
    void archiveSession(telegram, file, s.id).then(({ result, pending: left }) => {
      if (left !== undefined) setPending(left);
      setSession((cur) => (cur && cur.id === s.id ? { ...cur, archived: result } : cur));
    });
    return 'sending' as const;
  };

  const onUnlinkArchive = () => update((p) => ({ ...p, settings: { ...p.settings, telegram: undefined } }));

  const begin = () => {
    // End said the text could not be queued: leaving deletes it, as always.
    if (session?.archived === 'failed') void storage.deleteDraft().catch(() => {});
    setSession(null);
    setSessionId(crypto.randomUUID());
    setScreen('write');
  };

  /** Opens End. The draft goes now, or once the text is in the outbox. */
  const close = (s: Session) => {
    const archived = s.getto ? autoArchive(s) : undefined;
    setSession({ ...s, archived });
    if (!persisted.flags.persistRequested) {
      void platform.persistStorage();
      update((p) => ({ ...p, flags: { ...p.flags, persistRequested: true } }));
    }
    if (!archived) void storage.deleteDraft().catch(() => {});
    setScreen('end');
  };

  const onWritten = (result: WriteResult) => close({ ...result, id: sessionId });

  const onRecoverClose = () => {
    if (!draft) return;
    close({ id: draft.id, text: draft.text, startedAt: draft.startedAt, finishedAt: draft.updatedAt, getto: draft.getto });
    setDraft(null);
  };

  const update = (fn: (p: storage.Stored) => storage.Stored) => {
    const next = fn(persisted);
    setPersisted(next);
    void storage.saveState(next).catch(() => {});
  };

  const reset = async () => {
    await storage.clearAll().catch(() => {});
    setPersisted(storage.emptyState());
    setDraft(null);
    begin();
  };

  return (
    <>
      {/* The writing sheet stands alone: no header, no footer. */}
      {screen !== 'write' && (
        <header className="top">
          <span className="mark">Undurable Words</span>
          <span className="tag">scripta volant</span>
        </header>
      )}
      {screen === 'recover' && <Recover onClose={onRecoverClose} />}
      {screen === 'write' && (
        <Write
          key={sessionId}
          sessionId={sessionId}
          defaultDurationSec={persisted.settings.defaultDurationSec}
          onDurationChange={(sec) => update((p) => ({ ...p, settings: { ...p.settings, defaultDurationSec: sec } }))}
          onFinish={onWritten}
          onDraft={saveDraft}
          onArchive={onArchive}
          onLocaleChange={(l) => {
            onLocaleChange(l);
            update((p) => ({ ...p, settings: { ...p.settings, locale: l } }));
          }}
          theme={theme}
          onThemeChange={(th) => {
            onThemeChange(th);
            update((p) => ({ ...p, settings: { ...p.settings, theme: th ?? undefined } }));
          }}
          archive={{ config: telegram, pending, onLink: onLinkArchive, onUnlink: onUnlinkArchive }}
          gettoAvailable={telegram !== undefined}
          getto={telegram !== undefined && persisted.settings.getto === true}
          onGettoChange={(on) => update((p) => ({ ...p, settings: { ...p.settings, getto: on } }))}
        />
      )}
      {screen === 'end' && session && (
        <End
          text={session.text}
          stats={statsLine(t, locale, countWords(session.text), Math.max(1, Math.round((session.finishedAt - session.startedAt) / 1000)))}
          file={buildSessionFile({ startedAt: session.startedAt, text: session.text })}
          onDone={begin}
          onArchive={onArchiveAtEnd}
          archived={session.archived}
        />
      )}

      {import.meta.env.DEV && screen !== 'write' && (
        <footer className="proto">
          <span>{t('dev.note')}</span>
          <button type="button" onClick={reset}>
            {t('dev.reset')}
          </button>
        </footer>
      )}
    </>
  );
}
