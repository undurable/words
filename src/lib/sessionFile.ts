/**
 * The per-session Markdown download (spec §4, End). The session text is
 * written as typed, so the user's own Markdown carries over.
 */

export type SessionFileInput = {
  /** Session start (first keystroke), epoch ms. Local time is used for names. */
  startedAt: number;
  text: string;
};

export type SessionFile = { name: string; content: string; type: string };

const pad = (n: number) => String(n).padStart(2, '0');

function localDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function sessionFileName(startedAt: number): string {
  const d = new Date(startedAt);
  return `undurable-words-${localDate(d)}-${pad(d.getHours())}${pad(d.getMinutes())}.md`;
}

export function buildSessionFile(input: SessionFileInput): SessionFile {
  const parts = [`# Undurable Words · ${localDate(new Date(input.startedAt))}`, input.text.trim()];
  const content = parts.join('\n\n').replace(/\r\n?/g, '\n') + '\n';
  return { name: sessionFileName(input.startedAt), content, type: 'text/markdown;charset=utf-8' };
}
