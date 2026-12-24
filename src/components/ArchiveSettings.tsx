import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/context';
import { normalizeConfig, validChatId, validToken, type SendOutcome, type TelegramConfig } from '../lib/telegram';

type Props = {
  config: TelegramConfig | undefined;
  /** Sessions waiting in the outbox. */
  pending: number;
  /** Sends a test message; the link is kept only if it arrives. */
  onLink: (config: TelegramConfig) => Promise<SendOutcome>;
  onUnlink: () => void;
};

/** Linking a Telegram bot as the archive (M5), on the about page. */
export function ArchiveSettings({ config, pending, onLink, onUnlink }: Props) {
  const { t } = useI18n();
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const link = async (e: FormEvent) => {
    e.preventDefault();
    const next = normalizeConfig({ token, chatId });
    if (!validToken(next.token) || !validChatId(next.chatId)) {
      setMsg(t('archive.invalid'));
      return;
    }
    setBusy(true);
    setMsg(null);
    const outcome = await onLink(next);
    setBusy(false);
    if (outcome === 'sent') {
      setToken('');
      setChatId('');
    } else setMsg(t(outcome === 'config' ? 'archive.refused' : 'archive.offline'));
  };

  return (
    <section className="invite archive" aria-label={t('archive.title')}>
      <p>{t('archive.title')}</p>
      {config ? (
        <>
          <p className="steps">{t('archive.linked', { chat: config.chatId })}</p>
          <div className="row">
            <button className="link" type="button" onClick={onUnlink}>
              {t('archive.unlink')}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={link}>
          <p className="steps">{t('archive.help')}</p>
          <label>
            <span>{t('archive.token')}</span>
            <input value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} required />
          </label>
          <label>
            <span>{t('archive.chat')}</span>
            <input value={chatId} onChange={(e) => setChatId(e.target.value)} autoComplete="off" spellCheck={false} required />
          </label>
          <div className="row">
            <button className="btn ghost" type="submit" disabled={busy}>
              {t(busy ? 'archive.linking' : 'archive.link')}
            </button>
          </div>
        </form>
      )}
      {pending > 0 && <p className="steps">{t(pending === 1 ? 'archive.pending.one' : 'archive.pending.other', { n: pending })}</p>}
      <p role="status" aria-live="polite" className="note">
        {msg}
      </p>
    </section>
  );
}
