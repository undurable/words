import { Fragment, type ReactNode } from 'react';
import type { Block, FadedRun, Run } from '../lib/markdown';
import { parseMarkdown } from '../lib/markdown';

function runClass(run: Run): string | undefined {
  const c = [run.mark && 'md-mark', run.bold && 'md-b', run.italic && 'md-i'].filter(Boolean).join(' ');
  return c || undefined;
}

export function Runs({ runs }: { runs: (Run | FadedRun)[] }) {
  return runs.map((run, i) => {
    const opacity = 'opacity' in run && run.opacity < 1 ? run.opacity.toFixed(2) : undefined;
    const className = runClass(run);
    if (!className && !opacity) return <Fragment key={i}>{run.text}</Fragment>;
    return (
      <span key={i} className={className} style={opacity ? { opacity } : undefined}>
        {run.text}
      </span>
    );
  });
}

/**
 * Lines as inline spans joined by "\n" (the container uses pre-wrap), so the
 * text keeps flowing after the scaffold and the caret can sit at its end.
 */
export function Lines({ lines, blocks = true, after }: { lines: { block: Block; runs: (Run | FadedRun)[] }[]; blocks?: boolean; after?: ReactNode }) {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && '\n'}
      <span className={blocks && line.block !== 'p' ? `ln ln-${line.block}` : undefined}>
        <Runs runs={line.runs} />
        {i === lines.length - 1 && after}
      </span>
    </Fragment>
  ));
}

/** Short Markdown (a sentence, a line) with inline styles only. */
export function MdInline({ text }: { text: string }) {
  return <Lines lines={parseMarkdown(text)} blocks={false} />;
}
