import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { ArchiveSettings } from './ArchiveSettings';
import { useI18n } from '../i18n/context';
import type { Locale } from '../types';

const PARAGRAPHS = ['about.p1', 'about.p2', 'about.p3', 'about.p4'] as const;

/** Each language named in itself. */
const LANGUAGES: { locale: Locale; name: string }[] = [
  { locale: 'it', name: 'Italiano' },
  { locale: 'en', name: 'English' },
];

/**
 * A quiet "?" that opens a page about the project, over the sheet. It is a
 * modal dialog: the session underneath is untouched, and Esc closes it.
 * Linking the Telegram archive (M5) lives here too.
 */
export function About({
  onClose,
  onLocaleChange,
  archive,
}: {
  onClose: () => void;
  onLocaleChange?: (locale: Locale) => void;
  archive?: ComponentProps<typeof ArchiveSettings>;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <>
      <button className="icon" type="button" aria-label={t('about.open')} title={t('about.open')} onClick={() => setOpen(true)}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6" />
          <circle cx="12" cy="16.8" r="0.4" fill="currentColor" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        className="about"
        aria-labelledby="about-title"
        onClose={() => {
          setOpen(false);
          onClose();
        }}
      >
        <div className="about-body">
          <h1 id="about-title">
            <span className="mark">Undurable Words</span>
            <span className="tag">scripta volant</span>
          </h1>
          {onLocaleChange && (
            <div className="about-lang" role="group" aria-label={t('about.lang')}>
              {LANGUAGES.map((l) => (
                <button key={l.locale} type="button" lang={l.locale} aria-pressed={l.locale === locale} onClick={() => onLocaleChange(l.locale)}>
                  {l.name}
                </button>
              ))}
            </div>
          )}
          {PARAGRAPHS.map((key) => (
            <p key={key}>{t(key)}</p>
          ))}
          <p className="about-motto">{t('about.motto')}</p>
          {archive && <ArchiveSettings {...archive} />}
          <div>
            <button className="btn" type="button" onClick={() => setOpen(false)}>
              {t('about.close')}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
