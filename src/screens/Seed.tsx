import { useEffect, useRef, useState } from 'react';
import { MdInline } from '../components/Markdown';
import { useI18n } from '../i18n/context';
import { prefersReducedMotion } from '../lib/motion';

type Props = {
  sentences: string[];
  onDone: (kept: string | null) => void;
};

/** Spec §4, Seed: the dissolve timing. */
const DISSOLVE_MS = 1600;
const STAGGER_MS = 110;

export function Seed({ sentences, onDone }: Props) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<number | null>(null);
  const [melting, setMelting] = useState(false);
  const [gone, setGone] = useState<ReadonlySet<number>>(new Set());
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const melt = (keep: number | null) => {
    const kept = keep === null ? null : (sentences[keep] ?? null);
    if (prefersReducedMotion()) {
      onDone(kept);
      return;
    }
    setMelting(true);
    sentences.forEach((_, i) => {
      if (i === keep) return;
      timers.current.push(window.setTimeout(() => setGone((g) => new Set(g).add(i)), i * STAGGER_MS));
    });
    timers.current.push(window.setTimeout(() => onDone(kept), DISSOLVE_MS + 100 + sentences.length * STAGGER_MS));
  };

  return (
    <section className="screen" aria-label={t('seed.label')}>
      <div className="step">
        <h2>{t('seed.title')}</h2>
        <p>{t('seed.help')}</p>
        <ul className={melting ? 'seeds melting' : 'seeds'}>
          {sentences.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                className={gone.has(i) ? 'seed gone' : 'seed'}
                aria-pressed={picked === i}
                onClick={() => setPicked(i)}
              >
                <MdInline text={s} />
              </button>
            </li>
          ))}
        </ul>
        <div className="row">
          <button className="btn" type="button" disabled={picked === null || melting} onClick={() => melt(picked)}>
            {t('seed.keep')}
          </button>
          <button className="link" type="button" disabled={melting} onClick={() => melt(null)}>
            {t('seed.none')}
          </button>
        </div>
      </div>
    </section>
  );
}
