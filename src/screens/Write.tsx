import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type PointerEvent } from 'react';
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
import { IMPORT_ACCEPT, IMPORT_MAX_BYTES, importedText } from '../lib/importText';
import { Icon } from '../components/Icon';
import type { StringKey } from '../i18n/strings';
import { About, type AboutAt } from '../components/About';
import { ArchiveSettings } from '../components/ArchiveSettings';
import { Lines, type Cursor } from '../components/Markdown';
import { fadeMarkdown } from '../lib/markdown';
import { buildSessionFile } from '../lib/sessionFile';
import { isTimeUp, remainingMs, type TimerRun } from '../lib/timer';
import { platform } from '../platform';
import type { Draft, Locale, Theme } from '../types';

export type WriteResult = { text: string; startedAt: number; finishedAt: number; getto?: boolean };

type Props = {
  sessionId: string;
  /** Session length in seconds; 0 means no limit. */
  defaultDurationSec: number;
  onDurationChange: (sec: number) => void;
  onFinish: (result: WriteResult) => void;
  /** Autosave of the session in progress (spec §6). */
  onDraft: (draft: Draft) => void;
  /** Sends to the linked archive (M5); absent when no archive is linked. */
  onArchive?: (file: SessionFile) => Promise<ArchiveResult>;
  /** "Flusso di coscienza" can be turned on (a bot is linked), and whether it is on. */
  gettoAvailable?: boolean;
  getto?: boolean;
  onGettoChange?: (on: boolean) => void;
  /** The language switch on the about page. */
  onLocaleChange?: (locale: Locale) => void;
  /** The theme switch on the about page; null follows the system. */
  theme?: Theme | null;
  onThemeChange?: (theme: Theme | null) => void;
  /** Linking the Telegram archive, on the about page. */
  archive: ComponentProps<typeof ArchiveSettings>;
};

const EXTENSION_SEC = 300;
/** "Flusso di coscienza" needs an end: "no limit" becomes the default length. */
const GETTO_FALLBACK_SEC = 600;
const AUTOSAVE_MS = 5000;
const TOAST_MS = 1800;

/** Moving the mouse this close to the bottom edge shows the controls. */
const EDGE_PX = 140;

const NAV_KEYS = /^(Arrow|Home$|End$|PageUp$|PageDown$)/;

const clampCursor = (c: Cursor, n: number): Cursor =>
  c.start <= n && c.end <= n && c.focus <= n ? c : { start: Math.min(c.start, n), end: Math.min(c.end, n), focus: Math.min(c.focus, n) };

export function Write({ sessionId, defaultDurationSec, onDurationChange, onFinish, onDraft, onArchive, gettoAvailable = false, getto = false, onGettoChange, onLocaleChange, theme = null, onThemeChange, archive }: Props) {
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
  /** The icons behind the dot, bottom left, are shown. */
  const [tools, setTools] = useState(false);
  /** The about page is open, and where. */
  const [about, setAbout] = useState<AboutAt | null>(null);
  const [focused, setFocused] = useState(false);
  /** Caret and selection in the text (ordinary sessions; "Flusso di coscienza" stays at the end). */
  const [cursor, setCursor] = useState<Cursor>({ start: 0, end: 0, focus: 0 });

  const root = useRef<HTMLElement>(null);
  const toolsBox = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const view = useRef<HTMLDivElement>(null);
  /** The session text inside the view. */
  const txt = useRef<HTMLSpanElement>(null);
  /** The x the caret keeps across Up and Down presses. */
  const goalX = useRef<number | null>(null);
  /** The text as of the last input, for autosave and closing. */
  const latest = useRef('');
  const firstAt = useRef<number | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const extensions = useRef(0);

  const duration = getto && defaultDurationSec === 0 ? GETTO_FALLBACK_SEC : defaultDurationSec;
  /** "Flusso di coscienza": the text that can no longer be deleted. */
  const guard = useRef(initialGuard());
  /** An opened text taken off the sheet by "Flusso di coscienza", until the first keystroke. */
  const setAside = useRef<string | null>(null);

  // Latest values for the native listeners below, which are bound once.
  const live = useRef({ run, duration, t, getto });

  const started = run !== null;

  const focusPage = () => ta.current?.focus({ preventScroll: true });

  const say = (key: StringKey) => {
    setToast(live.current.t(key));
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };

  useEffect(() => {
    focusPage();
    return () => window.clearTimeout(toastTimer.current);
  }, []);

  // The icons fold back behind the dot on a press elsewhere, or on Esc.
  useEffect(() => {
    if (!tools) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' && !document.querySelector('dialog[open]') : !toolsBox.current?.contains(e.target as Node)) setTools(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [tools]);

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
    if (live.current.run === null && value === latest.current) return;
    latest.current = value;
    setText(value);
    if (live.current.run === null) {
      const now = Date.now();
      firstAt.current = now;
      setRun({ startedAt: now, durationSec: live.current.duration });
      // A keystroke counts as a user gesture, so full screen is allowed here.
      if (live.current.getto && platform.fullscreen.supported() && !platform.fullscreen.active()) void platform.fullscreen.toggle();
    }
  };
  /** Replaces the whole sheet before the first keystroke; the clock keeps waiting. */
  const setSheet = (value: string) => {
    const el = ta.current;
    if (!el) return;
    el.value = value;
    el.setSelectionRange(value.length, value.length);
    latest.current = value;
    guard.current = initialGuard(value);
    setText(value);
    setCursor({ start: value.length, end: value.length, focus: value.length });
  };

  // "Flusso di coscienza" holds typed text only (spec §5): an opened text leaves
  // the sheet, and returns if the mode goes off before the first keystroke.
  // Bound to the mode, not to its button: linking a bot can turn it on too.
  useLayoutEffect(() => {
    if (live.current.run !== null) return;
    if (getto && latest.current !== '') {
      setAside.current = latest.current;
      setSheet('');
      say('toast.blankSheet');
    } else if (!getto && setAside.current !== null) {
      setSheet(setAside.current);
      setAside.current = null;
    }
  }, [getto]);

  const commitRef = useRef(commit);
  commitRef.current = commit;

  // Spec §5. Ordinary sessions edit freely: paste, select, move the caret,
  // undo. The text is drawn in a separate view with its own layout, so
  // clicks and vertical moves are mapped through that view.
  // "Flusso di coscienza" goes forward only: the caret stays at the end, nothing is
  // pasted or deleted.
  useEffect(() => {
    const el = ta.current;
    if (!el) return;

    const syncCursor = () => {
      if (live.current.getto) return;
      const { selectionStart: start, selectionEnd: end, selectionDirection: dir } = el;
      setCursor((c) =>
        c.start === start && c.end === end && c.focus === (dir === 'backward' ? start : end)
          ? c
          : { start, end, focus: dir === 'backward' ? start : end },
      );
    };

    const refusePaste = (e: Event) => {
      if (!live.current.getto) return;
      e.preventDefault();
      say('toast.noPaste');
    };

    const toEnd = () => {
      if (!live.current.getto) return;
      const n = el.value.length;
      window.setTimeout(() => {
        if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n);
      }, 0);
    };

    // "Flusso di coscienza": whatever slipped past beforeinput (mobile keyboards) is put back.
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
      setTools(false);
      goalX.current = null;
      commitRef.current(live.current.getto ? guarded({ type: 'input', value: el.value }) : el.value);
      syncCursor();
    };

    const onCompositionStart = () => {
      if (live.current.getto) guarded({ type: 'compositionstart' });
    };
    const onCompositionEnd = () => {
      if (live.current.getto) commitRef.current(guarded({ type: 'compositionend', value: el.value }));
    };

    const onBeforeInput = (e: InputEvent) => {
      if (!live.current.getto) return;
      if (e.inputType.startsWith('history')) e.preventDefault();
      else if (e.inputType.startsWith('delete') && e.cancelable) {
        e.preventDefault();
        say('toast.getto');
      } else if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') refusePaste(e);
    };

    /** The text offset under a point of the view, or null outside it. */
    const offsetAt = (x: number, y: number): number | null => {
      const box = txt.current;
      if (!box) return null;
      el.style.pointerEvents = 'none';
      let node: Node | null = null;
      let off = 0;
      const d = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
      if (typeof d.caretPositionFromPoint === 'function') {
        const p = d.caretPositionFromPoint(x, y);
        if (p) [node, off] = [p.offsetNode, p.offset];
      } else if (typeof d.caretRangeFromPoint === 'function') {
        const r = d.caretRangeFromPoint(x, y);
        if (r) [node, off] = [r.startContainer, r.startOffset];
      }
      el.style.pointerEvents = '';
      if (!node) return null;
      const len = el.value.length;
      if (box.contains(node)) {
        const r = document.createRange();
        r.setStart(box, 0);
        r.setEnd(node, off);
        return Math.min(len, r.toString().length);
      }
      if (node.contains(box)) {
        const i = [...node.childNodes].findIndex((k) => k.contains(box));
        return off <= i ? 0 : len;
      }
      // Anything else in the view comes before the text.
      return box.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING ? 0 : len;
    };

    const select = (anchor: number, focus: number) => {
      el.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? 'backward' : 'forward');
      syncCursor();
    };
    const anchorOf = () => (el.selectionDirection === 'backward' ? el.selectionEnd : el.selectionStart);
    const focusOf = () => (el.selectionDirection === 'backward' ? el.selectionStart : el.selectionEnd);

    /** Up, Down, Home and End follow the view's lines, not the hidden textarea's. */
    const moveByLine = (e: KeyboardEvent): boolean => {
      const caretEl = view.current?.querySelector<HTMLElement>('.caret');
      const v = view.current;
      if (!caretEl || !v) return false;
      let rect = caretEl.getBoundingClientRect();
      const vr = v.getBoundingClientRect();
      const len = el.value.length;
      const extend = (target: number) => (e.shiftKey ? select(anchorOf(), target) : select(target, target));
      if (e.key === 'Home' || e.key === 'End') {
        goalX.current = null;
        const y = rect.top + rect.height / 2;
        const o = offsetAt(e.key === 'Home' ? vr.left + 2 : vr.right - 2, y);
        extend(o ?? (e.key === 'Home' ? 0 : len));
        return true;
      }
      const up = e.key === 'ArrowUp';
      const step = rect.height * 0.9;
      let y = up ? rect.top - step : rect.bottom + step;
      // Bring the target line into the view before reading it.
      if (y < vr.top + 8 || y > vr.bottom - 8) {
        v.scrollTop += up ? -rect.height * 1.5 : rect.height * 1.5;
        rect = caretEl.getBoundingClientRect();
        y = up ? rect.top - step : rect.bottom + step;
      }
      goalX.current ??= rect.left;
      const current = focusOf();
      const o = offsetAt(goalX.current, y);
      extend(o === null || o === current ? (up ? 0 : len) : o);
      return true;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      if (live.current.getto) {
        if ((e.ctrlKey || e.metaKey) && /^[zyxva]$/i.test(k)) {
          if (/v/i.test(k)) refusePaste(e);
          else e.preventDefault();
        } else if (NAV_KEYS.test(k)) {
          e.preventDefault();
        }
        return;
      }
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (plain && (k === 'ArrowUp' || k === 'ArrowDown' || k === 'Home' || k === 'End')) {
        if (moveByLine(e)) e.preventDefault();
        return;
      }
      goalX.current = null;
    };

    // The mouse places the caret and selects in the view; a finger taps to
    // place it and drags to scroll.
    let pointer = '';
    let drag: number | null = null;
    let touchY: number | null = null;
    const onPointerDown = (e: globalThis.PointerEvent) => {
      pointer = e.pointerType;
      if (e.pointerType !== 'mouse') touchY = e.clientY;
    };
    const onPointerMove = (e: globalThis.PointerEvent) => {
      if (touchY === null || !view.current) return;
      view.current.scrollTop += touchY - e.clientY;
      touchY = e.clientY;
    };
    const onPointerUp = () => {
      touchY = null;
    };
    const onMouseDown = (e: MouseEvent) => {
      if (live.current.getto || pointer !== 'mouse' || e.button !== 0) return;
      e.preventDefault();
      el.focus({ preventScroll: true });
      goalX.current = null;
      const o = offsetAt(e.clientX, e.clientY);
      if (o === null) return;
      if (e.detail === 2) {
        // A double click selects the word.
        const v = el.value;
        let a = o;
        let b = o;
        while (a > 0 && /[\p{L}\p{N}_'’]/u.test(v[a - 1]!)) a--;
        while (b < v.length && /[\p{L}\p{N}_'’]/u.test(v[b]!)) b++;
        select(a, b);
        return;
      }
      if (e.shiftKey) select(anchorOf(), o);
      else select(o, o);
      drag = anchorOf();
    };
    const onMouseMove = (e: MouseEvent) => {
      if (drag === null) return;
      const o = offsetAt(e.clientX, e.clientY);
      if (o !== null) select(drag, o);
    };
    const onMouseUp = () => {
      drag = null;
    };
    const onClick = (e: MouseEvent) => {
      if (live.current.getto) return toEnd();
      if (pointer === 'mouse') return;
      goalX.current = null;
      const o = offsetAt(e.clientX, e.clientY);
      if (o !== null) select(o, o);
    };
    const onWheel = (e: WheelEvent) => {
      if (view.current) view.current.scrollTop += e.deltaY;
    };

    const onSelectionChange = () => {
      if (document.activeElement === el) syncCursor();
    };

    const block = (e: Event) => {
      if (live.current.getto) e.preventDefault();
    };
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
      ['keyup', syncCursor],
      ['paste', refusePaste],
      ['cut', block],
      ['drop', refusePaste],
      ['select', () => (live.current.getto ? toEnd() : syncCursor())],
      ['pointerdown', onPointerDown as EventListener],
      ['pointermove', onPointerMove as EventListener],
      ['pointerup', onPointerUp],
      ['pointercancel', onPointerUp],
      ['mousedown', onMouseDown as EventListener],
      ['click', onClick as EventListener],
      ['mouseup', toEnd],
      ['wheel', onWheel as EventListener],
      ['focus', onFocus],
      ['blur', onBlur],
    ];
    listeners.forEach(([type, fn]) => el.addEventListener(type, fn));
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('selectionchange', onSelectionChange);
    // The page was focused on mount, before the focus listener existed.
    if (document.activeElement === el) setFocused(true);
    return () => {
      listeners.forEach(([type, fn]) => el.removeEventListener(type, fn));
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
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

  // Keep the caret in sight: at the end, the view stays scrolled to the bottom.
  const atEnd = getto || cursor.focus >= text.length;
  useLayoutEffect(() => {
    const el = view.current;
    if (!el) return;
    if (atEnd) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    const caretEl = el.querySelector<HTMLElement>('.caret');
    if (!caretEl) return;
    const c = caretEl.getBoundingClientRect();
    const v = el.getBoundingClientRect();
    const margin = 64;
    if (c.top < v.top + margin) el.scrollTop -= v.top + margin - c.top;
    else if (c.bottom > v.bottom - margin) el.scrollTop += c.bottom - (v.bottom - margin);
  }, [text, timeUp, cursor, atEnd]);

  const finish = () => {
    if (firstAt.current === null) return;
    // Sent by itself: the draft holds the whole text until the outbox does.
    if (getto) saveDraft();
    onFinish({ text: latest.current, startedAt: firstAt.current, finishedAt: Date.now(), ...(getto ? { getto: true } : {}) });
  };

  // "Flusso di coscienza" has no TimeUp: the session closes, and the text is sent.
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

  // Opening a text before the first keystroke (spec §4): it becomes the
  // sheet's text, with the caret at the end. The clock still waits for the
  // first character typed.
  const openText = async () => {
    const file = await platform.openTextFile(IMPORT_ACCEPT);
    focusPage();
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) return say('toast.importTooBig');
    let value: string;
    try {
      value = importedText(await file.text());
    } catch {
      return say('toast.importFailed');
    }
    if (value.includes('\u0000')) return say('toast.importFailed');
    // Writing, or "Flusso di coscienza", may have started while the file was read.
    if (live.current.run !== null || live.current.getto) return;
    setSheet(value);
    setTools(false);
  };

  const currentFile = () =>
    firstAt.current === null ? null : buildSessionFile({ startedAt: firstAt.current, text: latest.current });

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
  const shown: Cursor = getto ? { start: text.length, end: text.length, focus: text.length } : clampCursor(cursor, text.length);
  const lines = fadeMarkdown(text, shown.focus);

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
          <span ref={txt}>
            <Lines lines={lines} cursor={shown} caret={<i className={shown.start === shown.end ? 'caret' : 'caret hide'} />} />
          </span>
        </div>
        <textarea
          ref={ta}
          className="input"
          aria-label={t(getto ? 'write.ariaGetto' : 'write.aria')}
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
        <div className={tools ? 'tools open' : 'tools'} ref={toolsBox}>
          <button
            className="dot"
            type="button"
            aria-label={t(tools ? 'tools.close' : 'tools.open')}
            title={t(tools ? 'tools.close' : 'tools.open')}
            aria-expanded={tools}
            aria-controls="tools"
            onClick={(e) => {
              setTools((o) => !o);
              // A click or tap keeps the caret on the page, so typing goes on;
              // the keyboard stays on the dot, to Tab into the icons.
              if (e.detail > 0) focusPage();
            }}
          >
            <i />
          </button>
          <div className="icons" id="tools" inert={!tools}>
            {!started && (
              <About
                at={about}
                onOpen={() => setAbout('top')}
                onClose={() => {
                  setAbout(null);
                  focusPage();
                }}
                onLocaleChange={onLocaleChange}
                theme={theme}
                onThemeChange={onThemeChange}
                archive={archive}
              />
            )}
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
            {!started && onGettoChange && (
              <GettoToggle
                on={getto}
                onNeedsBot={gettoAvailable ? undefined : () => setAbout('archive')}
                onChange={(on) => {
                  onGettoChange(on);
                  focusPage();
                }}
              />
            )}
            {/* "Flusso di coscienza" takes nothing it did not see typed, like a paste. */}
            {!started && !getto && (
              <button className="icon" type="button" aria-label={t('import.open')} title={t('import.open')} onClick={() => void openText()}>
                <Icon name="import" />
              </button>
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
                <Icon name={fullscreen ? 'fullscreenExit' : 'fullscreenEnter'} />
              </button>
            )}
          </div>
        </div>
        {started && !empty && (
          <>
            {/* "Flusso di coscienza": nothing to take away mid-session; it all goes at the end. */}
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
