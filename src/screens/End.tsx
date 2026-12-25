import { useState } from 'react';
import { useI18n } from '../i18n/context';
import { CopyButton } from '../components/CopyButton';
import { ShareButton } from '../components/ShareButton';
import { ArchiveButton } from '../components/ArchiveButton';
import type { ArchiveResult } from '../archive';
import type { SessionFile } from '../lib/sessionFile';
import { platform } from '../platform';

/** End (spec §4): the text can be copied, downloaded or sent. Nothing else. */
type Props = {
  stats: string;
  /** The session text, for the clipboard. */
  text: string;
  file: SessionFile;
  onDone: () => void;
  /** Sends to the linked archive (M5); absent when no archive is linked. */
  onArchive?: (file: SessionFile) => Promise<ArchiveResult>;
  /** "Flusso di coscienza": how the automatic send went. */
  archived?: ArchiveResult | 'sending';
};

export function End({ stats, text, file, onDone, onArchive, archived }: Props) {
  const { t } = useI18n();
  const [downloaded, setDownloaded] = useState(false);
  const download = async () => {
    await platform.saveTextFile(file.name, file.content, file.type);
    setDownloaded(true);
  };

  return (
    <section className="screen" aria-label={t('end.label')}>
      <div className="step">
        <h2>{t('end.title')}</h2>
        <p>{stats}</p>
        {archived && (
          <p className="note" role="status" aria-live="polite">
            {t(`end.archived.${archived}`)}
          </p>
        )}
        <div className="download">
          <button className="btn ghost" type="button" onClick={download}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4v11" />
              <path d="M7 10l5 5 5-5" />
              <path d="M5 20h14" />
            </svg>
            {t(downloaded ? 'end.downloaded' : 'end.download')}
          </button>
          <small>{downloaded ? t('end.downloadedNote', { file: file.name }) : t('end.downloadNote')}</small>
          <CopyButton text={text} label="end.copy" />
          <ShareButton file={() => file} label="end.share" />
          {onArchive && <ArchiveButton file={() => file} send={onArchive} />}
        </div>
        <div className="row">
          <button className="btn" type="button" onClick={onDone}>
            {t(import.meta.env.DEV ? 'end.tomorrow' : 'end.done')}
          </button>
        </div>
      </div>
    </section>
  );
}
