import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/context';
import type { StringKey } from '../i18n/strings';
import { asPlainText, type SessionFile } from '../lib/sessionFile';
import { platform } from '../platform';

const FEEDBACK_MS = 2000;

/**
 * Hands the session to the system share sheet. Hidden where there is none
 * (most desktop browsers). The file is built on click, from the text as it is.
 */
export function ShareButton({ file, label, onDone }: { file: () => SessionFile | null; label: StringKey; onDone?: () => void }) {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'shared' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!platform.canShare()) return null;

  const share = async () => {
    const f = file();
    if (!f) return;
    const result = await platform.share(asPlainText(f), 'Undurable Words');
    onDone?.();
    if (result === 'cancelled') return;
    setState(result);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), FEEDBACK_MS);
  };

  return (
    <button className="link" type="button" onClick={share} aria-live="polite">
      {t(state === 'shared' ? 'share.done' : state === 'failed' ? 'share.failed' : label)}
    </button>
  );
}
