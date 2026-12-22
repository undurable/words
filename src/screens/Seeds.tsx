import { useState, type ChangeEvent } from 'react';
import { ArchiveSettings } from '../components/ArchiveSettings';
import { MdInline } from '../components/Markdown';
import { useI18n } from '../i18n/context';
import { decayStage, decayedText } from '../lib/decay';
import type { SendOutcome, TelegramConfig } from '../lib/telegram';
import type { Seed } from '../types';

type Props = {
  seeds: Seed[];
  decay: boolean;
  onOpen: (id: string) => void;
  onRestart: (id: string) => void;
  onDecayChange: (on: boolean) => void;
  onExport: () => void;
  /** Resolves to the number of new seeds; rejects when the file is not valid. */
  onImport: (json: string) => Promise<number>;
  onBack: () => void;
  archive: {
    config: TelegramConfig | undefined;
    pending: number;
    onLink: (config: TelegramConfig) => Promise<SendOutcome>;
    onUnlink: () => void;
  };
};

/**
 * The kept seeds (spec §10, M3 and M4): re-read them, restart from one,
 * opt in to decay, export and import.
 */
export function Seeds({ seeds, decay, onOpen, onRestart, onDecayChange, onExport, onImport, onBack, archive }: Props) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const now = Date.now();
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const newestFirst = [...seeds].sort((a, b) => b.createdAt - a.createdAt);

  const toggle = (id: string) => {
    if (open === id) {
      setOpen(null);
      return;
    }
    setOpen(id);
    onOpen(id); // re-reading renews
  };

  const importFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const added = await onImport(await file.text());
      setImportMsg(added === 0 ? t('seeds.importNone') : t(added === 1 ? 'seeds.imported.one' : 'seeds.imported.other', { n: added }));
    } catch {
      setImportMsg(t('seeds.importError'));
    }
  };

  return (
    <section className="screen" aria-label={t('seeds.title')}>
      <div className="step">
        <h2>{t('seeds.title')}</h2>
        <p>{t(seeds.length ? 'seeds.help' : 'seeds.empty')}</p>

        {seeds.length > 0 && (
          <ul className="seed-list">
            {newestFirst.map((seed) => {
              const isOpen = open === seed.id;
              const stage = isOpen ? 0 : decayStage(seed, now, decay);
              return (
                <li key={seed.id}>
                  <button type="button" className={stage > 0 ? 'seed-item faded' : 'seed-item'} aria-expanded={isOpen} onClick={() => toggle(seed.id)}>
                    <span className="seed-text">{stage === 0 ? <MdInline text={seed.text} /> : decayedText(seed.text, stage)}</span>
                    <small>{date.format(seed.createdAt)}</small>
                  </button>
                  {isOpen && (
                    <button className="link" type="button" onClick={() => onRestart(seed.id)}>
                      {t('seeds.restart')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {seeds.length > 0 && (
          <label className="check">
            <input type="checkbox" checked={decay} onChange={(e) => onDecayChange(e.target.checked)} />
            <span>
              {t('seeds.decay')}
              <small>{t('seeds.decayHelp')}</small>
            </span>
          </label>
        )}

        <div className="row">
          {seeds.length > 0 && (
            <button className="btn ghost" type="button" onClick={onExport}>
              {t('seeds.export')}
            </button>
          )}
          <label className="link file">
            {t('seeds.import')}
            <input type="file" accept="application/json,.json" className="sr-only" onChange={importFile} />
          </label>
        </div>
        <p role="status" aria-live="polite" className="note">
          {importMsg}
        </p>

        <ArchiveSettings {...archive} />

        <div className="row">
          <button className="btn" type="button" onClick={onBack}>
            {t('seeds.back')}
          </button>
        </div>
      </div>
    </section>
  );
}
