import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/context';
import { Icon } from './Icon';
import type { Translate } from '../i18n/strings';

/** Session lengths in seconds; 0 means no limit. 30 s exists in dev builds only. */
const OPTIONS = [...(import.meta.env.DEV ? [30] : []), 300, 600, 1200, 0];

export const durationLabel = (t: Translate, sec: number) =>
  sec === 0 ? t('duration.none') : sec < 60 ? t('time.sec', { s: sec }) : t('duration.min', { m: sec / 60 });

/** A quiet stopwatch that opens the list of lengths. */
export function DurationPicker({ value, onChange, allowNone = true }: { value: number; onChange: (sec: number) => void; allowNone?: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = t('duration.current', { value: durationLabel(t, value) });

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className="duration" ref={root}>
      <button className="icon" type="button" aria-label={current} title={current} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="duration" />
      </button>
      {open && (
        <div className="duration-menu" role="group" aria-label={t('duration.label')}>
          {OPTIONS.filter((sec) => allowNone || sec !== 0).map((sec) => (
            <button
              key={sec}
              type="button"
              aria-pressed={sec === value}
              onClick={() => {
                setOpen(false);
                onChange(sec);
              }}
            >
              {durationLabel(t, sec)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
