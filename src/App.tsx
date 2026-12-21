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
import type { Draft } from './types';

const SEED_LIMIT = 14;

/**
 * Flow (spec §4): Write (with TimeUp inside) → NextLine → Seed → End → Write,
 * plus Recover at launch when a draft exists (spec §6).
 * The session text lives in React state and in the `draft` record only;
 * the draft is deleted as soon as the session is closed.
 */
type Session = WriteResult & { id: string; scaffold: string; nextLine: string; seed: string | null };

type Screen = 'recover' | 'write' | 'next' | 'seed' | 'end' | 'seeds';

type Loaded = { state: storage.Stored; draft: Draft | null };

const saveDraft = (draft: Draft) => void storage.saveDraft(draft).catch(() => {});

export function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    storage
      .loadAll()
      .catch(() => ({ state: storage.emptyState(), draft: null }))
      .then(setLoaded);
  }, []);

  const locale = loaded?.state.settings.locale ?? storage.DEFAULT_SETTINGS.locale;
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <I18nProvider locale={locale}>
      <div className="app">
        <header className="top">
          <span className="mark">Undurable Words</span>
          <span className="tag">scripta volant</span>
        </header>
        {loaded && <Flow initial={loaded} />}
      </div>
    </I18nProvider>
  );
}

function Flow({ initial }: { initial: Loaded }) {
  const { t, locale } = useI18n();
  const [persisted, setPersisted] = useState(initial.state);
  const [draft, setDraft] = useState(initial.draft);
  const [screen, setScreen] = useState<Screen>(initial.draft ? 'recover' : 'write');
  /** Where Seeds returns to: Write, or End with its session still in memory. */
  const [seedsFrom, setSeedsFrom] = useState<'write' | 'end'>('write');
  const [session, setSession] = useState<Session | null>(null);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const [invite, setInvite] = useState<ComponentProps<typeof End>['invite']>(null);

  const scaffold = persisted.nextLine ?? t('example');
  const sentences = session ? splitSentences(session.text, locale) : [];

  const begin = () => {
    setSession(null);
    setInvite(null);
    setSessionId(crypto.randomUUID());
    setScreen('write');
  };

  const onWritten = (result: WriteResult) => {
    setSession({ ...result, id: sessionId, scaffold, nextLine: '', seed: null });
    setScreen('next');
  };

  const onRecoverClose = () => {
    if (!draft) return;
    setSession({
      id: draft.id,
      text: draft.text,
      scaffold: draft.scaffold,
      startedAt: draft.startedAt,
      finishedAt: draft.updatedAt,
      nextLine: '',
      seed: null,
    });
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
      nextLine: s.nextLine,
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
    const nextLine = line ?? sentences[sentences.length - 1] ?? persisted.nextLine ?? t('example');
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

  const openSeeds = (from: 'write' | 'end') => {
    setSeedsFrom(from);
    setScreen('seeds');
  };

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
      {screen === 'recover' && <Recover onClose={onRecoverClose} />}
      {screen === 'write' && (
        <Write
          key={sessionId}
          sessionId={sessionId}
          scaffold={scaffold}
          isExample={persisted.nextLine === null}
          defaultDurationSec={persisted.settings.defaultDurationSec}
          onFinish={onWritten}
          onDraft={saveDraft}
          onOpenSeeds={() => openSeeds('write')}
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
            nextLine: session.nextLine,
            seed: session.seed,
            labels: { nextLine: t('end.next'), seed: t('end.seed') },
          })}
          invite={invite}
          onReminder={onReminder}
          onOpenSeeds={() => openSeeds('end')}
          onDone={begin}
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
          onBack={() => (seedsFrom === 'end' && session ? setScreen('end') : begin())}
        />
      )}

      {import.meta.env.DEV && (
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
