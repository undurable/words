import { useEffect, useState } from 'react';
import { I18nProvider, useI18n } from './i18n/context';
import { statsLine } from './i18n/strings';
import { countWords, splitSentences } from './lib/sentences';
import { buildSessionFile } from './lib/sessionFile';
import { platform } from './platform';
import { installMode } from './pwa/install';
import { End } from './screens/End';
import type { ComponentProps } from 'react';
import { NextLine } from './screens/NextLine';
import { Recover } from './screens/Recover';
import { Seed } from './screens/Seed';
import { Seeds } from './screens/Seeds';
import { buildSeedsExport, mergeSeeds, parseSeedsExport, seedsFileName } from './lib/seedsFile';
import { renew } from './lib/decay';
import { Write, type WriteResult } from './screens/Write';
import * as storage from './storage';
import { archiveSession, flushArchive, type ArchiveResult } from './archive';
import type { SessionFile } from './lib/sessionFile';
import type { TelegramConfig } from './lib/telegram';
import type { Draft, Locale } from './types';

const SEED_LIMIT = 14;

/**
 * Flow (spec §4): Write (with TimeUp inside) → NextLine → Seed → End → Write,
 * plus Recover at launch when a draft exists (spec §6).
 * The session text lives in React state and in the `draft` record only;
 * the draft is deleted as soon as the session is closed.
 */
type Session = WriteResult & {
  id: string;
  scaffold: string;
  nextLine: string;
  seed: string | null;
  /** "Di getto" (M5): how the automatic send went. */
  archived?: ArchiveResult | 'sending';
};

type Screen = 'recover' | 'write' | 'next' | 'seed' | 'end' | 'seeds';

type Loaded = { state: storage.Stored; draft: Draft | null };

/** A page emptied by deleting leaves nothing to recover. */
const saveDraft = (draft: Draft) => void (draft.text.trim() ? storage.saveDraft(draft) : storage.deleteDraft()).catch(() => {});

export function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  /** Chosen on the about page; until then, the stored setting. */
  const [chosenLocale, setChosenLocale] = useState<Locale | null>(null);

  useEffect(() => {
    storage
      .loadAll()
      .catch(() => ({ state: storage.emptyState(), draft: null }))
      .then(setLoaded);
  }, []);

  const locale = chosenLocale ?? loaded?.state.settings.locale ?? storage.DEFAULT_SETTINGS.locale;
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <I18nProvider locale={locale}>
      <div className="app">
        {loaded && <Flow initial={loaded} onLocaleChange={setChosenLocale} />}
      </div>
    </I18nProvider>
  );
}

function Flow({ initial, onLocaleChange }: { initial: Loaded; onLocaleChange: (locale: Locale) => void }) {
  const { t, locale } = useI18n();
  const [persisted, setPersisted] = useState(initial.state);
  const [draft, setDraft] = useState(initial.draft);
  const [screen, setScreen] = useState<Screen>(initial.draft ? 'recover' : 'write');
  const [session, setSession] = useState<Session | null>(null);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const [invite, setInvite] = useState<ComponentProps<typeof End>['invite']>(null);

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
        setPending(left);
        return result;
      }
    : undefined;

  const onLinkArchive = async (config: TelegramConfig) => {
    const outcome = await platform.channel.sendMessage(config, t('archive.hello'));
    if (outcome === 'sent') update((p) => ({ ...p, settings: { ...p.settings, telegram: config } }));
    return outcome;
  };

  /** "Di getto": the text goes as it was at time-up, without closing lines. */
  const autoArchive = (s: Pick<Session, 'id' | 'startedAt' | 'scaffold' | 'text'>) => {
    if (!telegram || !s.text.trim()) return undefined;
    const file = buildSessionFile({ startedAt: s.startedAt, scaffold: s.scaffold, text: s.text });
    void archiveSession(telegram, file).then(({ result, pending: left }) => {
      setPending(left);
      setSession((cur) => (cur && cur.id === s.id ? { ...cur, archived: result } : cur));
    });
    return 'sending' as const;
  };

  const onUnlinkArchive = () => update((p) => ({ ...p, settings: { ...p.settings, telegram: undefined } }));

  const scaffold = persisted.nextLine ?? '';
  const sentences = session ? splitSentences(session.text, locale) : [];

  const begin = () => {
    setSession(null);
    setInvite(null);
    setSessionId(crypto.randomUUID());
    setScreen('write');
  };

  const onWritten = (result: WriteResult) => {
    const s: Session = { ...result, id: sessionId, scaffold: result.getto ? scaffold : '', nextLine: '', seed: null };
    setSession({ ...s, archived: result.getto ? autoArchive(s) : undefined });
    setScreen('next');
  };

  const onRecoverClose = () => {
    if (!draft) return;
    const s: Session = {
      id: draft.id,
      text: draft.text,
      scaffold: draft.scaffold,
      startedAt: draft.startedAt,
      finishedAt: draft.updatedAt,
      nextLine: '',
      seed: null,
    };
    setSession({ ...s, archived: draft.getto ? autoArchive(s) : undefined });
    setDraft(null);
    setScreen('next');
  };

  const finishSession = (s: Session) => {
    const seeds = s.seed
      ? [...persisted.seeds, { id: crypto.randomUUID(), text: s.seed, createdAt: Date.now(), renewedAt: Date.now(), sourceSessionId: s.id }]
      : persisted.seeds;
    // One invitation per End: the reminder after the first completed
    // session, the install invitation after the next one (spec §10, §13).
    const { flags } = persisted;
    const mode = installMode();
    const nextInvite = !flags.reminderAsked
      ? ({ kind: 'reminder' } as const)
      : !flags.installInviteSeen && mode
        ? ({ kind: 'install', mode } as const)
        : null;
    const next: storage.Stored = {
      ...persisted,
      nextLine: s.nextLine || null,
      seeds,
      flags: {
        persistRequested: true,
        reminderAsked: true,
        // Not shown yet (e.g. the browser has not offered install): try next time.
        installInviteSeen: flags.installInviteSeen || nextInvite?.kind === 'install',
      },
    };
    if (!flags.persistRequested) void platform.persistStorage();
    setInvite(nextInvite);
    setPersisted(next);
    // Only nextLine and the seed survive; the session text goes now.
    void storage.saveState(next).then(storage.deleteDraft).catch(() => {});
    setSession(s);
    setScreen('end');
  };

  const onNextLine = (line: string | null) => {
    if (!session) return;
    const nextLine = line ?? sentences[sentences.length - 1] ?? persisted.nextLine ?? '';
    const updated = { ...session, nextLine };
    if (sentences.length === 0) {
      finishSession(updated);
      return;
    }
    setSession(updated);
    setScreen('seed');
  };


  const update = (fn: (p: storage.Stored) => storage.Stored) => {
    const next = fn(persisted);
    setPersisted(next);
    void storage.saveState(next).catch(() => {});
  };

  const onReminder = (time: string) => update((p) => ({ ...p, settings: { ...p.settings, reminderTime: time } }));

  const renewSeed = (p: storage.Stored, id: string): storage.Stored => ({
    ...p,
    seeds: p.seeds.map((s) => (s.id === id ? renew(s, Date.now()) : s)),
  });

  const onRestartFromSeed = (id: string) => {
    const seed = persisted.seeds.find((s) => s.id === id);
    if (!seed) return;
    update((p) => ({ ...renewSeed(p, id), nextLine: seed.text }));
    begin();
  };

  const onImportSeeds = async (json: string) => {
    const incoming = parseSeedsExport(json, Date.now(), () => crypto.randomUUID());
    const { seeds, added } = mergeSeeds(persisted.seeds, incoming);
    update((p) => ({ ...p, seeds }));
    return added;
  };

  const onExportSeeds = () => {
    const now = Date.now();
    void platform.saveTextFile(seedsFileName(now), buildSeedsExport(persisted.seeds, now), 'application/json;charset=utf-8');
  };

  const onSeed = (seed: string | null) => {
    if (session) finishSession({ ...session, seed });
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
          scaffold={scaffold}
          defaultDurationSec={persisted.settings.defaultDurationSec}
          onDurationChange={(sec) => update((p) => ({ ...p, settings: { ...p.settings, defaultDurationSec: sec } }))}
          onFinish={onWritten}
          onDraft={saveDraft}
          onArchive={onArchive}
          onLocaleChange={(l) => {
            onLocaleChange(l);
            update((p) => ({ ...p, settings: { ...p.settings, locale: l } }));
          }}
          gettoAvailable={telegram !== undefined}
          getto={telegram !== undefined && persisted.settings.getto === true}
          onGettoChange={(on) => update((p) => ({ ...p, settings: { ...p.settings, getto: on } }))}
        />
      )}
      {screen === 'next' && <NextLine onDone={onNextLine} />}
      {screen === 'seed' && session && <Seed sentences={sentences.slice(-SEED_LIMIT)} onDone={onSeed} />}
      {screen === 'end' && session && (
        <End
          nextLine={session.nextLine}
          seed={session.seed}
          text={session.text}
          stats={statsLine(t, locale, countWords(session.text), Math.max(1, Math.round((session.finishedAt - session.startedAt) / 1000)))}
          file={buildSessionFile({
            startedAt: session.startedAt,
            scaffold: session.scaffold,
            text: session.text,
            close: { nextLine: session.nextLine, seed: session.seed, labels: { nextLine: t('end.next'), seed: t('end.seed') } },
          })}
          invite={invite}
          onReminder={onReminder}
          onOpenSeeds={() => setScreen('seeds')}
          onDone={begin}
          onArchive={onArchive}
          archived={session.archived}
        />
      )}

      {screen === 'seeds' && (
        <Seeds
          seeds={persisted.seeds}
          decay={persisted.settings.seedDecay === true}
          onOpen={(id) => update((p) => renewSeed(p, id))}
          onRestart={onRestartFromSeed}
          onDecayChange={(on) => update((p) => ({ ...p, settings: { ...p.settings, seedDecay: on } }))}
          onExport={onExportSeeds}
          onImport={onImportSeeds}
          onBack={() => (session ? setScreen('end') : begin())}
          archive={{ config: telegram, pending, onLink: onLinkArchive, onUnlink: onUnlinkArchive }}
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
