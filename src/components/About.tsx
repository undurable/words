import { useEffect, useRef, type ComponentProps } from 'react';
import { ArchiveSettings } from './ArchiveSettings';
import { useI18n } from '../i18n/context';
import { Icon } from './Icon';
import type { Locale, Theme } from '../types';

const PARAGRAPHS = ['about.p1', 'about.p2', 'about.p3'] as const;

/** Each language named in itself. */
const LANGUAGES: { locale: Locale; name: string }[] = [
  { locale: 'it', name: 'Italiano' },
  { locale: 'en', name: 'English' },
];

/** null: follow the system's color scheme. */
const THEMES = [
  { theme: null, key: 'about.themeAuto' },
  { theme: 'light', key: 'about.themeLight' },
  { theme: 'dark', key: 'about.themeDark' },
] as const satisfies readonly { theme: Theme | null; key: string }[];

/** Where the page opens: at its top, or at the Telegram link, for "Flusso di coscienza". */
export type AboutAt = 'top' | 'archive';

/**
 * A quiet "?" that opens a page about the project, over the sheet. It is a
 * modal dialog: the session underneath is untouched, and Esc closes it.
 * Linking the Telegram archive (M5) lives here too.
 */
export function About({
  at,
  onOpen,
  onClose,
  onLocaleChange,
  theme = null,
  onThemeChange,
  archive,
}: {
  /** null: closed. */
  at: AboutAt | null;
  onOpen: () => void;
  onClose: () => void;
  onLocaleChange?: (locale: Locale) => void;
  theme?: Theme | null;
  onThemeChange?: (theme: Theme | null) => void;
  archive?: ComponentProps<typeof ArchiveSettings>;
}) {
  const { t, locale } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (at && !el.open) {
      el.showModal();
      if (at === 'archive') {
        const section = el.querySelector<HTMLElement>('.archive');
        section?.focus({ preventScroll: true });
        section?.scrollIntoView();
      }
    }
    if (!at && el.open) el.close();
  }, [at]);

  return (
    <>
      <button className="icon" type="button" aria-label={t('about.open')} title={t('about.open')} onClick={onOpen}>
        <Icon name="about" />
      </button>
      <dialog
        ref={dialog}
        className="about"
        aria-labelledby="about-title"
        onClose={onClose}
      >
        <div className="about-body">
          <h1 id="about-title">
            <span className="mark">Undurable Words</span>
          </h1>
          <div className="about-prefs">
            {onLocaleChange && (
              <div className="about-lang" role="group" aria-label={t('about.lang')}>
                {LANGUAGES.map((l) => (
                  <button key={l.locale} type="button" lang={l.locale} aria-pressed={l.locale === locale} onClick={() => onLocaleChange(l.locale)}>
                    {l.name}
                  </button>
                ))}
              </div>
            )}
            {onThemeChange && (
              <div className="about-lang" role="group" aria-label={t('about.theme')}>
                {THEMES.map((o) => (
                  <button key={o.key} type="button" aria-pressed={o.theme === theme} onClick={() => onThemeChange(o.theme)}>
                    {t(o.key)}
                  </button>
                ))}
              </div>
            )}
          </div>
          {PARAGRAPHS.map((key) => (
            <p key={key}>{t(key)}</p>
          ))}
          {archive && <ArchiveSettings {...archive} forGetto={at === 'archive'} />}
          <div>
            <button className="btn" type="button" onClick={() => dialog.current?.close()}>
              {t('about.close')}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
