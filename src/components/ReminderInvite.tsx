import { useState } from 'react';
import { useI18n } from '../i18n/context';
import { buildReminderIcs, isValidTime, REMINDER_FILE } from '../lib/reminder';
import { platform } from '../platform';

const pad = (n: number) => String(n).padStart(2, '0');

/** Suggest the time of the session just finished, down to the quarter hour. */
function suggestedTime(now: Date): string {
  return `${pad(now.getHours())}:${pad(Math.floor(now.getMinutes() / 15) * 15)}`;
}

type Props = {
  /** Called with the chosen 'HH:mm' once the calendar file is handed over. */
  onChosen: (time: string) => void;
};

/**
 * Asked once, on End after the first completed session (spec §10, M2).
 * The reminder becomes a daily event in the device calendar.
 */
export function ReminderInvite({ onChosen }: Props) {
  const { t } = useI18n();
  const [time, setTime] = useState(() => suggestedTime(new Date()));
  const [state, setState] = useState<'ask' | 'added' | 'closed'>('ask');

  if (state === 'closed') return null;

  const add = async () => {
    if (!isValidTime(time)) return;
    const ics = buildReminderIcs({
      time,
      url: new URL('/', location.href).href,
      now: Date.now(),
      summary: t('reminder.eventSummary'),
      description: t('reminder.eventDescription'),
    });
    await platform.saveTextFile(REMINDER_FILE, ics, 'text/calendar;charset=utf-8');
    onChosen(time);
    setState('added');
  };

  return (
    <aside className="invite" aria-label={t('reminder.label')}>
      <p>{t('reminder.title')}</p>
      {state === 'ask' ? (
        <>
          <p className="steps">{t('reminder.help')}</p>
          <label className="time">
            <span>{t('reminder.time')}</span>
            <input type="time" value={time} required onChange={(e) => setTime(e.target.value)} />
          </label>
          <div className="row">
            <button className="btn ghost" type="button" onClick={add} disabled={!isValidTime(time)}>
              {t('reminder.add')}
            </button>
            <button className="link" type="button" onClick={() => setState('closed')}>
              {t('reminder.skip')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="steps">{t('reminder.added', { time })}</p>
          <div className="row">
            <button className="link" type="button" onClick={() => setState('closed')}>
              {t('install.ok')}
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
