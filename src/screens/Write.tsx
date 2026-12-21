import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ProgressBar } from '../components/ProgressBar';
import { useI18n } from '../i18n/context';
import { prompts, type StringKey } from '../i18n/strings';
import { Lines, MdInline } from '../components/Markdown';
import { fadeMarkdown } from '../lib/markdown';
import { guardReducer, initialGuard, type GuardEvent } from '../lib/guard';
import { isTimeUp, remainingMs, type TimerRun } from '../lib/timer';
import { platform } from '../platform';
import type { Draft } from '../types';

export type WriteResult = { text: string; startedAt: number; finishedAt: number };

type Props = {
  sessionId: string;
  scaffold: string;
  isExample: boolean;
  defaultDurationSec: number;
  onFinish: (result: WriteResult) => void;
  /** Autosave of the session in progress (spec §6). */
  onDraft: (draft: Draft) => void;
  onOpenSeeds: () => void;
};

const EXTENSION_SEC = 300;
const AUTOSAVE_MS = 5000;
const TOAST_MS = 1800;

const CHIPS: { sec: number; key: StringKey; devOnly?: boolean }[] = [
  { sec: 30, key: 'chip.30', devOnly: true },
  { sec: 120, key: 'chip.2' },
  { sec: 600, key: 'chip.10' },
];

const DELETE_INPUT = /^(deleteContent|deleteWord|deleteSoft|deleteHard|deleteBy|history)/;
const NAV_KEYS = /^(Arrow|Home$|End$|PageUp$|PageDown$)/;

export function Write({ sessionId, scaffold, isExample, defaultDurationSec, onFinish, onDraft, onOpenSeeds }: Props) {
  const { t, locale } = useI18n();
  const [text, setText] = useState('');
  const [duration, setDuration] = useState(defaultDurationSec);
  const [run, setRun] = useState<TimerRun | null>(null);
  const [timeUp, setTimeUp] = useState(false);
  const [promptIndex, setPromptIndex] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  const ta = useRef<HTMLTextAreaElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const guard = useRef(initialGuard());
  const firstAt = useRef<number | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const extensions = useRef(0);

  // Latest values for the native listeners below, which are bound once.
  const live = useRef({ run, duration, t });
  live.current = { run, duration, t };

  const started = run !== null;

  const focusPage = () => ta.current?.focus({ preventScroll: true });

  useEffect(() => {
    focusPage();
    return () => window.clearTimeout(toastTimer.current);
  }, []);

  // Input guard wiring (spec §5). The reducer decides; this only applies.
  useEffect(() => {
    const el = ta.current;
    if (!el) return;

    const nudge = (key: 'toast.noDelete' | 'toast.noPaste') => {
      setToast(live.current.t(key));
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
    };

    const toEnd = () => {
      const n = el.value.length;
      window.setTimeout(() => {
        if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n);
      }, 0);
    };

    const apply = (event: GuardEvent) => {
      const result = guardReducer(guard.current, event);
      guard.current = result.state;
      if (el.value !== result.value) {
        el.value = result.value;
        toEnd();
      }
      if (result.rejected) nudge('toast.noDelete');
      setText(result.value);
      if (live.current.run === null && result.value.length > 0) {
        const now = Date.now();
        firstAt.current = now;
        setRun({ startedAt: now, durationSec: live.current.duration });
      }
    };

    const onInput = () => apply({ type: 'input', value: el.value });
    const onCompStart = () => apply({ type: 'compositionstart' });
    const onCompEnd = () => apply({ type: 'compositionend', value: el.value });

    const onBeforeInput = (e: InputEvent) => {
      if (DELETE_INPUT.test(e.inputType)) {
        e.preventDefault();
        nudge('toast.noDelete');
      } else if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') {
        e.preventDefault();
        nudge('toast.noPaste');
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === 'Backspace' || k === 'Delete') {
        e.preventDefault();
        nudge('toast.noDelete');
      } else if ((e.ctrlKey || e.metaKey) && /^[zyxva]$/i.test(k)) {
        e.preventDefault();
        if (/v/i.test(k)) nudge('toast.noPaste');
      } else if (NAV_KEYS.test(k)) {
        e.preventDefault();
      }
    };

    const onPaste = (e: Event) => {
      e.preventDefault();
      nudge('toast.noPaste');
    };
    const block = (e: Event) => e.preventDefault();
    const onFocus = () => {
      setFocused(true);
      toEnd();
    };
    const onBlur = () => setFocused(false);

    const listeners: [string, EventListener][] = [
      ['input', onInput],
      ['compositionstart', onCompStart],
      ['compositionend', onCompEnd],
      ['beforeinput', onBeforeInput as EventListener],
      ['keydown', onKeyDown as EventListener],
      ['paste', onPaste],
      ['cut', block],
      ['drop', onPaste],
      ['select', toEnd],
      ['click', toEnd],
      ['mouseup', toEnd],
      ['focus', onFocus],
      ['blur', onBlur],
    ];
    listeners.forEach(([type, fn]) => el.addEventListener(type, fn));
    return () => listeners.forEach(([type, fn]) => el.removeEventListener(type, fn));
  }, []);

  // Time-up from the clock, re-checked on resume (spec §6).
  useEffect(() => {
    if (!run || timeUp) return;
    const check = () => {
      if (isTimeUp(run, Date.now())) setTimeUp(true);
    };
    const id = window.setTimeout(check, remainingMs(run, Date.now()));
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [run, timeUp]);

  // Autosave every 5 s, when the page is hidden and when it is closed.
  const draftRef = useRef<() => Draft | null>(() => null);
  draftRef.current = () =>
    firstAt.current === null || run === null
      ? null
      : {
          id: sessionId,
          startedAt: firstAt.current,
          durationSec: run.durationSec,
          extensions: extensions.current,
          text: guard.current.committed,
          scaffold,
          updatedAt: Date.now(),
        };
  const saveDraft = useRef(() => {
    const draft = draftRef.current();
    if (draft) onDraft(draft);
  }).current;

  useEffect(() => {
    if (!started) return;
    let lastSaved = '';
    const tick = window.setInterval(() => {
      if (guard.current.committed === lastSaved) return;
      lastSaved = guard.current.committed;
      saveDraft();
    }, AUTOSAVE_MS);
    const onHidden = () => {
      if (document.visibilityState === 'hidden') saveDraft();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', saveDraft);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', saveDraft);
    };
  }, [started, saveDraft]);

  // Keep the screen on while a session runs (spec §6). The browser drops
  // the lock when the page is hidden, so take it again on return.
  useEffect(() => {
    if (!started || timeUp) return;
    let release: (() => void) | null = null;
    let alive = true;
    const acquire = async () => {
      release?.();
      const r = await platform.keepAwake();
      if (alive) release = r;
      else r();
    };
    void acquire();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      release?.();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [started, timeUp]);

  // Keep the view scrolled to the caret.
  useLayoutEffect(() => {
    const el = view.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text, scaffold]);

  const finish = () => {
    if (firstAt.current === null) return;
    onFinish({ text: guard.current.committed, startedAt: firstAt.current, finishedAt: Date.now() });
  };

  const more = () => {
    extensions.current += 1;
    setTimeUp(false);
    setRun({ startedAt: Date.now(), durationSec: EXTENSION_SEC });
    focusPage();
  };

  const list = prompts(locale);
  const showPrompt = (step: number) => {
    setPromptIndex((i) => ((i ?? 0) + step) % list.length);
    focusPage();
  };

  const lines = fadeMarkdown(text);
  const chips = CHIPS.filter((c) => !c.devOnly || import.meta.env.DEV);

  return (
    <section className={started ? 'screen write locked' : 'screen write'} aria-label={t('write.label')}>
      <ProgressBar run={timeUp ? null : run} />
      <div className="meta">
        <span className="label">{t(isExample ? 'label.example' : 'label.yesterday')}</span>
        <div className="chips" role="group" aria-label={t('chips.label')} inert={started}>
          {chips.map((c) => (
            <button
              key={c.sec}
              type="button"
              className="chip"
              aria-pressed={duration === c.sec}
              onClick={() => {
                setDuration(c.sec);
                focusPage();
              }}
            >
              {t(c.key)}
            </button>
          ))}
        </div>
      </div>

      <div className={focused ? 'sheet focus' : 'sheet'}>
        <div className="view" ref={view} aria-hidden="true">
          <span className="scaf">
            <MdInline text={scaffold} />
          </span>
          {/* A heading, list or quote starts on its own line, not after the scaffold. */}
          {lines[0] && lines[0].block !== 'p' ? '\n' : ' '}
          <Lines lines={lines} after={<i className="caret" />} />
        </div>
        <textarea
          ref={ta}
          className="input"
          aria-label={t('write.aria')}
          autoCapitalize="sentences"
          autoCorrect="off"
          spellCheck={false}
        />
        <div className={toast ? 'toast on' : 'toast'} role="status" aria-live="polite">
          {toast}
        </div>
      </div>

      <div className="foot">
        {!started && (
          <div className="hints">
            <span>{t('hint.start')}</span>
            <span className="hint-actions">
              <button className="link" type="button" onClick={onOpenSeeds}>
                {t('seeds.link')}
              </button>
              <button className="chip" type="button" onClick={() => showPrompt(0)}>
                {t('btn.stuck')}
              </button>
            </span>
          </div>
        )}
        {promptIndex !== null && (
          <div className="prompt">
            <span>{list[promptIndex]}</span>
            <button className="link" type="button" onClick={() => showPrompt(1)}>
              {t('btn.anotherPrompt')}
            </button>
          </div>
        )}
        {started && !timeUp && (
          <div className="done-row">
            <button className="link" type="button" onClick={finish}>
              {t('btn.done')}
            </button>
          </div>
        )}
        {timeUp && (
          <div className="timeup">
            <p>{t('timeup.title')}</p>
            <div>
              <button className="btn ghost" type="button" onClick={more}>
                {t('timeup.more')}
              </button>
              <button className="btn" type="button" onClick={finish}>
                {t('timeup.close')}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
