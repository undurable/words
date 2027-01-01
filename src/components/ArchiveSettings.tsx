import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/context';
import {
  botFrom,
  chatsFrom,
  descriptionFrom,
  getMeRequest,
  getUpdatesRequest,
  normalizeConfig,
  validChatId,
  validToken,
  type ApiAnswer,
  type FoundChat,
  type LinkResult,
  type TelegramConfig,
} from '../lib/telegram';
import { platform } from '../platform';

type Props = {
  config: TelegramConfig | undefined;
  /** Sessions waiting in the outbox. */
  pending: number;
  /** Sends a test message; the link is kept only if it arrives. */
  onLink: (config: TelegramConfig) => Promise<LinkResult>;
  onUnlink: () => void;
  /** Opened from the "Flusso di coscienza" icon: says why a bot is needed. */
  forGetto?: boolean;
};

/** Worth trying again later: no network, rate limit, Telegram down. */
const passing = (a: ApiAnswer) => a.status === 'network' || a.status === 429 || a.status >= 500;

/**
 * Linking a Telegram bot as the archive (M5), on the about page. A guided
 * flow: create the bot, paste its token (checked with getMe), write to the
 * bot, and the app finds the chat (getUpdates). Typing the chat stays possible.
 * Every request here is to api.telegram.org, and only on the user's press.
 */
export function ArchiveSettings({ config, pending, onLink, onUnlink, forGetto = false }: Props) {
  const { t } = useI18n();
  const [token, setToken] = useState('');
  const [bot, setBot] = useState<string | null>(null);
  const [chats, setChats] = useState<FoundChat[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState<'check' | 'find' | 'link' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  /** A failed read: offline, an unknown token, or Telegram's own words. */
  const refused = (answer: ApiAnswer) => {
    if (passing(answer)) return t('archive.offline');
    if (answer.status === 401 || answer.status === 404) return t('archive.badToken');
    const detail = descriptionFrom(answer.json);
    return detail ? `${t('archive.refused')} (Telegram: “${detail}”)` : `${t('archive.refused')} (${answer.status})`;
  };

  const reset = () => {
    setToken('');
    setBot(null);
    setChats(null);
    setChosen('');
    setManual('');
  };

  const check = async (e: FormEvent) => {
    e.preventDefault();
    const tk = token.trim();
    if (!validToken(tk)) {
      setMsg(t('archive.badFormat'));
      return;
    }
    setBusy('check');
    setMsg(null);
    const answer = await platform.channel.ask(getMeRequest(tk));
    setBusy(null);
    const name = answer.status === 200 ? botFrom(answer.json) : null;
    if (name) setBot(name);
    else setMsg(refused(answer));
  };

  const find = async () => {
    setBusy('find');
    setMsg(null);
    const answer = await platform.channel.ask(getUpdatesRequest(token));
    setBusy(null);
    if (answer.status === 200) {
      const found = chatsFrom(answer.json);
      setChats(found);
      setChosen(found[0]?.id ?? '');
      if (found.length === 0) setMsg(t('archive.noChat'));
    } else if (answer.status === 409) setMsg(t('archive.webhook'));
    else setMsg(refused(answer));
  };

  const link = async (chatId: string, chatName?: string) => {
    const next = normalizeConfig({ token, chatId, chatName });
    if (!validToken(next.token) || !validChatId(next.chatId)) {
      setMsg(t('archive.invalid'));
      return;
    }
    setBusy('link');
    setMsg(null);
    const { outcome, refusal, detail } = await onLink(next);
    setBusy(null);
    if (outcome === 'sent') reset();
    else if (outcome === 'retry') setMsg(t('archive.offline'));
    else if (refusal === 'token') setMsg(t('archive.badToken'));
    else if (refusal === 'start' || refusal === 'chat' || refusal === 'rights') setMsg(t(`archive.refused.${refusal}`, { bot: bot ?? 'bot' }));
    else setMsg(detail ? `${t('archive.refused')} (Telegram: “${detail}”)` : t('archive.refused'));
  };

  const linkButton = (onClick?: () => void) => (
    <button className="btn ghost" type={onClick ? 'button' : 'submit'} disabled={busy !== null} onClick={onClick}>
      {t(busy === 'link' ? 'archive.linking' : 'archive.link')}
    </button>
  );

  const picked = chats?.find((c) => c.id === chosen);

  return (
    <section className="invite archive" aria-label={t('archive.title')} tabIndex={-1}>
      <p>{t('archive.title')}</p>
      {config ? (
        <>
          <p className="steps">{t('archive.linked', { chat: config.chatName ?? config.chatId })}</p>
          <div className="row">
            <button className="link" type="button" onClick={onUnlink}>
              {t('archive.unlink')}
            </button>
          </div>
        </>
      ) : (
        <>
          {forGetto && <p>{`${t('getto.label')}: ${t('getto.needsBot')}.`}</p>}
          <p className="steps">{t('archive.intro')}</p>
          <ol className="archive-steps">
            <li>{t('archive.step1')}</li>
            <li>
              {t('archive.step2')}
              <form onSubmit={check}>
                <label>
                  <span>{t('archive.token')}</span>
                  <input
                    value={token}
                    onChange={(e) => {
                      setToken(e.target.value);
                      setBot(null);
                      setChats(null);
                    }}
                    autoComplete="off"
                    spellCheck={false}
                    required
                  />
                </label>
                <div className="row">
                  <button className="btn ghost" type="submit" disabled={busy !== null}>
                    {t(busy === 'check' ? 'archive.checking' : 'archive.next')}
                  </button>
                </div>
              </form>
            </li>
            {bot && (
              <>
                <li>
                  <span className="found">{t('archive.botFound', { bot })}</span> {t('archive.step3', { bot })}
                  <a className="btn ghost" href={`https://t.me/${bot}`} target="_blank" rel="noopener noreferrer">
                    {t('archive.openBot', { bot })}
                  </a>
                  <span className="aside">{t('archive.step3channel', { bot })}</span>
                </li>
                <li>
                  {t('archive.step4')}
                  <div className="row">
                    <button className="btn ghost" type="button" disabled={busy !== null} onClick={find}>
                      {t(busy === 'find' ? 'archive.finding' : 'archive.find')}
                    </button>
                  </div>
                  {chats && chats.length > 0 && (
                    <fieldset>
                      <legend>{t('archive.pick')}</legend>
                      {chats.map((c) => (
                        <label key={c.id} className="choice">
                          <input type="radio" name="archive-chat" value={c.id} checked={c.id === chosen} onChange={() => setChosen(c.id)} />
                          <span>
                            {c.name} · {t(`archive.kind.${c.kind}`)}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                </li>
                {picked && (
                  <li>
                    {t('archive.step5')}
                    <div className="row">{linkButton(() => void link(picked.id, picked.name))}</div>
                  </li>
                )}
              </>
            )}
          </ol>
          <details className="archive-manual">
            <summary>{t('archive.manual')}</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void link(manual);
              }}
            >
              <p className="steps">{t('archive.manualHelp')}</p>
              <label>
                <span>{t('archive.chat')}</span>
                <input value={manual} onChange={(e) => setManual(e.target.value)} autoComplete="off" spellCheck={false} required />
              </label>
              <div className="row">{linkButton()}</div>
            </form>
          </details>
        </>
      )}
      <details className="archive-manual archive-trust">
        <summary>{t('archive.devices')}</summary>
        {(['archive.devices.1', 'archive.devices.2', 'archive.devices.3'] as const).map((key) => (
          <p key={key} className="steps">
            {t(key)}
          </p>
        ))}
      </details>
      <details className="archive-manual archive-trust">
        <summary>{t('archive.trust')}</summary>
        {(['archive.trust.1', 'archive.trust.2', 'archive.trust.3', 'archive.trust.4', 'archive.trust.5'] as const).map((key) => (
          <p key={key} className="steps">
            {t(key)}
          </p>
        ))}
      </details>
      {pending > 0 && <p className="steps">{t(pending === 1 ? 'archive.pending.one' : 'archive.pending.other', { n: pending })}</p>}
      <p role="status" aria-live="polite" className="note">
        {msg}
      </p>
    </section>
  );
}
