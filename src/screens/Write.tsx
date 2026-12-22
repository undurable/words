import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ProgressBar } from '../components/ProgressBar';
import { useI18n } from '../i18n/context';
import { CopyButton } from '../components/CopyButton';
import { DurationPicker } from '../components/DurationPicker';
import { Lines, MdInline } from '../components/Markdown';
import { fadeMarkdown } from '../lib/markdown';
import { buildSessionFile } from '../lib/sessionFile';
import { isTimeUp, remainingMs, type TimerRun } from '../lib/timer';
import { platform } from '../platform';
import type { Draft } from '../types';

export type WriteResult = { text: string; startedAt: number; finishedAt: number };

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
};

const EXTENSION_SEC = 300;
const AUTOSAVE_MS = 5000;
const TOAST_MS = 1800;

/** Moving the mouse this close to the bottom edge shows the controls. */
const EDGE_PX = 140;

const NAV_KEYS = /^(Arrow|Home$|End$|PageUp$|PageDown$)/;

export function Write({ sessionId, scaffold, defaultDurationSec, onDurationChange, onFinish, onDraft }: Props) {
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

  // Latest values for the native listeners below, which are bound once.
  const live = useRef({ run, duration: defaultDurationSec, t });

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
    }
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;

  // Writing goes forward (spec §5): the caret stays at the end, so typing and
  // deleting both happen there. Pasting is refused.
  useEffect(() => {
    const el = ta.current;
    if (!el) return;

    const refusePaste = (e: Event) => {
      e.preventDefault();
      setToast(live.current.t('toast.noPaste'));
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
    };

    const toEnd = () => {
      const n = el.value.length;
      window.setTimeout(() => {
        if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n);
      }, 0);
    };

    const onInput = () => {
      setNear(false);
      setTyping(true);
      commitRef.current(el.value);
    };

    const onBeforeInput = (e: InputEvent) => {
      if (e.inputType.startsWith('history')) e.preventDefault();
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
    onFinish({ text: latest.current, startedAt: firstAt.current, finishedAt: Date.now() });
  };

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

  const exportText = () => {
    if (firstAt.current === null) return;
    const file = buildSessionFile({ startedAt: firstAt.current, scaffold, text: latest.current });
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

  live.current = { run, duration: defaultDurationSec, t };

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

      {timeUp && (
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
        {!started && (
          <DurationPicker
            value={defaultDurationSec}
            onChange={(sec) => {
              onDurationChange(sec);
              focusPage();
            }}
          />
        )}
        {platform.fullscreen.supported() && (
          <button className="link" type="button" onClick={toggleFullscreen}>
            {t(fullscreen ? 'fullscreen.exit' : 'fullscreen.enter')}
          </button>
        )}
        {started && !empty && (
          <>
            <CopyButton text={text} label="write.copy" />
            <button className="link" type="button" onClick={exportText}>
              {t('write.export')}
            </button>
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
