import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/context';
import type { StringKey } from '../i18n/strings';
import { platform } from '../platform';

const FEEDBACK_MS = 2000;

/** Copies the session text alone, and says so for a moment. */
export function CopyButton({ text, label }: { text: string; label: StringKey }) {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await platform.copyText(text.trim());
      setState('copied');
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), FEEDBACK_MS);
  };

  return (
    <button className="link" type="button" onClick={copy} aria-live="polite">
      {t(state === 'copied' ? 'end.copied' : state === 'failed' ? 'end.copyFailed' : label)}
    </button>
  );
}
