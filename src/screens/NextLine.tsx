import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/context';

type Props = {
  /** The line the user typed, or null when skipped or left empty. */
  onDone: (line: string | null) => void;
};

export function NextLine({ onDone }: Props) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);

  const submit = (data: FormData) => {
    const value = String(data.get('nextline') ?? '').trim();
    onDone(value || null);
  };

  return (
    <section className="screen" aria-label={t('next.label')}>
      <form className="step" action={submit}>
        <h2>{t('next.title')}</h2>
        <p>{t('next.help')}</p>
        <input
          ref={input}
          className="field"
          name="nextline"
          type="text"
          autoComplete="off"
          aria-label={t('next.label')}
          placeholder={t('next.placeholder')}
        />
        <div className="row">
          <button className="btn" type="submit">
            {t('next.ok')}
          </button>
          <button className="link" type="button" onClick={() => onDone(null)}>
            {t('next.skip')}
          </button>
        </div>
      </form>
    </section>
  );
}
