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

const NAME_WORDS = 6;
/** Telegram cuts names at 64 characters before the extension; date and time take 32. */
const NAME_WORDS_LENGTH = 32;

/** The first words of a text as part of a file name: `perché-l-ho-scritto`. */
export function firstWordsSlug(text: string): string {
  let slug = '';
  let count = 0;
  for (const [raw] of text.normalize('NFC').matchAll(/\S+/g)) {
    // Letters and digits of any script; Markdown marks and punctuation go.
    const word = (raw.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join('-');
    if (!word) continue;
    const next = slug ? `${slug}-${word}` : word;
    if ([...next].length > NAME_WORDS_LENGTH) {
      // Whole words only, unless the very first one is already too long.
      return slug || [...next].slice(0, NAME_WORDS_LENGTH).join('').replace(/-+$/, '');
    }
    slug = next;
    if (++count === NAME_WORDS) break;
  }
  return slug;
}

/**
 * The same file, named so that it can be told apart in the Telegram chat:
 * the usual name followed by the first words of the text.
 */
export function withFirstWords(file: SessionFile): SessionFile {
  const text = file.content.slice(file.content.indexOf('\n') + 1); // skip our heading
  const slug = firstWordsSlug(text);
  return slug ? { ...file, name: file.name.replace(/\.md$/, `-${slug}.md`) } : file;
}

/**
 * The same file for the system share sheet, as `.txt`: Chromium shares only
 * the file types on its own list, which has no `.md`, and rejects the share
 * even though `canShare` says yes.
 */
export function asPlainText(file: SessionFile): SessionFile {
  return { ...file, name: file.name.replace(/\.md$/, '.txt'), type: 'text/plain;charset=utf-8' };
}
