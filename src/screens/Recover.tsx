import { useI18n } from '../i18n/context';

/** Spec §6: a draft found at launch is never discarded silently. */
export function Recover({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <section className="screen" aria-label={t('draft.recovered')}>
      <div className="step">
        <h2>{t('draft.recovered')}</h2>
        <div className="row">
          <button className="btn" type="button" onClick={onClose}>
            {t('draft.close')}
          </button>
        </div>
      </div>
    </section>
  );
}
