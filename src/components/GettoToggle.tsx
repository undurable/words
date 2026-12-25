import { useI18n } from '../i18n/context';
import { Icon } from './Icon';

/**
 * "Flusso di coscienza" (M5): no deleting, and the text goes to the linked archive by
 * itself at time-up. A quiet icon before the first keystroke, like the
 * stopwatch; the choice is remembered.
 */
export function GettoToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useI18n();
  const label = `${t('getto.label')}: ${t('getto.help')}`;
  return (
    <button className="icon getto" type="button" aria-label={label} title={label} aria-pressed={on} onClick={() => onChange(!on)}>
      <Icon name="getto" />
    </button>
  );
}
