/**
 * Opening a text at the start of a session (spec §4): a `.md` or `.txt` from
 * the device becomes the sheet's text. Pure: the platform reads the file.
 */

/** Larger files would make the per-word view too slow to type over. */
export const IMPORT_MAX_BYTES = 512 * 1024;

export const IMPORT_ACCEPT = '.md,.markdown,.txt,text/markdown,text/plain';

/** The heading the app writes at the top of its own `.md` (see `sessionFile`). */
const OWN_HEADING = /^# Undurable Words · \d{4}-\d{2}-\d{2}\n(\n|$)/;

/**
 * The text to put on the sheet: no byte-order mark, `\n` line endings, no
 * trailing blank lines, and without the heading of a file this app exported,
 * so a session opened again and exported does not carry it twice.
 */
export function importedText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(OWN_HEADING, '')
    .replace(/\s+$/, '');
}
