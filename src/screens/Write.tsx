import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ProgressBar } from '../components/ProgressBar';
import { useI18n } from '../i18n/context';
import { CopyButton } from '../components/CopyButton';
import { ShareButton } from '../components/ShareButton';
import { ArchiveButton } from '../components/ArchiveButton';
import type { ArchiveResult } from '../archive';
import type { SessionFile } from '../lib/sessionFile';
import { DurationPicker } from '../components/DurationPicker';
import { GettoToggle } from '../components/GettoToggle';
import { guardReducer, initialGuard } from '../lib/guard';
import { About } from '../components/About';
import { Lines, MdInline } from '../components/Markdown';
import { fadeMarkdown } from '../lib/markdown';
import { buildSessionFile } from '../lib/sessionFile';
import { isTimeUp, remainingMs, type TimerRun } from '../lib/timer';
import { platform } from '../platform';
import type { Draft, Locale } from '../types';

export type WriteResult = { text: string; startedAt: number; finishedAt: number; getto?: boolean };

type Props = {
  sessionId: string;
  /** The user's own line from last time, or '' for a blank sheet. */
  scaffold: string;
  /** Session length in seconds; 0 means no limit. */
  defaultDurationSec: number;
  onDurationChange: (sec: number) => void;
  onFinish: (result: WriteResult) => void;
  /** Autosave of the session in progress (spec §6). */
  onDraft: (draft: Draft) => void;
  /** Sends to the linked archive (M5); absent when no archive is linked. */
  onArchive?: (file: SessionFile) => Promise<ArchiveResult>;
  /** "Di getto" can be chosen (a bot is linked), and whether it is on. */
  gettoAvailable?: boolean;
  getto?: boolean;
  onGettoChange?: (on: boolean) => void;
  /** The language switch on the about page. */
  onLocaleChange?: (locale: Locale) => void;
};

const EXTENSION_SEC = 300;
/** "Di getto" needs an end: "no limit" becomes the default length. */
const GETTO_FALLBACK_SEC = 600;
const AUTOSAVE_MS = 5000;
const TOAST_MS = 1800;

/** Moving the mouse this close to the bottom edge shows the controls. */
const EDGE_PX = 140;

const NAV_KEYS = /^(Arrow|Home$|End$|PageUp$|PageDown$)/;

export function Write({ sessionId, scaffold, defaultDurationSec, onDurationChange, onFinish, onDraft, onArchive, gettoAvailable = false, getto = false, onGettoChange, onLocaleChange }: Props) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [run, setRun] = useState<TimerRun | null>(null);
  const [timeUp, setTimeUp] = useState(false);
  /** The pointer is at the bottom edge, or the page was tapped. */
  const [near, setNear] = useState(false);
  /** Hides the mouse pointer until it moves. */
  const [typing, setTyping] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => platform.fullscreen.active());
  const [toast, setToast] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  const root = useRef<HTMLElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const view = useRef<HTMLDivElement>(null);
  /** The text as of the last input, for autosave and closing. */
  const latest = useRef('');
  const firstAt = useRef<number | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const extensions = useRef(0);

  const duration = getto && defaultDurationSec === 0 ? GETTO_FALLBACK_SEC : defaultDurationSec;
  /** "Di getto": the text that can no longer be deleted. */
  const guard = useRef(initialGuard());

  // Latest values for the native listeners below, which are bound once.
  const live = useRef({ run, duration, t, getto });

  const started = run !== null;

  const focusPage = () => ta.current?.focus({ preventScroll: true });

  useEffect(() => {
    focusPage();
    return () => window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => platform.fullscreen.onChange(() => setFullscreen(platform.fullscreen.active())), []);

  // Keep the sheet above the on-screen keyboard: iOS shrinks only the visual
  // viewport, so a full-height sheet would hide the caret behind the keys.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      if (!root.current || vv.scale !== 1) return;
      root.current.style.top = `${vv.offsetTop}px`;
      root.current.style.height = `${vv.height}px`;
      if (view.current) view.current.scrollTop = view.current.scrollHeight;
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
    };
  }, []);

  const commit = (value: string) => {
    latest.current = value;
    setText(value);
    if (live.current.run === null && value.length > 0) {
      const now = Date.now();
      firstAt.current = now;
      setRun({ startedAt: now, durationSec: live.current.duration });
      // A keystroke counts as a user gesture, so full screen is allowed here.
      if (live.current.getto && platform.fullscreen.supported() && !platform.fullscreen.active()) void platform.fullscreen.toggle();
    }
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;

  // Writing goes forward (spec §5): the caret stays at the end, so typing and
  // deleting both happen there. Pasting is refused.
  useEffect(() => {
    const el = ta.current;
    if (!el) return;

    const say = (key: 'toast.noPaste' | 'toast.getto') => {
      setToast(live.current.t(key));
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
    };

    const refusePaste = (e: Event) => {
      e.preventDefault();
      say('toast.noPaste');
    };

    const toEnd = () => {
      const n = el.value.length;
      window.setTimeout(() => {
        if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n);
      }, 0);
    };

    // "Di getto": whatever slipped past beforeinput (mobile keyboards) is put back.
    const guarded = (event: Parameters<typeof guardReducer>[1]) => {
      const r = guardReducer(guard.current, event);
      guard.current = r.state;
      if (r.value !== el.value) {
        el.value = r.value;
        toEnd();
      }
      if (r.rejected) say('toast.getto');
      return r.value;
    };

    const onInput = () => {
      setNear(false);
      setTyping(true);
      commitRef.current(live.current.getto ? guarded({ type: 'input', value: el.value }) : el.value);
    };

    const onCompositionStart = () => {
      if (live.current.getto) guarded({ type: 'compositionstart' });
    };
    const onCompositionEnd = () => {
      if (live.current.getto) commitRef.current(guarded({ type: 'compositionend', value: el.value }));
    };

    const onBeforeInput = (e: InputEvent) => {
      if (e.inputType.startsWith('history')) e.preventDefault();
      else if (live.current.getto && e.inputType.startsWith('delete') && e.cancelable) {
        e.preventDefault();
        say('toast.getto');
      }
      else if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') refusePaste(e);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      if ((e.ctrlKey || e.metaKey) && /^[zyxva]$/i.test(k)) {
        if (/v/i.test(k)) refusePaste(e);
        else e.preventDefault();
      } else if (NAV_KEYS.test(k)) {
        e.preventDefault();
      }
    };

    const block = (e: Event) => e.preventDefault();
    const onFocus = () => {
      setFocused(true);
      toEnd();
    };
    const onBlur = () => setFocused(false);

    const listeners: [string, EventListener][] = [
      ['input', onInput],
      ['beforeinput', onBeforeInput as EventListener],
      ['compositionstart', onCompositionStart],
      ['compositionend', onCompositionEnd],
      ['keydown', onKeyDown as EventListener],
      ['paste', refusePaste],
      ['cut', block],
      ['drop', refusePaste],
      ['select', toEnd],
      ['click', toEnd],
      ['mouseup', toEnd],
      ['focus', onFocus],
      ['blur', onBlur],
    ];
    listeners.forEach(([type, fn]) => el.addEventListener(type, fn));
    // The page was focused on mount, before the focus listener existed.
    if (document.activeElement === el) setFocused(true);
    return () => listeners.forEach(([type, fn]) => el.removeEventListener(type, fn));
  }, []);

  // Time-up from the clock, re-checked on resume (spec §6).
  useEffect(() => {
    if (!run || run.durationSec === 0 || timeUp) return;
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
          text: latest.current,
          scaffold,
          updatedAt: Date.now(),
          ...(getto ? { getto: true } : {}),
        };
  const saveDraft = useRef(() => {
    const draft = draftRef.current();
    if (draft) onDraft(draft);
  }).current;

  useEffect(() => {
    if (!started) return;
    let lastSaved = '';
    const tick = window.setInterval(() => {
      if (latest.current === lastSaved) return;
      lastSaved = latest.current;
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
  }, [text, scaffold, timeUp]);

  const finish = () => {
    if (firstAt.current === null) return;
    onFinish({ text: latest.current, startedAt: firstAt.current, finishedAt: Date.now(), ...(getto ? { getto: true } : {}) });
  };

  // "Di getto" has no TimeUp: the session closes, and the text is sent.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (timeUp && getto) finishRef.current();
  }, [timeUp, getto]);

  const more = () => {
    extensions.current += 1;
    setTimeUp(false);
    setRun({ startedAt: Date.now(), durationSec: EXTENSION_SEC });
    focusPage();
  };

  const toggleFullscreen = () => {
    void platform.fullscreen.toggle();
    focusPage();
  };

  const currentFile = () =>
    firstAt.current === null ? null : buildSessionFile({ startedAt: firstAt.current, scaffold, text: latest.current });

  const exportText = () => {
    const file = currentFile();
    if (!file) return;
    void platform.saveTextFile(file.name, file.content, file.type);
    focusPage();
  };

  // The mouse shows the controls near the bottom edge; a finger, anywhere.
  // Browsers also fire pointermove without movement when the layout changes.
  const onPointer = (e: PointerEvent<HTMLElement>) => {
    if (e.type === 'pointermove' && e.movementX === 0 && e.movementY === 0) return;
    setTyping(false);
    setNear(e.pointerType !== 'mouse' || e.clientY > window.innerHeight - EDGE_PX);
  };

  live.current = { run, duration, t, getto };

  const hidden = started && !near && !timeUp;
  const empty = text.trim() === '';
  const lines = fadeMarkdown(text);
  // A heading, list or quote starts on its own line, not after the scaffold.
  const gap = !scaffold ? '' : lines[0] && lines[0].block !== 'p' ? '\n' : ' ';

  return (
    <section
      ref={root}
      className={['write', hidden && 'quiet', typing && 'typing'].filter(Boolean).join(' ')}
      aria-label={t('write.label')}
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setNear(false)}
    >
      <ProgressBar run={timeUp || run?.durationSec === 0 ? null : run} />

      <div className={focused ? 'sheet focus' : 'sheet'}>
        <div className="view" ref={view} aria-hidden="true">
          {scaffold && (
            <span className="scaf">
              <MdInline text={scaffold} />
            </span>
          )}
          {gap}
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

      {timeUp && !getto && (
        <div className="foot timeup">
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
      <div className="foot controls">
        <div className="icons">
          {!started && <About onClose={focusPage} onLocaleChange={onLocaleChange} />}
          {!started && (
            <DurationPicker
              value={duration}
              allowNone={!getto}
              onChange={(sec) => {
                onDurationChange(sec);
                focusPage();
              }}
            />
          )}
          {!started && gettoAvailable && onGettoChange && (
            <GettoToggle
              on={getto}
              onChange={(on) => {
                onGettoChange(on);
                focusPage();
              }}
            />
          )}
          {platform.fullscreen.supported() && (
            <button
              className="icon"
              type="button"
              aria-label={t(fullscreen ? 'fullscreen.exit' : 'fullscreen.enter')}
              title={t(fullscreen ? 'fullscreen.exit' : 'fullscreen.enter')}
              aria-pressed={fullscreen}
              onClick={toggleFullscreen}
            >
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                {fullscreen ? (
                  <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                ) : (
                  <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                )}
              </svg>
            </button>
          )}
        </div>
        {started && !empty && (
          <>
            {/* "Di getto": nothing to take away mid-session; it all goes at the end. */}
            {!getto && (
              <>
                <CopyButton text={text} label="write.copy" />
                <button className="link" type="button" onClick={exportText}>
                  {t('write.export')}
                </button>
                <ShareButton file={currentFile} label="write.share" onDone={focusPage} />
                {onArchive && <ArchiveButton file={currentFile} send={onArchive} onDone={focusPage} />}
              </>
            )}
            {!timeUp && (
              <button className="link done" type="button" onClick={finish}>
                {t('btn.done')}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
