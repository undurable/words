import { useState } from 'react';
import { useI18n } from '../i18n/context';
import { promptInstall, type InstallMode } from '../pwa/install';

/** Shown once, on End, after the first completed session (spec §13). */
export function InstallInvite({ mode }: { mode: Exclude<InstallMode, null> }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(true);
  const [showSteps, setShowSteps] = useState(false);

  if (!open) return null;

  const install = async () => {
    if (mode === 'ios') {
      setShowSteps(true);
      return;
    }
    await promptInstall();
    setOpen(false);
  };

  return (
    <aside className="invite" aria-label={t('install.label')}>
      <p>{t('install.text')}</p>
      {showSteps && <p className="steps">{t('install.iosSteps')}</p>}
      <div className="row">
        {!showSteps && (
          <button className="btn ghost" type="button" onClick={install}>
            {t('install.cta')}
          </button>
        )}
        <button className="link" type="button" onClick={() => setOpen(false)}>
          {t(showSteps ? 'install.ok' : 'install.dismiss')}
        </button>
      </div>
    </aside>
  );
}
