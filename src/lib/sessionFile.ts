/**
 * The per-session Markdown download (spec §4, End). The session text is
 * written as typed, so the user's own Markdown carries over.
 */

export type SessionFileInput = {
  /** Session start (first keystroke), epoch ms. Local time is used for names. */
  startedAt: number;
  /** Empty when the session started on a blank sheet. */
  scaffold: string;
  text: string;
  /** The closing lines: left out when exporting while still writing. */
  close?: { nextLine: string; seed: string | null; labels: { nextLine: string; seed: string } };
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
  const parts = [`# Undurable Words · ${localDate(new Date(input.startedAt))}`];
  if (input.scaffold) parts.push(`> ${input.scaffold}`);
  parts.push(input.text.trim());
  const { close } = input;
  if (close) {
    const kept = [
      close.nextLine && `**${close.labels.nextLine}:** ${close.nextLine}`,
      close.seed && `**${close.labels.seed}:** ${close.seed}`,
    ].filter((line) => line !== null && line !== '');
    if (kept.length > 0) parts.push('---', ...(kept as string[]));
  }
  const content = parts.join('\n\n').replace(/\r\n?/g, '\n') + '\n';
  return { name: sessionFileName(input.startedAt), content, type: 'text/markdown;charset=utf-8' };
}
