import { useI18n } from '../i18n/context';

/**
 * "Di getto" (M5): no deleting, and the text goes to the linked archive by
 * itself at time-up. A quiet icon before the first keystroke, like the
 * stopwatch; the choice is remembered.
 */
export function GettoToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useI18n();
  const label = `${t('getto.label')}: ${t('getto.help')}`;
  return (
    <button className="icon getto" type="button" aria-label={label} title={label} aria-pressed={on} onClick={() => onChange(!on)}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 3L10 14" />
        <path d="M21 3l-7 18-4-7-7-4 18-7z" />
      </svg>
    </button>
  );
}
