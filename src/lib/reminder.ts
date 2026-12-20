/**
 * The daily reminder (spec §10, M2) as a calendar event: a PWA cannot
 * schedule a local notification, but the device calendar can. One
 * recurring event a day, at a floating local time, with an alarm at start.
 * No server, no account: the calendar owns the reminder after import.
 */

export type ReminderInput = {
  /** 'HH:mm', local time. */
  time: string;
  /** Link that opens the app. */
  url: string;
  /** Epoch ms used for DTSTAMP and to pick the first occurrence. */
  now: number;
  summary: string;
  description: string;
};

export const REMINDER_FILE = 'undurable-words-promemoria.ics';
export const REMINDER_UID = 'daily-reminder@words.undurable.com';

const pad = (n: number) => String(n).padStart(2, '0');

export function isValidTime(time: string): boolean {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  return m !== null && Number(m[1]) < 24 && Number(m[2]) < 60;
}

/** RFC 5545 §3.3.11 text escaping. */
export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** RFC 5545 §3.1 folding: lines of at most 75 octets, continued with a space. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + size > limit) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

/** First occurrence: today if the time is still ahead, else tomorrow. Local time. */
export function firstOccurrence(time: string, now: number): Date {
  const [h, m] = time.split(':').map(Number) as [number, number];
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0);
  if (start.getTime() <= now) start.setDate(start.getDate() + 1);
  return start;
}

const localStamp = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

export function buildReminderIcs(input: ReminderInput): string {
  if (!isValidTime(input.time)) throw new Error(`invalid time: ${input.time}`);
  const description = `${input.description}\n${input.url}`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Undurable//Words//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${REMINDER_UID}`,
    `DTSTAMP:${utcStamp(new Date(input.now))}`,
    // Floating time: the reminder follows the user's local time zone.
    `DTSTART:${localStamp(firstOccurrence(input.time, input.now))}`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeText(input.summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `URL:${input.url}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    `DESCRIPTION:${escapeText(input.summary)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
