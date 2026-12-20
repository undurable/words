import { useLayoutEffect, useRef } from 'react';
import { remainingFraction, remainingMs, type TimerRun } from '../lib/timer';

/**
 * The time line at the top of the viewport. Shrinks with one CSS
 * transition over the remaining time, re-synced to the clock whenever the
 * run changes or the page becomes visible again. No numbers, ever.
 */
export function ProgressBar({ run }: { run: TimerRun | null }) {
  const fill = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = fill.current;
    if (!el) return;

    const sync = () => {
      el.style.transition = 'none';
      if (!run) {
        el.style.transform = 'scaleX(1)';
        return;
      }
      const now = Date.now();
      el.style.transform = `scaleX(${remainingFraction(run, now)})`;
      void el.offsetWidth; // commit the start value before transitioning
      el.style.transition = `transform ${remainingMs(run, now)}ms linear`;
      el.style.transform = 'scaleX(0)';
    };

    sync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [run]);

  return (
    <div className={run ? 'bar on' : 'bar'} aria-hidden="true">
      <i ref={fill} />
    </div>
  );
}
