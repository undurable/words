import { useState } from 'react';
import { useI18n } from '../i18n/context';
import { CopyButton } from '../components/CopyButton';
import { InstallInvite } from '../components/InstallInvite';
import { MdInline } from '../components/Markdown';
import { ReminderInvite } from '../components/ReminderInvite';
import type { SessionFile } from '../lib/sessionFile';
import { platform } from '../platform';
import type { InstallMode } from '../pwa/install';

type Props = {
  nextLine: string;
  seed: string | null;
  stats: string;
  /** The session text, for the clipboard. */
  text: string;
  file: SessionFile;
  /** One invitation at most per End: the reminder first, then installing. */
  invite: { kind: 'reminder' } | { kind: 'install'; mode: Exclude<InstallMode, null> } | null;
  onReminder: (time: string) => void;
  onOpenSeeds: () => void;
  onDone: () => void;
};

export function End({ nextLine, seed, stats, text, file, invite, onReminder, onOpenSeeds, onDone }: Props) {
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
        {nextLine && (
          <div className="card next">
            <small>{t('end.next')}</small>
            <q>
              <MdInline text={nextLine} />
            </q>
          </div>
        )}
        {seed && (
          <div className="card">
            <small>{t('end.seed')}</small>
            <q>
              <MdInline text={seed} />
            </q>
          </div>
        )}
        <p>{stats}</p>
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
        </div>
        {invite?.kind === 'reminder' && <ReminderInvite onChosen={onReminder} />}
        {invite?.kind === 'install' && <InstallInvite mode={invite.mode} />}
        <div className="row">
          <button className="btn" type="button" onClick={onDone}>
            {t(import.meta.env.DEV ? 'end.tomorrow' : 'end.done')}
          </button>
          <button className="link" type="button" onClick={onOpenSeeds}>
            {t('seeds.link')}
          </button>
        </div>
      </div>
    </section>
  );
}
