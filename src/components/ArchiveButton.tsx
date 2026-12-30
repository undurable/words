import { useEffect, useRef, useState } from 'react';
import type { ArchiveResult } from '../archive';
import { useI18n } from '../i18n/context';
import type { SessionFile } from '../lib/sessionFile';

const FEEDBACK_MS = 2500;

/** Sends the session to the linked Telegram archive (M5). */
export function ArchiveButton({
  file,
  send,
  onDone,
}: {
  file: () => SessionFile | null;
  send: (file: SessionFile) => Promise<ArchiveResult>;
  onDone?: () => void;
}) {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'busy' | ArchiveResult>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const go = async () => {
    const f = file();
    if (!f || state === 'busy') return;
    setState('busy');
    const result = await send(f);
    onDone?.();
    setState(result);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), FEEDBACK_MS);
  };

  const label = { idle: 'archive.send', busy: 'archive.sending', sent: 'archive.sent', queued: 'archive.queued', config: 'archive.config', failed: 'archive.failed' } as const;
  return (
    <button className="link" type="button" onClick={go} aria-live="polite">
      {t(label[state])}
    </button>
  );
}
