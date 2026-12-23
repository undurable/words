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

/** Where the caret and the selection are, as offsets in the text. */
export type Cursor = { start: number; end: number; focus: number };

/** A run cut at the selection edges and the caret, so each piece can be marked. */
function CursorRuns({ runs, from, cursor, caret, last }: { runs: (Run | FadedRun)[]; from: number; cursor: Cursor; caret: ReactNode; last: boolean }) {
  const out: ReactNode[] = [];
  let pos = from;
  let placed = false;
  runs.forEach((run, i) => {
    const cuts = [cursor.start, cursor.end, cursor.focus].filter((c) => c > pos && c < pos + run.text.length).map((c) => c - pos);
    const edges = [...new Set([0, ...cuts, run.text.length])].sort((a, b) => a - b);
    for (let j = 0; j < edges.length - 1; j++) {
      const a = pos + edges[j]!;
      const b = pos + edges[j + 1]!;
      if (!placed && a === cursor.focus) {
        out.push(<Fragment key={`c${i}`}>{caret}</Fragment>);
        placed = true;
      }
      const selected = a >= cursor.start && b <= cursor.end && cursor.start < cursor.end;
      const opacity = 'opacity' in run && run.opacity < 1 ? run.opacity.toFixed(2) : undefined;
      const className = [runClass(run), selected && 'sel'].filter(Boolean).join(' ') || undefined;
      const piece = run.text.slice(edges[j]!, edges[j + 1]!);
      out.push(
        className || opacity ? (
          <span key={`${i}.${j}`} className={className} style={opacity ? { opacity } : undefined}>
            {piece}
          </span>
        ) : (
          <Fragment key={`${i}.${j}`}>{piece}</Fragment>
        ),
      );
    }
    pos += run.text.length;
  });
  if (!placed && (pos === cursor.focus || (last && cursor.focus > pos))) out.push(<Fragment key="c">{caret}</Fragment>);
  return out;
}

/**
 * Lines as inline spans joined by "\n" (the container uses pre-wrap), so the
 * text keeps flowing after the scaffold. `after` goes at the very end; with
 * `cursor`, `caret` goes at the cursor's focus and the selection is marked.
 */
export function Lines({
  lines,
  blocks = true,
  after,
  cursor,
  caret,
}: {
  lines: { block: Block; runs: (Run | FadedRun)[] }[];
  blocks?: boolean;
  after?: ReactNode;
  cursor?: Cursor;
  caret?: ReactNode;
}) {
  let from = 0;
  return lines.map((line, i) => {
    const start = from;
    from += line.runs.reduce((n, r) => n + r.text.length, 0) + 1;
    const last = i === lines.length - 1;
    return (
      <Fragment key={i}>
        {i > 0 && (cursor && cursor.start < start && cursor.end >= start ? <span className="sel">{'\n'}</span> : '\n')}
        <span className={blocks && line.block !== 'p' ? `ln ln-${line.block}` : undefined}>
          {cursor ? <CursorRuns runs={line.runs} from={start} cursor={cursor} caret={caret} last={last} /> : <Runs runs={line.runs} />}
          {last && after}
        </span>
      </Fragment>
    );
  });
}

/** Short Markdown (a sentence, a line) with inline styles only. */
export function MdInline({ text }: { text: string }) {
  return <Lines lines={parseMarkdown(text)} blocks={false} />;
}
